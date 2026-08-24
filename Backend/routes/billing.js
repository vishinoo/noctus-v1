import { Router } from 'express';
import Stripe from 'stripe';
import { verifyToken } from '../middleware/auth.js';
import { getUser, upsertUser, getSubscription, setSubscription, getEffectivePlan } from '../data/store.js';
import { getWeeklyUsage, getUnbilledRows, markBilled } from '../data/usage.js';
import { safeErrorMessage } from '../lib/errors.js';

export const billingRoutes = Router();

// ── Plan catalog ──────────────────────────────────────────────────────────────
// agents: -1 = unlimited | executions: -1 = unlimited | indyMsgsPerHr: -1 = unlimited

export const PLANS = {
  free: {
    name: 'Free', price: 0, agents: 3, executions: -1, customSparks: 1,
    indyMsgsPerHr: 2, canCreateAgents: false, canQuickCreate: false, canAutoFillNodes: false, canRetypeNode: false,
    priceId: null,
  },
  starter: {
    name: 'Starter', price: 29, agents: 15, executions: -1, customSparks: 3,
    indyMsgsPerHr: 10, canCreateAgents: true, canQuickCreate: false, canAutoFillNodes: false, canRetypeNode: true,
    priceId: process.env.STRIPE_PRICE_ID_STARTER,
  },
  pro: {
    name: 'Pro', price: 79, agents: 40, executions: -1, customSparks: 10,
    indyMsgsPerHr: 40, canCreateAgents: true, canQuickCreate: true, canAutoFillNodes: true, canRetypeNode: true,
    priceId: process.env.STRIPE_PRICE_ID_PRO,
  },
  business: {
    name: 'Business', price: 199, agents: -1, executions: -1, customSparks: -1,
    indyMsgsPerHr: -1, canCreateAgents: true, canQuickCreate: true, canAutoFillNodes: true, canRetypeNode: true,
    priceId: process.env.STRIPE_PRICE_ID_BUSINESS,
  },
};

function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

// Ascending price order — used to tell an upgrade from a downgrade.
const PLAN_ORDER = ['free', 'starter', 'pro', 'business'];
const planRank = id => PLAN_ORDER.indexOf(id);
// Fallback window used when we don't yet know the real Stripe renewal date
// (e.g. no webhook has landed yet in local/dev). ~30 days is a safe estimate.
const DEFAULT_CYCLE_SECONDS = 30 * 24 * 3600;

// Resolve a Stripe price ID — handles prod_*, price_*, or missing IDs.
// If priceEnvVar is a product ID it looks up the first active recurring price.
// If nothing is set it auto-creates a product+price in Stripe (idempotent on name).
async function resolveStripePriceId(stripe, plan) {
  const raw = plan.priceId;

  if (raw?.startsWith('price_')) return raw; // already a price ID

  if (raw?.startsWith('prod_')) {
    // Env var is a product ID — find the first active monthly price for it
    const prices = await stripe.prices.list({ product: raw, active: true, limit: 10 });
    const monthly = prices.data.find(p => p.recurring?.interval === 'month');
    if (monthly) return monthly.id;
  }

  // Nothing usable — create the product + price on the fly
  const existing = await stripe.products.search({ query: `name:"Noctus ${plan.name}"`, limit: 1 }).catch(() => ({ data: [] }));
  let productId = existing.data[0]?.id;
  if (!productId) {
    const prod = await stripe.products.create({ name: `Noctus ${plan.name}`, description: plan.name + ' plan' });
    productId = prod.id;
  }
  const price = await stripe.prices.create({
    product: productId,
    unit_amount: plan.price * 100,
    currency: 'usd',
    recurring: { interval: 'month' },
    nickname: `Noctus ${plan.name} Monthly`,
  });
  return price.id;
}

// Actually applies a scheduled downgrade (called once its effective date has passed).
// For a downgrade-to-free, Stripe has already cancelled the subscription via
// cancel_at_period_end, so we just reflect that locally. For a downgrade to a
// cheaper paid plan, we switch the Stripe subscription's price with no proration
// (the new cycle simply starts billing at the new, lower rate).
async function applyPendingPlanChange(uid, sub) {
  const targetPlanId = sub.pendingPlanId;
  if (targetPlanId === 'free') {
    await upsertUser(uid, { plan: 'free' });
    return setSubscription(uid, {
      planId: 'free',
      status: sub.status === 'active' ? 'cancelled' : sub.status,
      pendingPlanId: null,
      pendingPlanEffectiveAt: null,
    });
  }

  const stripe = getStripe();
  if (stripe && sub.stripeSubscriptionId) {
    try {
      const stripeSub = await stripe.subscriptions.retrieve(sub.stripeSubscriptionId);
      const itemId = stripeSub.items.data[0]?.id;
      const priceId = await resolveStripePriceId(stripe, PLANS[targetPlanId]);
      await stripe.subscriptions.update(sub.stripeSubscriptionId, {
        items: [{ id: itemId, price: priceId }],
        proration_behavior: 'none',
        metadata: { uid, planId: targetPlanId },
      });
    } catch (e) {
      console.error('[billing] Failed to apply scheduled downgrade on Stripe:', e.message);
    }
  }
  await upsertUser(uid, { plan: targetPlanId });
  return setSubscription(uid, { planId: targetPlanId, pendingPlanId: null, pendingPlanEffectiveAt: null });
}

// Client-safe plan catalog — excludes internal fields such as priceId.
const SAFE_PLAN_FIELDS = [
  'name', 'price', 'agents', 'executions', 'indyMsgsPerHr',
  'customSparks', 'canCreateAgents', 'canQuickCreate',
];

function sanitizePlan(plan) {
  const safe = {};
  for (const field of SAFE_PLAN_FIELDS) {
    if (field in plan) safe[field] = plan[field];
  }
  return safe;
}

billingRoutes.get('/plans', (req, res) => {
  const plans = Object.fromEntries(
    Object.entries(PLANS).map(([id, plan]) => [id, sanitizePlan(plan)]),
  );
  res.json({ plans });
});

billingRoutes.get('/status', verifyToken, async (req, res) => {
  try {
    let [sub, user] = await Promise.all([
      getSubscription(req.user.uid),
      getUser(req.user.uid),
    ]);

    // A scheduled downgrade only actually switches once its billing cycle has
    // rolled over — apply it here the first time anyone checks status after that.
    if (sub?.pendingPlanId && sub?.pendingPlanEffectiveAt && Date.now() / 1000 >= sub.pendingPlanEffectiveAt) {
      sub = await applyPendingPlanChange(req.user.uid, sub);
      user = await getUser(req.user.uid);
    }

    // Centralized trial-expiry enforcement — demotes a lapsed trial to free (and
    // persists it) before the effective plan is derived below. Every other plan
    // gate draws from getEffectivePlan too, so expiry is no longer lazily
    // dependent on a user visiting this status endpoint.
    const effectivePlan = await getEffectivePlan(req.user.uid);
    user = await getUser(req.user.uid);

    const planId = effectivePlan;
    const planMeta = PLANS[planId] || PLANS.free;

    let card = null;
    if (sub?.hasPaymentMethod && sub?.stripeCustomerId) {
      const stripe = getStripe();
      if (stripe) {
        try {
          const customer = await stripe.customers.retrieve(sub.stripeCustomerId, {
            expand: ['invoice_settings.default_payment_method'],
          });
          const pm = customer?.invoice_settings?.default_payment_method;
          if (pm?.card) {
            card = { brand: pm.card.brand, last4: pm.card.last4, expMonth: pm.card.exp_month, expYear: pm.card.exp_year };
          }
        } catch (e) {
          console.error('[billing/status] Failed to fetch card details:', e.message);
        }
      }
    }

    res.json({ subscription: sub || null, planId, planMeta, card });
  } catch (err) {
console.error('[billing] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Checkout ──────────────────────────────────────────────────────────────────

billingRoutes.post('/checkout', verifyToken, async (req, res) => {
  try {
    const { planId } = req.body;
    const plan = PLANS[planId];
    if (!plan) return res.status(400).json({ error: 'Invalid plan' });

    // Free plan — no Stripe needed, just set the plan in DB
    if (planId === 'free') {
      await upsertUser(req.user.uid, { plan: 'free' });
      return res.json({ activated: true, planId: 'free', message: 'Free plan activated.' });
    }

    const stripe = getStripe();
    if (!stripe) {
      return res.status(503).json({ error: 'Stripe is not configured on the server. Add STRIPE_SECRET_KEY to Railway env vars.' });
    }

    const priceId = await resolveStripePriceId(stripe, plan);
    const user = await getUser(req.user.uid);

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${process.env.FRONTEND_URL}/billing?success=1&plan=${planId}`,
      cancel_url:  `${process.env.FRONTEND_URL}/billing`,
      customer_email: user?.email || req.user.email,
      billing_address_collection: 'required',
      metadata: { uid: req.user.uid, planId },
      subscription_data: {
        metadata: { uid: req.user.uid, planId },
      },
    });

    res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    console.error('[billing/checkout]', err.message);
res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Change plan ────────────────────────────────────────────────────────────────
// Upgrades switch immediately and charge the prorated difference right away.
// Downgrades (including down to Free) are scheduled — the current plan and
// access stay active through the end of the paid billing cycle, then it
// switches over (applied lazily — see applyPendingPlanChange / GET /status).

billingRoutes.post('/change-plan', verifyToken, async (req, res) => {
  try {
    const { planId } = req.body;
    const targetPlan = PLANS[planId];
    if (!targetPlan) return res.status(400).json({ error: 'Invalid plan' });

    const sub = await getSubscription(req.user.uid);
    const currentPlanId = sub?.planId || 'free';

    if (currentPlanId === planId && !sub?.pendingPlanId) {
      return res.json({ changed: false, message: 'Already on this plan.' });
    }

    const hasActiveSub = !!(sub?.stripeSubscriptionId && sub?.status === 'active' && !sub?.cancelAtPeriodEnd);

    // No Stripe subscription to modify yet — either activating Free directly,
    // or starting a brand-new paid subscription via Checkout.
    if (!hasActiveSub) {
      if (planId === 'free') {
        await upsertUser(req.user.uid, { plan: 'free' });
        await setSubscription(req.user.uid, { planId: 'free', pendingPlanId: null, pendingPlanEffectiveAt: null });
        return res.json({ activated: true, planId: 'free' });
      }
      const stripe = getStripe();
      if (!stripe) return res.status(503).json({ error: 'Stripe is not configured on the server. Add STRIPE_SECRET_KEY to Railway env vars.' });

      const priceId = await resolveStripePriceId(stripe, targetPlan);
      const user = await getUser(req.user.uid);
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        payment_method_types: ['card'],
        line_items: [{ price: priceId, quantity: 1 }],
        success_url: `${process.env.FRONTEND_URL}/billing?success=1&plan=${planId}`,
        cancel_url:  `${process.env.FRONTEND_URL}/billing`,
        customer_email: user?.email || req.user.email,
        billing_address_collection: 'required',
        metadata: { uid: req.user.uid, planId },
        subscription_data: { metadata: { uid: req.user.uid, planId } },
      });
      return res.json({ url: session.url, sessionId: session.id });
    }

    const stripe = getStripe();
    if (!stripe) return res.status(503).json({ error: 'Stripe is not configured on the server.' });

    const isDowngrade = planId === 'free' || planRank(planId) < planRank(currentPlanId);

    if (isDowngrade) {
      const effectiveAt = sub.currentPeriodEnd || Math.floor(Date.now() / 1000) + DEFAULT_CYCLE_SECONDS;
      if (planId === 'free') {
        await stripe.subscriptions.update(sub.stripeSubscriptionId, { cancel_at_period_end: true });
      }
      await setSubscription(req.user.uid, {
        cancelAtPeriodEnd: planId === 'free' ? true : sub.cancelAtPeriodEnd,
        pendingPlanId: planId,
        pendingPlanEffectiveAt: effectiveAt,
      });
      return res.json({ scheduled: true, planId, effectiveAt });
    }

    // Upgrade — switch now, immediately invoice the prorated difference.
    const stripeSub = await stripe.subscriptions.retrieve(sub.stripeSubscriptionId);
    const itemId = stripeSub.items.data[0]?.id;
    const priceId = await resolveStripePriceId(stripe, targetPlan);
    await stripe.subscriptions.update(sub.stripeSubscriptionId, {
      items: [{ id: itemId, price: priceId }],
      proration_behavior: 'always_invoice',
      metadata: { uid: req.user.uid, planId },
    });
    await upsertUser(req.user.uid, { plan: planId });
    await setSubscription(req.user.uid, {
      planId, status: 'active', pendingPlanId: null, pendingPlanEffectiveAt: null, cancelAtPeriodEnd: false,
    });
    res.json({ upgraded: true, planId });
  } catch (err) {
    console.error('[billing/change-plan]', err.message);
res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Cancel ────────────────────────────────────────────────────────────────────
// Default: cancel at period end — access and billing continue through the
// month already paid for, then it stops. `immediate: true` ends access right
// now with no refund for the current period (frontend must warn about this
// before calling with immediate:true).

billingRoutes.post('/cancel', verifyToken, async (req, res) => {
  try {
    const { immediate } = req.body || {};
    const sub = await getSubscription(req.user.uid);
    if (!sub?.stripeSubscriptionId) return res.status(400).json({ error: 'No active subscription to cancel.' });

    const stripe = getStripe();
    if (!stripe) return res.status(503).json({ error: 'Stripe is not configured on the server.' });

    if (immediate) {
      await stripe.subscriptions.cancel(sub.stripeSubscriptionId);
      await upsertUser(req.user.uid, { plan: 'free' });
      await setSubscription(req.user.uid, {
        status: 'cancelled', planId: 'free', cancelAtPeriodEnd: false, pendingPlanId: null, pendingPlanEffectiveAt: null,
      });
      return res.json({ cancelled: true, immediate: true });
    }

    const effectiveAt = sub.currentPeriodEnd || Math.floor(Date.now() / 1000) + DEFAULT_CYCLE_SECONDS;
    await stripe.subscriptions.update(sub.stripeSubscriptionId, { cancel_at_period_end: true });
    await setSubscription(req.user.uid, { cancelAtPeriodEnd: true, pendingPlanId: 'free', pendingPlanEffectiveAt: effectiveAt });
    res.json({ cancelled: true, immediate: false, effectiveAt });
  } catch (err) {
    console.error('[billing/cancel]', err.message);
res.status(500).json({ error: 'Internal server error' });
  }
});

// Undo a scheduled (non-immediate) cancellation before it takes effect.
billingRoutes.post('/resume', verifyToken, async (req, res) => {
  try {
    const sub = await getSubscription(req.user.uid);
    if (!sub?.stripeSubscriptionId) return res.status(400).json({ error: 'No subscription found.' });

    const stripe = getStripe();
    if (!stripe) return res.status(503).json({ error: 'Stripe is not configured on the server.' });

    await stripe.subscriptions.update(sub.stripeSubscriptionId, { cancel_at_period_end: false });
    await setSubscription(req.user.uid, { cancelAtPeriodEnd: false, pendingPlanId: null, pendingPlanEffectiveAt: null });
    res.json({ resumed: true });
  } catch (err) {
    console.error('[billing/resume]', err.message);
res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Save a card without charging (Stripe Checkout in setup mode) ──────────────
// Used to collect a payment method up front for free-plan users, before their
// first agent can activate. Weekly usage billing then charges this card via
// the existing Sunday cron, same as paid-plan subscribers.

billingRoutes.post('/setup-card', verifyToken, async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) {
      return res.status(503).json({ error: 'Stripe is not configured on the server. Add STRIPE_SECRET_KEY to Railway env vars.' });
    }

    const user = await getUser(req.user.uid);
    let sub = await getSubscription(req.user.uid);
    let customerId = sub?.stripeCustomerId;

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user?.email || req.user.email,
        metadata: { uid: req.user.uid },
      });
      customerId = customer.id;
      await setSubscription(req.user.uid, { stripeCustomerId: customerId });
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'setup',
      customer: customerId,
      payment_method_types: ['card'],
      success_url: `${process.env.FRONTEND_URL}/billing?card_setup=1`,
      cancel_url:  `${process.env.FRONTEND_URL}/billing`,
      metadata: { uid: req.user.uid },
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error('[billing/setup-card]', err.message);
res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Usage summary (last 7 days) ───────────────────────────────────────────────

billingRoutes.get('/usage', verifyToken, async (req, res) => {
  try {
    const usage = await getWeeklyUsage(req.user.uid);
    res.json({ usage });
  } catch (err) {
console.error('[billing] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Create Stripe invoice for unbilled usage ──────────────────────────────────

billingRoutes.post('/invoice', verifyToken, async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) return res.status(503).json({ error: 'Stripe not configured.' });

    const sub = await getSubscription(req.user.uid);
    if (!sub?.stripeCustomerId) return res.status(400).json({ error: 'No Stripe customer found. Subscribe to a plan first.' });

    const unbilledRows = await getUnbilledRows(req.user.uid);
    const totalCents   = unbilledRows.reduce((s, r) => s + (r.costCents || 0), 0);

    if (totalCents < 1) {
      return res.json({ invoiced: false, reason: 'No unbilled usage', totalCents: 0 });
    }

    const invoice = await stripe.invoices.create({
      customer:          sub.stripeCustomerId,
      auto_advance:      false,
      collection_method: 'charge_automatically',
      description:       `Noctus agent executions — ${unbilledRows.length} runs`,
    });

    await stripe.invoiceItems.create({
      customer:    sub.stripeCustomerId,
      invoice:     invoice.id,
      amount:      totalCents,
      currency:    'usd',
      description: `${unbilledRows.length} agent execution${unbilledRows.length !== 1 ? 's' : ''}`,
    });

    const finalised = await stripe.invoices.finalizeInvoice(invoice.id, { auto_advance: true });
    await markBilled(unbilledRows.map(r => r.id), finalised.id);

    res.json({
      invoiced:  true,
      invoiceId: finalised.id,
      totalCents,
      runs:      unbilledRows.length,
      url:       finalised.hosted_invoice_url,
    });
  } catch (err) {
console.error('[billing] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

billingRoutes.get('/invoices', verifyToken, async (req, res) => {
  try {
    const stripe = getStripe();
    const sub = await getSubscription(req.user.uid);

    if (!stripe || !sub?.stripeCustomerId) {
      return res.json({ invoices: [], noStripe: !stripe });
    }

    const list = await stripe.invoices.list({ customer: sub.stripeCustomerId, limit: 24 });
    res.json({ invoices: list.data });
  } catch (err) {
console.error('[billing] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

billingRoutes.post('/portal', verifyToken, async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) return res.status(503).json({ error: 'Stripe not configured.' });

    const sub = await getSubscription(req.user.uid);
    if (!sub?.stripeCustomerId) return res.status(400).json({ error: 'No subscription found. Subscribe to a plan first.' });

    const session = await stripe.billingPortal.sessions.create({
      customer:   sub.stripeCustomerId,
      return_url: `${process.env.FRONTEND_URL}/billing`,
    });
    res.json({ url: session.url });
  } catch (err) {
console.error('[billing] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

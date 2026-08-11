import { Router } from 'express';
import Stripe from 'stripe';
import { verifyToken } from '../middleware/auth.js';
import { getUser, upsertUser, getSubscription, setSubscription } from '../data/store.js';
import { getWeeklyUsage, getUnbilledRows, markBilled } from '../data/usage.js';

export const billingRoutes = Router();

// ── Plan catalog ──────────────────────────────────────────────────────────────
// agents: -1 = unlimited | executions: -1 = unlimited | indyMsgsPerHr: -1 = unlimited

export const PLANS = {
  free: {
    name: 'Free', price: 0, agents: 3, executions: 50,
    indyMsgsPerHr: 2, canCreateAgents: false, canQuickCreate: false,
    priceId: null,
  },
  starter: {
    name: 'Starter', price: 29, agents: 15, executions: 2000,
    indyMsgsPerHr: 10, canCreateAgents: true, canQuickCreate: false,
    priceId: process.env.STRIPE_PRICE_ID_STARTER,
  },
  pro: {
    name: 'Pro', price: 79, agents: 40, executions: 10000,
    indyMsgsPerHr: 40, canCreateAgents: true, canQuickCreate: true,
    priceId: process.env.STRIPE_PRICE_ID_PRO,
  },
  business: {
    name: 'Business', price: 199, agents: -1, executions: -1,
    indyMsgsPerHr: -1, canCreateAgents: true, canQuickCreate: true,
    priceId: process.env.STRIPE_PRICE_ID_BUSINESS,
  },
};

function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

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

billingRoutes.get('/plans', (req, res) => {
  res.json({ plans: PLANS });
});

billingRoutes.get('/status', verifyToken, async (req, res) => {
  try {
    const [sub, user] = await Promise.all([
      getSubscription(req.user.uid),
      getUser(req.user.uid),
    ]);
    const planId = sub?.planId || user?.plan || 'free';
    const planMeta = PLANS[planId] || PLANS.free;
    res.json({ subscription: sub || null, planId, planMeta });
  } catch (err) {
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
  }
});

// ── Usage summary (last 7 days) ───────────────────────────────────────────────

billingRoutes.get('/usage', verifyToken, async (req, res) => {
  try {
    const usage = await getWeeklyUsage(req.user.uid);
    res.json({ usage });
  } catch (err) {
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
  }
});

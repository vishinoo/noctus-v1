import { Router } from 'express';
import Stripe from 'stripe';
import { verifyToken } from '../middleware/auth.js';
import { getUser, upsertUser, getSubscription, setSubscription } from '../data/store.js';
import { getWeeklyUsage, getUnbilledRows, markBilled, getUnbilledTotal } from '../data/usage.js';

export const billingRoutes = Router();

function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

const PLANS = {
  starter: { name: 'Starter', price: 29, agents: 3, executions: 1000, priceId: process.env.STRIPE_PRICE_ID_STARTER },
  pro: { name: 'Pro', price: 79, agents: 10, executions: 10000, priceId: process.env.STRIPE_PRICE_ID_PRO },
  business: { name: 'Business', price: 199, agents: -1, executions: -1, priceId: process.env.STRIPE_PRICE_ID_BUSINESS },
};

billingRoutes.get('/plans', (req, res) => {
  res.json({ plans: PLANS });
});

billingRoutes.get('/status', verifyToken, async (req, res) => {
  try {
    const sub = await getSubscription(req.user.uid);
    res.json({ subscription: sub || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

billingRoutes.post('/checkout', verifyToken, async (req, res) => {
  try {
    const stripe = getStripe();
    const { planId } = req.body;
    const plan = PLANS[planId];
    if (!plan) return res.status(400).json({ error: 'Invalid plan' });

    if (!stripe) {
      return res.json({ url: null, demo: true, message: 'Stripe not configured. In production, redirects to Stripe Checkout.', plan });
    }

    if (!plan.priceId) {
      return res.status(400).json({ error: `STRIPE_PRICE_ID_${planId.toUpperCase()} is not set in .env` });
    }

    const user = await getUser(req.user.uid);
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: plan.priceId, quantity: 1 }],
      success_url: `${process.env.FRONTEND_URL}/billing?success=1`,
      cancel_url: `${process.env.FRONTEND_URL}/billing`,
      customer_email: user?.email || req.user.email,
      metadata: { uid: req.user.uid, planId },
    });

    res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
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
// Idempotent: only rows with invoice_id = NULL are included. Once invoiced,
// those rows are stamped with the Stripe invoice ID so they can't be billed again.

billingRoutes.post('/invoice', verifyToken, async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) return res.json({ demo: true, message: 'Stripe not configured.' });

    const sub = await getSubscription(req.user.uid);
    if (!sub?.stripeCustomerId) return res.status(400).json({ error: 'No Stripe customer found' });

    // Only unbilled rows (invoice_id IS NULL)
    const unbilledRows = await getUnbilledRows(req.user.uid);
    const totalCents   = unbilledRows.reduce((s, r) => s + (r.costCents || 0), 0);

    if (totalCents < 1) {
      return res.json({ invoiced: false, reason: 'No unbilled usage', totalCents: 0 });
    }

    // Create a draft invoice, attach the item, then finalize — all in one go
    const invoice = await stripe.invoices.create({
      customer:           sub.stripeCustomerId,
      auto_advance:       false, // we finalise manually below
      collection_method:  'charge_automatically',
      description:        `Noctus agent executions — ${unbilledRows.length} runs`,
    });

    await stripe.invoiceItems.create({
      customer:    sub.stripeCustomerId,
      invoice:     invoice.id,
      amount:      totalCents,
      currency:    'usd',
      description: `${unbilledRows.length} agent execution${unbilledRows.length !== 1 ? 's' : ''}`,
    });

    const finalised = await stripe.invoices.finalizeInvoice(invoice.id, { auto_advance: true });

    // Stamp all billed rows so they won't be included in future invoices
    await markBilled(unbilledRows.map(r => r.id), finalised.id);

    res.json({
      invoiced:   true,
      invoiceId:  finalised.id,
      totalCents,
      runs:       unbilledRows.length,
      url:        finalised.hosted_invoice_url,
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
      const usage = await getWeeklyUsage(req.user.uid);
      const demo = usage?.totalCents > 0 ? [{
        id: 'inv_demo_001',
        number: 'INV-2026-001',
        created: Math.floor(Date.now() / 1000) - 3 * 86400,
        amount_paid: usage.totalCents,
        status: 'paid',
        hosted_invoice_url: null,
        description: `${usage.totalRuns} agent execution${usage.totalRuns !== 1 ? 's' : ''}`,
        period_start: Math.floor(Date.now() / 1000) - 10 * 86400,
        period_end: Math.floor(Date.now() / 1000) - 3 * 86400,
      }] : [];
      return res.json({ invoices: demo, demo: true });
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
    if (!stripe) return res.json({ demo: true, message: 'Stripe not configured.' });

    const sub = await getSubscription(req.user.uid);
    if (!sub?.stripeCustomerId) return res.status(400).json({ error: 'No subscription found' });

    const session = await stripe.billingPortal.sessions.create({
      customer: sub.stripeCustomerId,
      return_url: `${process.env.FRONTEND_URL}/billing`,
    });
    res.json({ url: session.url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

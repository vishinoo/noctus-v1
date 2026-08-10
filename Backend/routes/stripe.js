import Stripe from 'stripe';
import { upsertUser, setSubscription } from '../data/store.js';

export async function stripeWebhook(req, res) {
  if (!process.env.STRIPE_SECRET_KEY) return res.json({ received: true });

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const sig = req.headers['stripe-signature'];

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).json({ error: `Webhook error: ${err.message}` });
  }

  const data = event.data.object;

  switch (event.type) {
    case 'checkout.session.completed': {
      const { uid, planId } = data.metadata;
      if (uid && data.subscription) {
        // Tag the Stripe subscription with uid so future events (update/cancel) can look it up
        await stripe.subscriptions.update(data.subscription, { metadata: { uid, planId } });
        await setSubscription(uid, {
          planId,
          status: 'active',
          stripeCustomerId:     data.customer,
          stripeSubscriptionId: data.subscription,
          startedAt:            new Date().toISOString(),
        });
        await upsertUser(uid, { plan: planId });
      }
      break;
    }
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      // uid is stored in subscription metadata during checkout.session.completed
      const uid = data.metadata?.uid;
      if (uid) {
        const status = event.type === 'customer.subscription.deleted' ? 'cancelled' : data.status;
        await setSubscription(uid, {
          status,
          currentPeriodEnd: data.current_period_end,
          cancelAtPeriodEnd: data.cancel_at_period_end,
        });
        console.log(`[webhooks] Subscription ${data.id} updated for uid=${uid}: status=${status}`);
      }
      break;
    }
  }

  res.json({ received: true });
}

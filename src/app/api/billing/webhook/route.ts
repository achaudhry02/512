import { billingStatus, getStripe, tierFromPrice } from "@/billing/stripe";
import { getStore } from "@/data/memory";
import type Stripe from "stripe";

export async function POST(request: Request) {
  const status = billingStatus();
  if (!status.active) return Response.json({ error: status.reason }, { status: 409 });
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return Response.json({ error: "Billing is inactive." }, { status: 409 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: "Missing signature." }, { status: 400 });
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch {
    return Response.json({ error: "Invalid signature." }, { status: 400 });
  }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object as Stripe.Checkout.Session;
    const paid = session.payment_status === "paid" || session.payment_status === "no_payment_required";
    if (!paid) return Response.json({ received: true, fulfilled: false });
    const userId = session.metadata?.userId || session.client_reference_id;
    const requested = session.metadata?.tier;
    const tier = requested === "starter" || requested === "pro" || requested === "business" ? requested : tierFromPrice(null);
    if (userId && tier !== "free") {
      const user = getStore().getUser(userId);
      if (user) {
        user.tier = tier;
        user.billingActive = true;
      }
    }
  }
  if (event.type === "customer.subscription.deleted") {
    const subscription = event.data.object as Stripe.Subscription;
    const userId = subscription.metadata?.userId;
    const user = userId ? getStore().getUser(userId) : null;
    if (user) user.tier = "free";
  }
  return Response.json({ received: true });
}

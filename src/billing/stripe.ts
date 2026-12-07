import Stripe from "stripe";
import { planByTier, type PlanTier } from "@/domain/entitlements";

export interface BillingStatus {
  active: boolean;
  reason: string | null;
}

/** Billing stays off unless it is explicitly enabled and both secrets exist. */
export function billingStatus(): BillingStatus {
  if (process.env.BILLING_ENABLED !== "true") {
    return { active: false, reason: "BILLING_ENABLED is not true. Checkout is inactive." };
  }
  if (!process.env.STRIPE_SECRET_KEY) {
    return { active: false, reason: "STRIPE_SECRET_KEY is not set. Checkout is inactive." };
  }
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return { active: false, reason: "STRIPE_WEBHOOK_SECRET is not set. Checkout is inactive." };
  }
  return { active: true, reason: null };
}

export function getStripe(): Stripe | null {
  if (!billingStatus().active) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY as string);
}

export function priceIdFor(tier: Exclude<PlanTier, "free">): string | null {
  const name = tier === "starter" ? "STRIPE_PRICE_STARTER" : tier === "pro" ? "STRIPE_PRICE_PRO" : "STRIPE_PRICE_BUSINESS";
  return process.env[name] || null;
}

export async function createCheckout(input: {
  tier: Exclude<PlanTier, "free">;
  userId: string;
  email: string;
  origin: string;
}): Promise<{ url: string } | { error: string }> {
  const stripe = getStripe();
  const price = priceIdFor(input.tier);
  if (!stripe || !price) {
    return { error: billingStatus().reason ?? "Stripe price id is not configured for that tier." };
  }
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer_email: input.email,
    line_items: [{ price, quantity: 1 }],
    success_url: `${input.origin}/billing?checkout=return`,
    cancel_url: `${input.origin}/billing?checkout=cancel`,
    client_reference_id: input.userId,
    metadata: { userId: input.userId, tier: input.tier },
  });
  if (!session.url) return { error: "Stripe did not return a checkout URL." };
  return { url: session.url };
}

export function tierFromPrice(priceId: string | null | undefined): PlanTier {
  if (priceId && priceId === process.env.STRIPE_PRICE_STARTER) return "starter";
  if (priceId && priceId === process.env.STRIPE_PRICE_PRO) return "pro";
  if (priceId && priceId === process.env.STRIPE_PRICE_BUSINESS) return "business";
  return "free";
}

export function describePlan(tier: PlanTier): string {
  const plan = planByTier(tier);
  return `${plan.name} $${(plan.priceCents / 100).toFixed(2)}/month`;
}

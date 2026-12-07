export type PlanTier = "free" | "starter" | "pro" | "business";

export interface Plan {
  tier: PlanTier;
  name: string;
  /** Monthly price in cents. Zero for Free. */
  priceCents: number;
  analysesPerMonth: number;
  scansPerMonth: number;
  scanRowsPerMonth: number;
  historyDays: number;
  alerts: number;
  exports: boolean;
  trackedProducts: number;
}

export const PLANS: Plan[] = [
  {
    tier: "free",
    name: "Free",
    priceCents: 0,
    analysesPerMonth: 25,
    scansPerMonth: 1,
    scanRowsPerMonth: 50,
    historyDays: 7,
    alerts: 3,
    exports: false,
    trackedProducts: 5,
  },
  {
    tier: "starter",
    name: "Starter",
    priceCents: 1999,
    analysesPerMonth: 200,
    scansPerMonth: 10,
    scanRowsPerMonth: 500,
    historyDays: 90,
    alerts: 25,
    exports: true,
    trackedProducts: 50,
  },
  {
    tier: "pro",
    name: "Pro",
    priceCents: 3999,
    analysesPerMonth: 1000,
    scansPerMonth: 40,
    scanRowsPerMonth: 2000,
    historyDays: 365,
    alerts: 100,
    exports: true,
    trackedProducts: 250,
  },
  {
    tier: "business",
    name: "Business",
    priceCents: 7999,
    analysesPerMonth: 5000,
    scansPerMonth: 200,
    scanRowsPerMonth: 10000,
    historyDays: 365,
    alerts: 500,
    exports: true,
    trackedProducts: 2000,
  },
];

export function planByTier(tier: PlanTier): Plan {
  return PLANS.find((plan) => plan.tier === tier) ?? PLANS[0]!;
}

export interface ProfitInput {
  priceCents: number | null;
  costCents: number | null;
  referralRate: number | null;
  fulfillmentCents: number | null;
  storageCents: number | null;
  closingCents: number | null;
  inboundCents: number | null;
}

export interface StressPoint {
  dropPct: 5 | 10 | 15 | 20;
  priceCents: number | null;
  netCents: number | null;
  roi: number | null;
  margin: number | null;
  stillProfitable: boolean | null;
}

export interface ProfitResult {
  complete: boolean;
  missing: string[];
  priceCents: number | null;
  costCents: number | null;
  feeCents: number | null;
  referralCents: number | null;
  netCents: number | null;
  /** Net profit divided by cost. Null when cost is missing or zero. */
  roi: number | null;
  /** Net profit divided by price. */
  margin: number | null;
  breakEvenCents: number | null;
  stress: StressPoint[];
}

function missingOf(input: ProfitInput): string[] {
  const missing: string[] = [];
  if (input.priceCents === null) missing.push("price");
  if (input.costCents === null) missing.push("wholesale_cost");
  if (input.referralRate === null) missing.push("referral_rate");
  if (input.fulfillmentCents === null) missing.push("fulfillment_fee");
  if (input.storageCents === null) missing.push("storage_fee");
  if (input.closingCents === null) missing.push("closing_fee");
  if (input.inboundCents === null) missing.push("inbound_shipping");
  return missing;
}

function feesAt(priceCents: number, input: ProfitInput): number | null {
  if (
    input.referralRate === null ||
    input.fulfillmentCents === null ||
    input.storageCents === null ||
    input.closingCents === null ||
    input.inboundCents === null
  ) {
    return null;
  }
  const referral = Math.round(priceCents * input.referralRate);
  return referral + input.fulfillmentCents + input.storageCents + input.closingCents + input.inboundCents;
}

function ratios(netCents: number | null, priceCents: number | null, costCents: number | null) {
  const roi =
    netCents === null || costCents === null || costCents <= 0 ? null : netCents / costCents;
  const margin =
    netCents === null || priceCents === null || priceCents <= 0 ? null : netCents / priceCents;
  return { roi, margin };
}

export function calculateProfit(input: ProfitInput): ProfitResult {
  const missing = missingOf(input);
  const complete = missing.length === 0;
  const priceCents = input.priceCents;
  const costCents = input.costCents;
  const referralCents =
    priceCents === null || input.referralRate === null ? null : Math.round(priceCents * input.referralRate);
  const feeCents = priceCents === null ? null : feesAt(priceCents, input);
  const netCents =
    complete && priceCents !== null && costCents !== null && feeCents !== null
      ? priceCents - costCents - feeCents
      : null;
  const { roi, margin } = ratios(netCents, priceCents, costCents);

  const independent =
    input.fulfillmentCents !== null &&
    input.storageCents !== null &&
    input.closingCents !== null &&
    input.inboundCents !== null
      ? input.fulfillmentCents + input.storageCents + input.closingCents + input.inboundCents
      : null;

  let breakEvenCents: number | null = null;
  if (
    complete &&
    costCents !== null &&
    independent !== null &&
    input.referralRate !== null &&
    input.referralRate < 1 &&
    input.referralRate >= 0
  ) {
    let candidate = Math.ceil((costCents + independent) / (1 - input.referralRate));
    const netAt = (price: number) => {
      const fees = feesAt(price, input);
      return fees === null ? null : price - costCents - fees;
    };
    for (let step = 0; step < 8; step += 1) {
      const net = netAt(candidate);
      if (net !== null && net >= 0) break;
      candidate += 1;
    }
    while (candidate > 0) {
      const lower = netAt(candidate - 1);
      if (lower === null || lower < 0) break;
      candidate -= 1;
    }
    breakEvenCents = candidate;
  }

  const drops: Array<5 | 10 | 15 | 20> = [5, 10, 15, 20];
  const stress: StressPoint[] = drops.map((dropPct) => {
    if (!complete || priceCents === null || costCents === null) {
      return { dropPct, priceCents: null, netCents: null, roi: null, margin: null, stillProfitable: null };
    }
    const stressed = Math.round((priceCents * (100 - dropPct)) / 100);
    const fees = feesAt(stressed, input);
    const net = fees === null ? null : stressed - costCents - fees;
    const ratio = ratios(net, stressed, costCents);
    return {
      dropPct,
      priceCents: stressed,
      netCents: net,
      roi: ratio.roi,
      margin: ratio.margin,
      stillProfitable: net === null ? null : net > 0,
    };
  });

  return {
    complete,
    missing,
    priceCents,
    costCents,
    feeCents,
    referralCents,
    netCents,
    roi,
    margin,
    breakEvenCents,
    stress,
  };
}

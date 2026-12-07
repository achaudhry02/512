import type { OfferRecord, SellerSummary } from "./types";

/**
 * Offer count and seller counts are different measurements.
 * Unique sellers stay unknown if any offer is missing a seller id,
 * so an offer count is never reused as a seller count.
 */
export function summarizeOffers(offers: OfferRecord[] | null): SellerSummary {
  if (offers === null) {
    return {
      offerCount: null,
      uniqueSellerCount: null,
      fbaSellerCount: null,
      fbmSellerCount: null,
      amazonRetailPresent: null,
    };
  }

  const offerCount = offers.length;
  const missingSeller = offers.some((offer) => !offer.sellerId);
  const ids = new Set(offers.map((offer) => offer.sellerId).filter((id): id is string => Boolean(id)));
  const fba = new Set(
    offers
      .filter((offer) => offer.fulfillment === "FBA" && offer.sellerId)
      .map((offer) => offer.sellerId as string),
  );
  const fbm = new Set(
    offers
      .filter((offer) => offer.fulfillment === "FBM" && offer.sellerId)
      .map((offer) => offer.sellerId as string),
  );
  const amazonKnown = offers.every((offer) => offer.fulfillment !== "unknown");
  const amazonRetailPresent = amazonKnown
    ? offers.some((offer) => offer.fulfillment === "AMAZON")
    : null;

  return {
    offerCount,
    uniqueSellerCount: missingSeller ? null : ids.size,
    fbaSellerCount: missingSeller ? null : fba.size,
    fbmSellerCount: missingSeller ? null : fbm.size,
    amazonRetailPresent,
  };
}

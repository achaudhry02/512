import type { SalesConfidence, SalesGrain } from "./types";

export interface CalibrationBand {
  category: string;
  bsrMin: number;
  bsrMax: number;
  conservative: number;
  expected: number;
  optimistic: number;
  confidence: Exclude<SalesConfidence, "unavailable">;
}

export interface SalesEstimateInput {
  boughtPastMonth: number | null;
  bsr: number | null;
  category: string | null;
  grain: SalesGrain;
  /** User-supplied calibration only. There is no built-in BSR curve. */
  calibration: CalibrationBand[];
  synthetic: boolean;
  /** Explicit demo figure. Ignored unless synthetic is true. */
  syntheticUnits: number | null;
}

export interface SalesEstimate {
  grain: SalesGrain;
  conservative: number | null;
  expected: number | null;
  optimistic: number | null;
  confidence: SalesConfidence;
  status: "synthetic" | "badge_only" | "calibrated" | "broad" | "unavailable";
  methodology: string;
  synthetic: boolean;
}

export function estimateMonthlySales(input: SalesEstimateInput): SalesEstimate {
  if (input.synthetic) {
    if (input.syntheticUnits === null) {
      return {
        grain: input.grain,
        conservative: null,
        expected: null,
        optimistic: null,
        confidence: "unavailable",
        status: "unavailable",
        methodology: "Synthetic demo record has no unit figure. Nothing was invented.",
        synthetic: true,
      };
    }
    return {
      grain: input.grain,
      conservative: input.syntheticUnits,
      expected: input.syntheticUnits,
      optimistic: input.syntheticUnits,
      confidence: "low",
      status: "synthetic",
      methodology:
        "Synthetic demo catalog figure. It is not marketplace data and is not mixed with live estimates.",
      synthetic: true,
    };
  }

  const category = input.category?.trim().toLowerCase() ?? null;
  const band =
    input.bsr === null || !category
      ? null
      : input.calibration.find(
          (row) =>
            row.category.trim().toLowerCase() === category &&
            input.bsr !== null &&
            input.bsr >= row.bsrMin &&
            input.bsr <= row.bsrMax,
        );

  if (band) {
    const wide = band.conservative <= 0 || band.optimistic / band.conservative > 3;
    return {
      grain: input.grain,
      conservative: band.conservative,
      expected: band.expected,
      optimistic: band.optimistic,
      confidence: wide ? "low" : band.confidence,
      status: wide ? "broad" : "calibrated",
      methodology: wide
        ? "User-supplied BSR band is too wide to treat as a point estimate. Shown as a broad range."
        : "User-supplied BSR calibration band. This is not a SourceScout default curve.",
      synthetic: false,
    };
  }

  if (input.boughtPastMonth !== null) {
    return {
      grain: input.grain,
      conservative: input.boughtPastMonth,
      expected: null,
      optimistic: null,
      confidence: "medium",
      status: "badge_only",
      methodology:
        "Amazon bought-past-month is a coarse lower-bound badge, not a unit forecast. Expected and optimistic stay unknown without calibration.",
      synthetic: false,
    };
  }

  return {
    grain: input.grain,
    conservative: null,
    expected: null,
    optimistic: null,
    confidence: "unavailable",
    status: "unavailable",
    methodology:
      "No bought-past-month badge and no calibration for this category. BSR was not converted into sales.",
    synthetic: false,
  };
}

import { ProviderGovernor } from "./governor";
import { createDataForSeoProvider, dataForSeoConfigured } from "./dataforseo";
import { demoProvider } from "./demo";
import { PROVIDER_STUBS } from "./stubs";
import type { AmazonProvider } from "./types";

export interface ProviderSelection {
  active: AmazonProvider;
  reason: string;
  stubs: AmazonProvider[];
}

const governors = new Map<string, ProviderGovernor>();

export function getGovernor(userId: string, spendCapUsd: number, monthlyQuota: number): ProviderGovernor {
  const existing = governors.get(userId);
  if (existing) return existing;
  const created = new ProviderGovernor(
    { rpm: 30, monthlyQuota, spendCapUsd, cacheTtlMs: 6 * 60 * 60 * 1000 },
    { callsThisMonth: 0, spendUsd: 0 },
  );
  governors.set(userId, created);
  return created;
}

/** Demo is the default whenever DataForSEO credentials are absent and demo mode is allowed. */
export function selectAmazonProvider(
  userId: string,
  spendCapUsd: number,
  monthlyQuota: number,
  allowDemo = true,
): ProviderSelection {
  const forced = process.env.AMAZON_PROVIDER?.toLowerCase();
  const live = createDataForSeoProvider(getGovernor(userId, spendCapUsd, monthlyQuota));
  if (forced === "dataforseo" || (dataForSeoConfigured() && forced !== "demo")) {
    return {
      active: live,
      reason: dataForSeoConfigured()
        ? "Live DataForSEO Amazon data is active. Demo rows are not mixed in."
        : "DataForSEO was selected but credentials are missing. Calls fail closed.",
      stubs: PROVIDER_STUBS,
    };
  }
  if (!allowDemo) {
    return {
      active: live,
      reason: "Demo data is disabled for this signed-in Supabase session, and no live Amazon credentials are set.",
      stubs: PROVIDER_STUBS,
    };
  }
  return {
    active: demoProvider,
    reason: "No DataForSEO credentials. The synthetic demo adapter is active.",
    stubs: [live, ...PROVIDER_STUBS],
  };
}

export function resetGovernors(): void {
  governors.clear();
}

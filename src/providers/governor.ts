export interface GovernorLimits {
  rpm: number;
  monthlyQuota: number;
  spendCapUsd: number;
  cacheTtlMs: number;
}

export interface GovernorState {
  callsThisMonth: number;
  spendUsd: number;
}

export class ProviderGovernor {
  private cache = new Map<string, { expires: number; value: unknown; costUsd: number }>();
  private inFlight = new Map<string, Promise<unknown>>();
  private recent: number[] = [];

  constructor(
    private limits: GovernorLimits,
    private state: GovernorState,
    private now: () => number = Date.now,
  ) {}

  snapshot(): GovernorState {
    return { callsThisMonth: this.state.callsThisMonth, spendUsd: this.state.spendUsd };
  }

  async run<T>(key: string, estimateUsd: number, fn: () => Promise<T>): Promise<{ value: T; cached: boolean; costUsd: number }> {
    const hit = this.cache.get(key);
    if (hit && hit.expires > this.now()) {
      return { value: hit.value as T, cached: true, costUsd: 0 };
    }
    const existing = this.inFlight.get(key);
    if (existing) {
      const value = (await existing) as T;
      return { value, cached: true, costUsd: 0 };
    }
    const gate = this.admit(estimateUsd);
    if (!gate.ok) {
      throw new GovernorError(gate.code, gate.message);
    }
    const promise = fn()
      .then((value) => {
        this.state.callsThisMonth += 1;
        this.state.spendUsd = roundUsd(this.state.spendUsd + estimateUsd);
        this.recent.push(this.now());
        this.cache.set(key, { expires: this.now() + this.limits.cacheTtlMs, value, costUsd: estimateUsd });
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });
    this.inFlight.set(key, promise);
    const value = await promise;
    return { value, cached: false, costUsd: estimateUsd };
  }

  private admit(estimateUsd: number): { ok: true } | { ok: false; code: "rate_limited" | "quota" | "spend_cap"; message: string } {
    const windowStart = this.now() - 60_000;
    this.recent = this.recent.filter((stamp) => stamp >= windowStart);
    if (this.recent.length >= this.limits.rpm) {
      return { ok: false, code: "rate_limited", message: "Provider rate limit reached. Try again in a minute." };
    }
    if (this.state.callsThisMonth >= this.limits.monthlyQuota) {
      return { ok: false, code: "quota", message: "Monthly provider quota is exhausted." };
    }
    if (this.state.spendUsd + estimateUsd > this.limits.spendCapUsd) {
      return { ok: false, code: "spend_cap", message: "This call would exceed the monthly spend cap." };
    }
    return { ok: true };
  }
}

export class GovernorError extends Error {
  constructor(
    readonly code: "rate_limited" | "quota" | "spend_cap",
    message: string,
  ) {
    super(message);
  }
}

function roundUsd(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export async function withBackoff<T>(
  fn: () => Promise<T>,
  options: {
    retries: number;
    sleep?: (ms: number) => Promise<void>;
    retryOn?: (error: unknown) => boolean;
  },
): Promise<T> {
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const retryOn = options.retryOn ?? (() => true);
  let last: unknown;
  for (let attempt = 0; attempt <= options.retries; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      last = error;
      if (attempt === options.retries || !retryOn(error)) throw error;
      await sleep(250 * 2 ** attempt);
    }
  }
  throw last;
}

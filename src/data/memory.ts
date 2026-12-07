import { randomUUID } from "node:crypto";
import { DEFAULT_RESEARCH } from "../domain/defaults";
import type { PlanTier } from "../domain/entitlements";
import type { ResearchDefaults } from "../domain/types";
import type { ScanJob, ScanRowOutput } from "../jobs/scan";

export interface SavedItem {
  id: string;
  userId: string;
  asin: string;
  title: string;
  note: string | null;
  synthetic: boolean;
  createdAt: string;
}

export interface TrackedItem {
  id: string;
  userId: string;
  asin: string;
  title: string;
  active: boolean;
  synthetic: boolean;
  createdAt: string;
}

export interface Snapshot {
  id: string;
  userId: string;
  asin: string;
  capturedAt: string;
  price: number | null;
  offerCount: number | null;
  uniqueSellerCount: number | null;
  fbaSellerCount: number | null;
  monthlySales: number | null;
  salesGrain: string;
  source: string;
  synthetic: boolean;
}

export interface AlertRule {
  id: string;
  userId: string;
  asin: string;
  alertType: "price_below" | "fba_sellers_above" | "score_below";
  threshold: number;
  enabled: boolean;
  createdAt: string;
}

export interface AlertEvent {
  id: string;
  userId: string;
  alertId: string;
  asin: string;
  message: string;
  createdAt: string;
}

export interface UsageEvent {
  id: string;
  userId: string;
  provider: string;
  operation: string;
  costUsd: number;
  cached: boolean;
  synthetic: boolean;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  userId: string;
  action: string;
  entity: string | null;
  createdAt: string;
}

export interface UserRecord {
  userId: string;
  email: string;
  displayName: string;
  role: "user" | "admin";
  settings: ResearchDefaults;
  tier: PlanTier;
  billingActive: boolean;
  saved: SavedItem[];
  tracked: TrackedItem[];
  snapshots: Snapshot[];
  jobs: ScanJob[];
  alerts: AlertRule[];
  alertEvents: AlertEvent[];
  usage: UsageEvent[];
  audit: AuditEvent[];
}

export class MemoryStore {
  private users = new Map<string, UserRecord>();

  constructor() {
    this.ensureUser({
      userId: "demo-researcher",
      email: "researcher@sourcescout.demo",
      displayName: "Demo Researcher",
      role: "user",
    });
    this.ensureUser({
      userId: "demo-admin",
      email: "admin@sourcescout.demo",
      displayName: "Demo Admin",
      role: "admin",
    });
  }

  ensureUser(input: { userId: string; email: string; displayName: string; role: "user" | "admin" }): UserRecord {
    const existing = this.users.get(input.userId);
    if (existing) return existing;
    const record: UserRecord = {
      ...input,
      settings: { ...DEFAULT_RESEARCH },
      tier: "free",
      billingActive: false,
      saved: [],
      tracked: [],
      snapshots: [],
      jobs: [],
      alerts: [],
      alertEvents: [],
      usage: [],
      audit: [],
    };
    this.users.set(input.userId, record);
    return record;
  }

  getUser(userId: string): UserRecord | null {
    return this.users.get(userId) ?? null;
  }

  updateSettings(userId: string, patch: Partial<ResearchDefaults>): ResearchDefaults {
    const user = this.require(userId);
    user.settings = { ...user.settings, ...patch };
    this.audit(userId, "settings.update", "user_settings");
    return user.settings;
  }

  listSaved(userId: string): SavedItem[] {
    return this.require(userId).saved.filter((item) => item.userId === userId);
  }

  saveProduct(userId: string, input: Omit<SavedItem, "id" | "userId" | "createdAt">): SavedItem {
    const user = this.require(userId);
    const existing = user.saved.find((item) => item.asin === input.asin);
    if (existing) return existing;
    const item: SavedItem = { ...input, id: randomUUID(), userId, createdAt: new Date().toISOString() };
    user.saved.unshift(item);
    this.audit(userId, "opportunity.save", input.asin);
    return item;
  }

  deleteSaved(userId: string, id: string): boolean {
    const user = this.require(userId);
    const before = user.saved.length;
    user.saved = user.saved.filter((item) => item.id !== id || item.userId !== userId);
    return user.saved.length !== before;
  }

  listTracked(userId: string): TrackedItem[] {
    return this.require(userId).tracked.filter((item) => item.userId === userId);
  }

  trackProduct(userId: string, input: Omit<TrackedItem, "id" | "userId" | "createdAt" | "active">): TrackedItem {
    const user = this.require(userId);
    const existing = user.tracked.find((item) => item.asin === input.asin);
    if (existing) {
      existing.active = true;
      return existing;
    }
    const item: TrackedItem = { ...input, id: randomUUID(), userId, active: true, createdAt: new Date().toISOString() };
    user.tracked.unshift(item);
    this.audit(userId, "product.track", input.asin);
    return item;
  }

  addSnapshot(userId: string, input: Omit<Snapshot, "id" | "userId" | "capturedAt"> & { capturedAt?: string }): Snapshot {
    const user = this.require(userId);
    const snapshot: Snapshot = {
      ...input,
      id: randomUUID(),
      userId,
      capturedAt: input.capturedAt ?? new Date().toISOString(),
    };
    user.snapshots.push(snapshot);
    this.evaluateAlerts(user, snapshot);
    return snapshot;
  }

  listSnapshots(userId: string, asin: string): Snapshot[] {
    return this.require(userId)
      .snapshots.filter((item) => item.userId === userId && item.asin === asin)
      .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
  }

  addAlert(userId: string, input: Omit<AlertRule, "id" | "userId" | "createdAt" | "enabled">): AlertRule {
    const user = this.require(userId);
    const alert: AlertRule = { ...input, id: randomUUID(), userId, enabled: true, createdAt: new Date().toISOString() };
    user.alerts.push(alert);
    return alert;
  }

  listAlerts(userId: string): AlertRule[] {
    return this.require(userId).alerts.filter((item) => item.userId === userId);
  }

  listAlertEvents(userId: string): AlertEvent[] {
    return this.require(userId).alertEvents.filter((item) => item.userId === userId);
  }

  recordUsage(userId: string, input: Omit<UsageEvent, "id" | "userId" | "createdAt">): UsageEvent {
    const user = this.require(userId);
    const event: UsageEvent = { ...input, id: randomUUID(), userId, createdAt: new Date().toISOString() };
    user.usage.push(event);
    return event;
  }

  listUsage(actorId: string): UsageEvent[] {
    const actor = this.require(actorId);
    if (actor.role === "admin") {
      return [...this.users.values()].flatMap((user) => user.usage);
    }
    return actor.usage.filter((item) => item.userId === actorId);
  }

  listAudit(actorId: string): AuditEvent[] {
    const actor = this.require(actorId);
    if (actor.role === "admin") return [...this.users.values()].flatMap((user) => user.audit);
    return actor.audit.filter((item) => item.userId === actorId);
  }

  saveJob(userId: string, job: ScanJob): ScanJob {
    const user = this.require(userId);
    if (job.userId !== userId) throw new Error("Job user does not match.");
    const index = user.jobs.findIndex((item) => item.id === job.id);
    if (index === -1) user.jobs.unshift(job);
    else user.jobs[index] = job;
    return job;
  }

  getJob(userId: string, id: string): ScanJob | null {
    return this.require(userId).jobs.find((job) => job.id === id && job.userId === userId) ?? null;
  }

  listJobs(userId: string): ScanJob[] {
    return this.require(userId).jobs.filter((job) => job.userId === userId);
  }

  appendResult(userId: string, jobId: string, result: ScanRowOutput): void {
    const job = this.getJob(userId, jobId);
    if (!job) return;
    job.results.push(result);
  }

  private evaluateAlerts(user: UserRecord, snapshot: Snapshot): void {
    for (const alert of user.alerts) {
      if (!alert.enabled || alert.userId !== user.userId || alert.asin !== snapshot.asin) continue;
      let message: string | null = null;
      if (alert.alertType === "price_below" && snapshot.price !== null && snapshot.price < alert.threshold) {
        message = `Price ${snapshot.price} is below ${alert.threshold}.`;
      }
      if (
        alert.alertType === "fba_sellers_above" &&
        snapshot.fbaSellerCount !== null &&
        snapshot.fbaSellerCount > alert.threshold
      ) {
        message = `FBA sellers ${snapshot.fbaSellerCount} are above ${alert.threshold}.`;
      }
      if (!message) continue;
      user.alertEvents.unshift({
        id: randomUUID(),
        userId: user.userId,
        alertId: alert.id,
        asin: snapshot.asin,
        message,
        createdAt: snapshot.capturedAt,
      });
    }
  }

  private audit(userId: string, action: string, entity: string | null): void {
    this.require(userId).audit.unshift({
      id: randomUUID(),
      userId,
      action,
      entity,
      createdAt: new Date().toISOString(),
    });
  }

  private require(userId: string): UserRecord {
    const user = this.users.get(userId);
    if (!user) throw new Error("Unknown user.");
    return user;
  }
}

const globalStore = globalThis as { __sourcescout?: MemoryStore };

export function getStore(): MemoryStore {
  if (!globalStore.__sourcescout) globalStore.__sourcescout = new MemoryStore();
  return globalStore.__sourcescout;
}

// Isolated policy engine. Only an approved Tongs adapter may supply the inventory
// and evidence. No timer, network or database access on module import.
const day = 86_400_000;
export type Inventory = {
  lastAuthorized: number;
  oldestObservation: number;
  disconnected?: number;
  providerRevoked?: number;
  requested?: number;
  closed?: number;
};
export function retentionPlan(row: Inventory, now: number) {
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(row.lastAuthorized) ||
      !Number.isSafeInteger(row.oldestObservation) ||
      Object.values(row).some(t => !Number.isSafeInteger(t) || t < 0 || t > now)) {
    throw new Error("Unverified retention clock");
  }
  const earliest = Math.min(row.oldestObservation, row.lastAuthorized);
  const refreshBy = earliest + 30 * day;
  const withdrawBy = Math.min(...[row.disconnected, row.requested, row.closed]
    .map(t => t === undefined ? Infinity : t + 7 * day),
    row.providerRevoked === undefined ? Infinity : row.providerRevoked + 30 * day);
  const due = Math.min(refreshBy, withdrawBy);
  const action = Number.isFinite(withdrawBy) || now >= refreshBy ? "erase" :
    now >= row.lastAuthorized + day || now >= earliest + 25 * day ? "verify" : "wait";
  return { action, due, overdue: now >= due };
}

export type Surface = "credentials" | "accounts" | "channels" | "capabilities" |
  "jobs" | "derivatives" | "logs" | "backups" | "processors";
const surfaces: Surface[] = ["credentials", "accounts", "channels", "capabilities",
  "jobs", "derivatives", "logs", "backups", "processors"];
type Operations = {
  verifyAndRefresh: () => Promise<"current" | "invalid_grant" | "incomplete">;
  block: () => Promise<void>;
  requestErasure: (deadline: number) => Promise<void>;
  readRemaining: () => Promise<Partial<Record<Surface, number>>>;
};

// Run per consent. An external supervisor must alert on exceptions and missed runs.
export async function reviewConsent(row: Inventory, now: number, ops: Operations) {
  const plan = retentionPlan(row, now);
  if (plan.action === "wait") return "waiting";
  if (plan.action === "verify") {
    const result = await ops.verifyAndRefresh().catch(() => "incomplete");
    if (result === "current") return "refreshed";
    await ops.block();
    if (result !== "invalid_grant") return "escalate";
    // Unknown external revocation time. Bound it by the last successful check.
  } else {
    await ops.block();
  }
  await ops.requestErasure(plan.due);
  const remaining = await ops.readRemaining();
  return surfaces.every(key => remaining[key] === 0) ? "verified_empty" : "escalate";
}

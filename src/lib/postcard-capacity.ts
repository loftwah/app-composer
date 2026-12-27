// One owner snapshot, one installation. Never serialize an export, config,
// moderation item, visitor input or raw service response into a support file.
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const count = (v: unknown, limit: number): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= limit;

export function postcardCapacity(
  value: unknown,
  site: unknown,
  revision: string,
) {
  if (
    (site !== "operator" && site !== "creator-hub") ||
    !object(value) ||
    value.version !== 1 ||
    value.revision !== revision ||
    !/^[a-f0-9]{40}$/.test(revision) ||
    typeof value.capture !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
      value.capture,
    ) ||
    typeof value.observedAt !== "string" ||
    !Number.isFinite(Date.parse(value.observedAt)) ||
    new Date(value.observedAt).toISOString() !== value.observedAt ||
    typeof value.enabled !== "boolean" ||
    typeof value.paused !== "boolean" ||
    !object(value.limits) ||
    value.limits.pending !== 16 ||
    value.limits.stored !== 200 ||
    value.limits.daily !== 8 ||
    !count(value.pending, 200) ||
    !count(value.stored, 200) ||
    value.pending > value.stored ||
    !count(value.daily, 8)
  )
    return null;
  const { capture, observedAt, enabled, paused, pending, stored, daily } =
    value;
  const limits = { pending: 16, stored: 200, daily: 8 };
  const reasons: string[] = [];
  if (!enabled)
    reasons.push("Guest postcards are closed. Check guest access in settings.");
  if (paused)
    reasons.push(
      "Submissions are paused. Check the pause setting before inviting visitors.",
    );
  if (stored >= limits.stored)
    reasons.push(
      "The collection is full. Hidden and rejected contributions still count towards storage.",
    );
  if (pending >= limits.pending)
    reasons.push(
      "The review queue is full. Review pending contributions below.",
    );
  if (daily >= limits.daily)
    reasons.push(
      "The daily limit resets at midnight UTC. A failed upload can use a slot.",
    );
  return {
    version: 1,
    app: "guestbook",
    site,
    revision,
    capture,
    observedAt,
    enabled,
    paused,
    pending,
    stored,
    daily,
    limits,
    reasons,
  };
}

export type PostcardCapacity = NonNullable<ReturnType<typeof postcardCapacity>>;

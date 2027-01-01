import {
  ListChecks as ListChecksIcon,
  RefreshCw as RefreshCwIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { z } from "zod";
import {
  beginContribution,
  confirmContribution,
  observeContribution,
  contributionRecovery,
  recoverContribution,
  type ContributionAttempt,
} from "./contribution-state";
import {
  memberCall,
  memberSession,
  sameAccount,
  actorConstraint,
  confirmedActor,
  type Grant,
  type MemberSession,
} from "./api";

const review = z.object({
  contract: z.union([z.literal(1), z.literal(2)]),
  resource: z.object({ id: z.string(), version: z.number().int().positive() }),
  items: z
    .array(
      z.object({
        id: z.string(),
        caption: z.string(),
        author: z.string(),
        status: z.string(),
        revision: z.number().int().positive(),
      }),
    )
    .max(200),
});
type Review = z.infer<typeof review>;
function drawPostcard(
  canvas: HTMLCanvasElement,
  message: string,
  alias: string,
) {
  const context = canvas.getContext("2d");
  if (!context) throw Error("This browser cannot prepare a postcard.");
  context.font = "600 52px sans-serif";
  const lines = message.split(/\r\n?|\n/).flatMap((paragraph) => {
    const wrapped: string[] = [];
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (context.measureText(next).width > 960 && line) {
        wrapped.push(line);
        line = word;
      } else line = next;
    }
    wrapped.push(line);
    return wrapped;
  });
  if (lines.length > 8) return false;

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, 1200, 900);
  context.fillStyle = "#17181b";
  lines.forEach((text, index) =>
    context.fillText(text, 100, 180 + index * 72, 1000),
  );
  context.font = "32px sans-serif";
  context.fillText(alias || "A visitor", 100, 800, 1000);
  context.strokeStyle = "#fc5b05";
  context.lineWidth = 6;
  context.beginPath();
  context.moveTo(100, 90);
  context.lineTo(1100, 90);
  context.stroke();
  return true;
}
export default function GuestbookTools({
  grants,
  workspace,
  account,
  refreshAccess,
  dirtyChanged,
}: {
  grants: Grant[];
  workspace: string;
  account: MemberSession;
  refreshAccess: () => Promise<void>;
  dirtyChanged?: (value: boolean) => void;
}) {
  const resources = [...new Set(grants.map((g) => g.resource))];
  const [selected, setSelected] = useState(resources[0] ?? "");
  const [message, setMessage] = useState("");
  const [fitsPostcard, setFitsPostcard] = useState(true);
  const messageErrorId = useId();
  const defaultAlias = (account.actor.name ?? "").slice(0, 60);
  const [alias, setAlias] = useState(defaultAlias);
  const [consent, setConsent] = useState(false);
  const [loaded, setList] = useState<{ grant: Grant; review: Review }>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [recovery, setRecovery] = useState<"retry" | "resume">();
  const recoveryObservation = useRef<unknown>(undefined);
  const attempt = useRef<ContributionAttempt | undefined>(undefined);
  const canvas = useRef<HTMLCanvasElement>(null),
    pending = useRef(false),
    live = useRef(true),
    generation = useRef(0);
  const permission = (action: string) =>
    grants.find(
      (g) =>
        g.resource === selected && g.action === action && g.status !== "revoked",
    );
  const contribution = permission("contribute");
  const canContribute = !!contribution;
  const moderation = permission("moderate");
  // A contributor can lose and regain review access without changing books.
  const list =
    loaded &&
    loaded.grant.id === moderation?.id &&
    loaded.grant.revision === moderation.revision
      ? loaded.review
      : undefined;
  const membersOnly = grants.some(
    (g) => g.resource === selected && g.contributions === "members",
  );
  const clearFeedback = () => {
    setStatus("");
    setError("");
  };
  // Never move a draft or its receipt lookup to another visitor book.
  const changed = busy || uncertain || !!message.trim();
  const available = resources.includes(selected);
  useEffect(() => {
    if (available || changed) return;
    generation.current++;
    setSelected(resources[0] ?? "");
    setAlias(defaultAlias);
    setList(undefined);
  }, [resources.join("|"), available, changed, defaultAlias]);
  useEffect(() => {
    clearFeedback();
    if (!attempt.current) setConsent(false);
    setRecovery(undefined);
    recoveryObservation.current = undefined;
  }, [selected, contribution?.id, contribution?.revision]);
  useEffect(() => {
    dirtyChanged?.(changed);
    const leave = (event: BeforeUnloadEvent) => {
      if (changed) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
      dirtyChanged?.(false);
    };
  }, [changed, dirtyChanged]);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      generation.current++;
    };
  }, []);
  useEffect(() => {
    if (canvas.current)
      setFitsPostcard(drawPostcard(canvas.current, message, alias));
  }, [message, alias, canContribute]);
  const call = async (
    capability: "contribute" | "moderate" | "contribution-status",
    input: Record<string, unknown>,
  ) => {
    if (
      capability !== "moderate" &&
      attempt.current &&
      attempt.current.resource !== selected
    )
      throw Error("This submission belongs to another visitor book.");
    const before = await memberSession();
    if (!sameAccount(account, before)) {
      setList(undefined);
      throw Error("The account changed. Refresh your apps before continuing.");
    }
    const response = await memberCall("guestbook", {
      expectedActor: actorConstraint(account),
      workspace,
      resource: selected,
      capability,
      input,
    });
    const after = await memberSession();
    if (!confirmedActor(response, account)) {
      setList(undefined);
      throw Error(
        "The app result belongs to another account. Refresh your apps before continuing.",
      );
    }
    if (
      !sameAccount(account, after) ||
      !after.grants.some(
        (g) =>
          g.workspace === workspace &&
          g.resource === selected &&
          g.app === "guestbook" &&
          g.action ===
            (capability === "contribution-status" ? "contribute" : capability),
      )
    ) {
      setList(undefined);
      throw Error(
        "Access changed while this operation was running. Refresh your apps and check the saved result before retrying.",
      );
    }
    return response.result;
  };
  const run = async (action: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    clearFeedback();
    try {
      await action();
    } catch (e) {
      if (live.current) {
        setList(undefined);
        setError(
          e instanceof Error
            ? e.message
            : "The operation could not be confirmed. Refresh access before retrying.",
        );
      }
    } finally {
      pending.current = false;
      if (live.current) setBusy(false);
    }
  };
  const reload = async () => {
    if (!moderation) return;
    const mine = generation.current;
    const result = review.parse(await call("moderate", { operation: "list" }));
    if (result.resource.id !== selected)
      throw Error("The review list belongs to a different visitor book.");
    if (live.current && mine === generation.current)
      setList({ grant: moderation, review: result });
  };
  const finishContribution = () => {
    attempt.current = undefined;
    setUncertain(false);
    setRecovery(undefined);
    recoveryObservation.current = undefined;
    setMessage("");
    setConsent(false);
    setStatus(
      "Postcard submitted for review. It remains private until an authorised moderator approves it.",
    );
  };
  if (!resources.length && !changed) return null;
  return (
    <section>
      <h3>Here / there</h3>
      <label className="member-scope">
        Selected visitor book
        <select
          disabled={changed}
          value={selected}
          onChange={(e) => {
            generation.current++;
            setSelected(e.target.value);
            setAlias(defaultAlias);
            setConsent(false);
            setList(undefined);
          }}
        >
          {!available && (
            <option value={selected}>Previous visitor book unavailable</option>
          )}
          {resources.map((resource, index) => (
            <option key={resource} value={resource}>
              Shared visitor book {index + 1}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p className="member-error" role="alert">
          {error}
        </p>
      )}
      <p role="status" aria-live="polite">
        {status}
      </p>
      {!canContribute && (uncertain || !!message.trim()) && (
        <div>
          <p role="status">
            You can no longer post to this visitor book. Copy your message or
            refresh app permissions if the owner restores access.
          </p>
          <label>
            Your message
            <textarea readOnly value={message} />
          </label>
          {uncertain ? (
            <p>
              Ask the owner to check whether the message arrived before sending
              it again.
              {attempt.current && (
                <code> {attempt.current.input.operationId}</code>
              )}
            </p>
          ) : (
            <button
              disabled={busy}
              onClick={() => {
                setMessage("");
                setAlias(defaultAlias);
                setConsent(false);
              }}
            >
              Discard draft
            </button>
          )}
        </div>
      )}
      {canContribute && (
        <details open>
          <summary>
            {membersOnly
              ? "Contribute a fictional member postcard"
              : "Contribute a postcard"}
          </summary>
          <p>
            {membersOnly
              ? "Use fictional messages and aliases only in this synthetic team service. Public postcard admission stays closed. "
              : ""}
            Your message is drawn on this device, then sent to this visitor book’s
            pending queue for an authorised moderator to review.
          </p>
          <form
            className="member-form"
            onInput={clearFeedback}
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                if (!canvas.current || !consent || uncertain) return;
                if (!drawPostcard(canvas.current, message, alias)) {
                  setFitsPostcard(false);
                  return;
                }
                const png = canvas.current.toDataURL("image/png").split(",")[1];
                const input = {
                  caption: message,
                  author: alias,
                  consent,
                  png,
                };
                if (membersOnly) {
                  attempt.current ??= beginContribution(selected, input);
                  setUncertain(true);
                  const result = await call(
                    "contribute",
                    attempt.current.input,
                  );
                  confirmContribution(attempt.current, result);
                  finishContribution();
                  return;
                }
                setUncertain(true);
                const result = await call("contribute", input);
                const receipt = z
                  .object({
                    id: z.string(),
                    resource: z.string(),
                    status: z.literal("pending"),
                  })
                  .parse(result);
                if (receipt.resource !== selected)
                  throw Error(
                    "The receipt does not confirm this visitor book. Check before retrying.",
                  );
                finishContribution();
              });
            }}
          >
            <label>
              Your message
              <textarea
                required
                maxLength={160}
                aria-invalid={!fitsPostcard}
                aria-describedby={fitsPostcard ? undefined : messageErrorId}
                disabled={busy || uncertain}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            {!fitsPostcard && (
              <p className="member-error" id={messageErrorId} role="alert">
                Remove a line break or shorten your message to fit the postcard.
              </p>
            )}
            <label>
              Public alias
              <input
                required
                maxLength={60}
                disabled={busy || uncertain}
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
              />
            </label>
            <figure className="member-preview" hidden={!fitsPostcard}>
              <canvas
                ref={canvas}
                width="1200"
                height="900"
                style={{ width: "100%", height: "auto" }}
                aria-label="Postcard preview"
              />
              <figcaption>
                The message and alias above will be public if approved.
              </figcaption>
            </figure>
            <label className="member-check">
              <input
                type="checkbox"
                required
                disabled={busy || uncertain}
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              I agree to publish this message and alias if approved.
            </label>
            <button
              type="submit"
              disabled={busy || !consent || uncertain || !fitsPostcard}
            >
              Submit for review
            </button>
            {uncertain && (
              <div>
                <p>
                  We could not confirm the submission. Your message and its original
                  operation identity are still here.
                </p>
                {attempt.current ? (
                  <>
                    <p>
                      Operation <code>{attempt.current.input.operationId}</code>
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          const pending = attempt.current;
                          if (!pending) return;
                          setRecovery(undefined);
                          recoveryObservation.current = undefined;
                          const observed = observeContribution(
                            pending,
                            await call("contribution-status", {
                              operationId: pending.input.operationId,
                            }),
                          );
                          if (
                            observed.outcome === "completed" &&
                            observed.receipt
                          ) {
                            finishContribution();
                            return;
                          }
                          const next = await contributionRecovery(
                            pending,
                            observed,
                          );
                          recoveryObservation.current = observed;
                          setRecovery(next);
                          setStatus(
                            observed.outcome === "not-recorded"
                              ? "No receipt is recorded. You may explicitly retry the same unchanged submission and operation."
                              : next === "resume"
                                ? "The original submission is pending with matching configuration and postcard data. You may explicitly resume that same unchanged operation."
                                : "The original submission remains pending but cannot currently be resumed. Keep its operation identity and check its receipt after the service is reviewed; no new submission was sent.",
                          );
                        })
                      }
                    >
                      <ListChecksIcon size={16} aria-hidden="true" /> Check original receipt
                    </button>
                    {recovery && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            const pending = attempt.current;
                            if (!pending) return;
                            const observed = recoveryObservation.current;
                            setRecovery(undefined);
                            recoveryObservation.current = undefined;
                            await recoverContribution(
                              pending,
                              observed,
                              (input) => call("contribute", input),
                            );
                            finishContribution();
                          })
                        }
                      >
                        {recovery === "resume"
                          ? "Resume the same submission"
                          : "Retry the same submission"}
                      </button>
                    )}
                  </>
                ) : (
                  <p>
                    Ask the visitor-book owner to check its queue before
                    submitting again. This older contribution path has no member
                    receipt lookup.
                  </p>
                )}
              </div>
            )}
          </form>
        </details>
      )}
      {moderation && (
        <details open>
          <summary>Review this visitor book</summary>
          <p>
            This permission allows review of this book’s contributions. It does
            not grant profile ownership, exports or moderation of another book.
          </p>
          <button disabled={busy} onClick={() => void run(reload)}>
            Load contributions
          </button>
          {list && (
            <ul className="member-rows">
              {list.items.length === 0 ? (
                <li>No contributions need review in this visitor book.</li>
              ) : (
                list.items.map((item) => (
                  <li key={item.id}>
                    <div>
                      <h3>{item.caption}</h3>
                      <p>
                        {item.author} · {item.status}
                      </p>
                      <div className="member-actions">
                        {["approved", "hidden", "rejected"]
                          .filter((status) => status !== item.status)
                          .map((status) => (
                            <button
                              key={status}
                              disabled={busy}
                              onClick={() =>
                                void run(async () => {
                                  await call("moderate", {
                                    operation: "moderate",
                                    operationId: crypto.randomUUID(),
                                    expectedVersion: list.resource.version,
                                    item: item.id,
                                    itemRevision: item.revision,
                                    status,
                                  });
                                  await reload();
                                  setStatus(
                                    status === "approved"
                                      ? "Contribution approved in this visitor book."
                                      : status === "hidden"
                                        ? "Contribution hidden. Dependent public media follows its source visibility."
                                        : "Contribution rejected.",
                                  );
                                })
                              }
                            >
                              {status === "approved"
                                ? "Approve"
                                : status === "hidden"
                                  ? "Hide"
                                  : "Reject"}
                            </button>
                          ))}
                      </div>
                    </div>
                  </li>
                ))
              )}
            </ul>
          )}
        </details>
      )}
      <button disabled={busy} onClick={() => void run(refreshAccess)}>
        <RefreshCwIcon size={16} aria-hidden="true" /> Refresh app permissions
      </button>
    </section>
  );
}

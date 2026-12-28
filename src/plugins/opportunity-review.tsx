import { useEffect, useRef, useState } from "react";
import { SourceChecks } from "./opportunity-checks";
import { useNavigationGuard } from "./stacks/use-navigation-guard";
import {
  availableField,
  correctionProblem,
  reviewFields,
  reviewStatuses,
  correctionInput,
  type Correction,
  type ReviewQueue,
  type ReviewListing,
  type OpportunityReviewInput,
} from "../lib/opportunity-review-contract";

export function CorrectionDiff({
  field,
  before,
  proposed,
}: {
  field: Correction["field"];
  before: string;
  proposed: string;
}) {
  return (
    <section className="decision-author" aria-label="Proposed change">
      <h3>{reviewFields[field]}</h3>
      <p>
        <strong>On record</strong>
        <br />
        {before || "No date recorded"}
      </p>
      <p>
        <strong>Proposed</strong>
        <br />
        {proposed}
      </p>
      <p>
        Review only. Publication and the public source check date stay separate.
      </p>
    </section>
  );
}

export function OpportunityReview({
  prior,
  request,
  done,
}: {
  prior?: string;
  request: (
    input: OpportunityReviewInput,
    signal?: AbortSignal,
  ) => Promise<ReviewQueue | string>;
  done: (id: string) => void;
}) {
  const [data, setData] = useState<ReviewQueue>();
  const [listing, setListing] = useState("");
  const [field, setField] = useState<Correction["field"]>("summary");
  const [proposed, setProposed] = useState("");
  const [evidence, setEvidence] = useState("");
  const [observedOn, setDate] = useState("");
  const [confidence, setConfidence] =
    useState<Correction["confidence"]>("uncertain");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<Correction>();
  const restored = useRef(false);
  const refreshing = useRef<ReviewListing | undefined>(undefined);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const saving = useRef(false);
  useNavigationGuard({
    changed: dirty,
    pending: busy,
    onPending: () => setMessage("Wait for the save to finish."),
  });
  useEffect(() => {
    const controller = new AbortController();
    request({ action: "list", prior }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted || typeof result === "string") return;
        const previous = refreshing.current;
        refreshing.current = undefined;
        if (previous) {
          const current = result.items.find((row) => row.id === previous.id);
          if (current?.revision !== previous.revision) {
            setDate("");
            setConfidence("uncertain");
            setMessage(
              current
                ? "The listing changed. Check the organiser’s source again and enter a fresh check date before you confirm the change."
                : "The listing is unavailable. Refresh to check again.",
            );
          }
        }
        setData(result);
        if (result.prior && !restored.current) {
          restored.current = true;
          const old = result.prior;
          setListing(old.listing);
          setField(old.field);
          setProposed(old.proposed);
          setEvidence(old.evidence);
          setConfidence("uncertain");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage(
            "Couldn’t load the current listings. Retry to keep editing.",
          );
      });
    return () => controller.abort();
  }, [request, retry, prior]);
  const item = data?.items.find((i) => i.id === listing);
  function refresh() {
    // Keep the original comparison across failed loads and their retries.
    if (item) refreshing.current = item;
    setMessage("");
    setPreview(undefined);
    setData(undefined);
    setRetry((value) => value + 1);
  }
  async function save() {
    if (!preview || saving.current) return;
    saving.current = true;
    setBusy(true);
    setMessage("");
    try {
      const id = await request({ action: "queue", correction: preview });
      if (typeof id !== "string") throw Error();
      setDirty(false);
      done(id);
    } catch {
      setMessage(
        "Couldn’t confirm the save. Retry the same correction or refresh the listing to check for changes.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="decision-author">
      <h2>Review an opportunity</h2>
      <p>
        Compare one field with the organiser’s latest terms. Save a private
        question for review.
      </p>
      {data && !preview && <SourceChecks choose={prior ? undefined : (id)=>{
        if (id===listing) return;
        if ((proposed || evidence || observedOn) && !confirm("Clear this proposal and switch listings?")) return;
        setListing(id);
        setField("summary");
        setProposed("");
        setEvidence("");
        setDate("");
        setConfidence("uncertain");
        setMessage("");
        setDirty(false);
      }} />}
      {!data && !message && <p role="status">Checking the directory…</p>}
      {data && (
        <form
          onChange={() => setDirty(true)}
          onSubmit={(event) => {
            event.preventDefault();
            if (!item || busy || preview) return;
            const result = correctionInput.safeParse({
              listing,
              field,
              proposed,
              evidence,
              observedOn,
              confidence,
              revision: item.revision,
              prior,
            });
            if (!result.success) {
              setMessage(
                "Enter a different value and a short, single-line summary of the evidence.",
              );
              return;
            }
            const problem = correctionProblem(item, result.data, data.today);
            if (problem) {
              setMessage(problem);
              return;
            }
            setMessage("");
            setPreview(result.data);
          }}
        >
          {!preview ? (
            <fieldset>
              <legend>Source and change</legend>
              <label>
                Listing
                <select
                  value={listing}
                  required
                  disabled={!!prior}
                  onChange={(e) => {
                    if (
                      (proposed || evidence || observedOn) &&
                      !confirm("Clear this proposal and switch listings?")
                    )
                      return;
                    setListing(e.target.value);
                    setField("summary");
                    setProposed("");
                    setEvidence("");
                    setDate("");
                    setConfidence("uncertain");
                    setMessage("");
                  }}
                >
                  <option value="">Choose a listing</option>
                  {data.items.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.title} · {row.status}
                      {row.needsRecheck ? " · Needs recheck" : ""}
                    </option>
                  ))}
                </select>
              </label>
              {item && (
                <>
                  <p>
                    <a href={item.source} target="_blank" rel="noreferrer">
                      Check the organiser’s source
                    </a>{" "}
                    · Last checked {item.verifiedOn}
                  </p>
                  {data.prior && item.revision !== data.prior.revision && (
                    <p role="alert">
                      The published record changed. Compare the new value before
                      resubmitting.
                    </p>
                  )}
                  <label>
                    Field
                    <select
                      value={field}
                      onChange={(event) => {
                        if (
                          proposed &&
                          !confirm(
                            "Clear the proposed value and change fields?",
                          )
                        )
                          return;
                        setField(event.target.value as Correction["field"]);
                        setProposed("");
                        setConfidence("uncertain");
                        setMessage("");
                      }}
                    >
                      {!availableField(item, field) && (
                        <option value={field} disabled>
                          {reviewFields[field]} unavailable. Choose another
                          field.
                        </option>
                      )}
                      {Object.entries(reviewFields)
                        .filter(([key]) => availableField(item, key))
                        .map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                    </select>
                  </label>
                  {!availableField(item, field) && (
                    <p role="alert">
                      The closing time format changed. Select the current
                      deadline field.
                    </p>
                  )}
                  <p>On record · {item.fields[field] || "No date recorded"}</p>
                  <label>
                    Proposed value
                    {field === "status" ? (
                      <select
                        value={proposed}
                        required
                        onChange={(e) => setProposed(e.target.value)}
                      >
                        <option value="">Choose a status</option>
                        {reviewStatuses.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={field === "lastDay" ? "date" : "text"}
                        placeholder={
                          field === "closesAt"
                            ? "2027-01-31T17:00:00+11:00"
                            : ""
                        }
                        maxLength={400}
                        value={proposed}
                        required
                        onChange={(e) => setProposed(e.target.value)}
                      />
                    )}
                  </label>
                  {field === "closesAt" && (
                    <p>
                      Include the organiser’s UTC offset. Leave an unknown
                      closing hour unspecified.
                    </p>
                  )}
                  <label>
                    What does the source say?
                    <input
                      required
                      maxLength={400}
                      value={evidence}
                      onChange={(e) => setEvidence(e.target.value)}
                    />
                  </label>
                  <div className="decision-author-pair">
                    <label>
                      Date you checked
                      <input
                        type="date"
                        required
                        max={data.today}
                        min={item.verifiedOn}
                        value={observedOn}
                        onChange={(e) => setDate(e.target.value)}
                      />
                    </label>
                    <label>
                      Evidence
                      <select
                        value={confidence}
                        onChange={(e) =>
                          setConfidence(
                            e.target.value as Correction["confidence"],
                          )
                        }
                      >
                        <option value="uncertain">Needs checking</option>
                        <option value="disputed">Sources disagree</option>
                        <option value="confirmed">
                          I confirmed the change
                        </option>
                      </select>
                    </label>
                  </div>
                  <button type="submit" disabled={!availableField(item, field)}>
                    Preview correction
                  </button>
                </>
              )}
            </fieldset>
          ) : (
            item && (
              <>
                <h3>{item.title}</h3>
                <CorrectionDiff
                  field={field}
                  before={item.fields[field]}
                  proposed={preview.proposed}
                />
                <p>
                  {preview.evidence} · {preview.observedOn} ·{" "}
                  {preview.confidence}
                </p>
                {confidence !== "confirmed" && (
                  <p>
                    Reviewers can return or reject this correction until someone
                    confirms the evidence.
                  </p>
                )}
                <div className="decision-actions">
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => {
                      setMessage("");
                      setPreview(undefined);
                    }}
                  >
                    Edit correction
                  </button>
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => void save()}
                  >
                    {busy ? "Saving…" : "Send to Decisions"}
                  </button>
                </div>
              </>
            )
          )}
        </form>
      )}
      {message && (
        <>
          <p role="alert">{message}</p>
          <button type="button" disabled={busy} onClick={refresh}>
            Refresh listings
          </button>
        </>
      )}
    </section>
  );
}

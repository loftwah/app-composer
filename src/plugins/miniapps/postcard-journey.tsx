import { useEffect, useRef, useState } from "react";
import {
  postcardJourney,
  readPostcardObservation,
  type PostcardObservation,
} from "../../lib/postcard-journey.ts";
import { reviewPostcardExport } from "../../lib/postcard-observation";
import { call } from "./api";

export function PostcardJourney() {
  const [result, setResult] = useState<PostcardObservation | null>(null);
  const [previous, setPrevious] = useState<PostcardObservation | null>(null);
  const [now, setNow] = useState(Date.now);
  const assessment = result && reviewPostcardExport(result, now);
  useEffect(() => {
    if (!result) return;
    const remaining = Date.parse(result.checkedAt) + 900000 - Date.now();
    if (remaining <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), remaining + 1);
    return () => clearTimeout(timer);
  }, [result]);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );

  async function run() {
    const requestGeneration = ++generation.current;
    setChecking(true);
    setError("");
    if (result) setPrevious(result);
    setResult(null);
    try {
      const response = await call(
        "guestbook",
        "postcard-journey",
        {},
        "creator-hub",
      );
      if (requestGeneration === generation.current) {
        setNow(Date.now());
        setResult(readPostcardObservation(response.observation));
      }
    } catch {
      if (requestGeneration === generation.current)
        setError(
          "Composer could not complete the check. Open the public form or try again.",
        );
    } finally {
      if (requestGeneration === generation.current) setChecking(false);
    }
  }

  return (
    <details className="ca-disclosure">
      <summary>Check the public postcard form</summary>
      <p className="ca-muted">
        Check whether the Creator Hub Guestbook serves the form with its
        required fields. This single request leaves submission, moderation and
        uptime unmeasured.
      </p>
      <button type="button" disabled={checking} onClick={() => void run()}>
        {checking ? "Checking…" : "Run form check"}
      </button>
      <div role="status" aria-live="polite">
        {checking ? <p>Checking the public Guestbook…</p> : null}
        {error ? <p>{error}</p> : null}
        {result && assessment ? (
          <>
            <p>
              <strong>{assessment.result}.</strong> {assessment.next}
            </p>
            <p className="ca-muted">
              Observed at{" "}
              <time dateTime={result.checkedAt}>
                {new Date(result.checkedAt).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "medium",
                })}
              </time>{" "}
              (local time). {assessment.coverage} of 1 checks completed. Check again after 15 minutes.
            </p>
          </>
        ) : null}
      </div>
      {previous && <p className="ca-muted">Previous check in this tab · {previous.label} · {new Date(previous.checkedAt).toLocaleString()}
        {previous.contentSha256 && result?.contentSha256 && (previous.contentSha256 === result.contentSha256 ? " · Same page bytes" : " · Page bytes changed")}
      </p>}
      {assessment && <details>
        <summary>Service owner and agent handoff</summary>
        <textarea aria-label="Read-only form check" rows={8} readOnly value={assessment.brief} onFocus={event => event.currentTarget.select()} />
      </details>}
      <div className="ca-links">
        <a href={postcardJourney.url} target="_blank" rel="noopener noreferrer">
          Open public form ↗
        </a>
        {result && assessment ? (
          <a
            download="creator-hub-postcard-form-check.json"
            href={
              "data:application/json," +
              encodeURIComponent(JSON.stringify(result, null, 2))
            }
          >
            Download check result
          </a>
        ) : null}
      </div>
    </details>
  );
}

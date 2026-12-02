import { useEffect, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import type { ComposerPriorityStatus } from "./composer-priorities.ts";

async function readComposerPriorities<T>(summary: boolean, includeDelivery: boolean, signal: AbortSignal) {
  const response = await apiFetch("/_emdash/api/plugins/composer-decisions/priorities", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ summary, ...(includeDelivery && { includeDelivery }) }),
    cache: "no-store",
    signal,
  });
  return parseApiResponse<T>(response, "Composer priorities could not be loaded.");
}

export function useComposerPriorities<T>(summary: boolean, includeDelivery = false) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    void readComposerPriorities<T>(summary, includeDelivery, request.signal)
      .then((result) => {
        if (!request.signal.aborted) setData(result);
      })
      .catch((reason: unknown) => {
        if (!request.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Try again.");
      });
    return () => request.abort();
  }, [summary, includeDelivery, attempt]);
  return {
    data,
    error,
    retry: () => {
      setError("");
      setAttempt((value) => value + 1);
    },
  };
}

export function ownerFocusStatus(owner: ComposerPriorityStatus) {
  switch (owner.status) {
    case "pinned":
      return `Pinned by you: ${owner.title}`;
    case "needs-evidence":
      return "You requested further evidence.";
    case "deferred":
      return "You deferred the focus decision.";
    case "delegated":
      return "You delegated the focus decision.";
    case "rejected":
      return "Your feedback put the focus decision on hold.";
    case "recommendation":
      return owner.directionRevision
        ? "Your focus decision leaves the focus open to recommendations."
        : "You have no pinned focus.";
  }
}

import { useRef, useState } from "react";
import { collectionInventory } from "../lib/linkarooie-export";

export function LinkarooieExportCheck() {
  const [summary, setSummary] =
    useState<ReturnType<typeof collectionInventory>>(null);
  const [message, setMessage] = useState("");
  const generation = useRef(0);
  const choose = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  function reset() {
    generation.current++;
    setSummary(null);
    setMessage("");
  }

  async function check(file: File) {
    reset();
    const mine = generation.current;
    if (!file.name.toLowerCase().endsWith(".json") || file.size > 1024 * 1024) {
      setMessage("Choose a JSON collection export up to 1 MiB.");
      return;
    }
    setMessage("Checking the file…");
    try {
      const text = await file.text();
      if (mine !== generation.current) return;
      const value = JSON.parse(text);
      if (value?.format === "linkarooie.profile-settings") {
        setMessage(
          "This file is for Move basic profile settings. Choose a collection export to count cards.",
        );
        return;
      }
      const result = collectionInventory(value);
      if (!result) {
        setMessage(
          "This file doesn’t match a version 1 Linkarooie collection. Export a fresh copy and try again.",
        );
        return;
      }
      setSummary(result);
      setMessage(
        result.member
          ? "Member profile · version 1"
          : "Standalone collection · version 1",
      );
    } catch {
      if (mine === generation.current)
        setMessage("Couldn’t read this file. Choose the original JSON export.");
    }
  }

  return (
    <details
      className="ca-disclosure ca-profile-portability"
      onToggle={(event) => {
        if (!event.currentTarget.open) reset();
      }}
    >
      <summary>Check a collection export</summary>
      <p>
        Count cards, tags and milestones before moving a profile. The file stays
        in this browser. Nothing is imported or published.
      </p>
      <p>Use a Linkarooie collection file (.json, up to 1 MiB).</p>
      <button
        type="button"
        ref={choose}
        onClick={() => picker.current?.click()}
      >
        {summary ? "Check another file" : "Choose collection file"}
      </button>
      <input
        hidden
        ref={picker}
        type="file"
        accept=".json,application/json"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void check(file);
        }}
      />
      <p role="status">{message}</p>
      {summary && (
        <>
          <h3>In this file</h3>
          <dl>
            <div>
              <dt>Cards</dt>
              <dd>
                {summary.cards} total · {summary.statuses.published} published ·{" "}
                {summary.statuses.draft} in draft · {summary.statuses.hidden}{" "}
                hidden
              </dd>
            </div>
            <div>
              <dt>Tags</dt>
              <dd>{summary.tags ?? "Count unavailable"}</dd>
            </div>
            <div>
              <dt>Milestones</dt>
              <dd>{summary.milestones ?? "Count unavailable"}</dd>
            </div>
            {summary.references > 0 && (
              <div>
                <dt>Cards linked to a source</dt>
                <dd>
                  {summary.references} total · {summary.unavailable} marked
                  unavailable
                </dd>
              </div>
            )}
          </dl>
          {summary.references > 0 && (
            <p>
              Source photos stay with their original app. Check permission there
              before featuring them again.
            </p>
          )}
          <p>
            {summary.compatible
              ? "The basic settings match the supported fields. To move them, download a separate profile settings file from the original profile."
              : "Check the name, bio, links, theme and layout in the original profile before downloading settings."}
          </p>
          <p>
            Keep this export for reference. The settings file leaves out cards,
            images, tags and milestones.
          </p>
          <button
            type="button"
            onClick={() => {
              reset();
              choose.current?.focus();
            }}
          >
            Clear results
          </button>
        </>
      )}
    </details>
  );
}

import { useState } from "react";
import { Download } from "lucide-react";
import { captionFileLimit, loadCaptionText, saveCaptionText } from "../lib/share-caption-file";
import type { CatalogueResolvedAsset } from "../lib/share-calendar";

export function PrivateCaptionFile({ workspace, asset, caption, onRestore }: {
  workspace: string;
  asset: CatalogueResolvedAsset;
  caption: string;
  onRestore: (text: string) => void;
}) {
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState(false);
  const [candidate, setCandidate] = useState("");

  function download() {
    try {
      const text = saveCaptionText(workspace, asset, caption);
      const link = document.createElement("a");
      link.download = "private-caption.json";
      link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
      link.click();
      setMessage("Caption file prepared. No calendar item was created.");
    } catch {
      setMessage("Could not prepare the file. Your caption is still here.");
    }
  }

  async function read(file: File) {
    setReading(true);
    setCandidate("");
    setMessage("");
    try {
      if (file.size > captionFileLimit) throw new Error();
      setCandidate(loadCaptionText(workspace, asset, await file.text()));
    } catch {
      setMessage("Choose a caption file for this workspace and artwork revision.");
    } finally {
      setReading(false);
    }
  }

  return <details style={{ minWidth: 0 }}>
    <summary>Keep a caption on this device</summary>
    <div className="sc-form">
      <p className="sc-hint">The file contains plain text and the workspace and artwork IDs. Keep it private.
        It includes no image, rights confirmation or schedule.</p>
      <div className="sc-actions">
        <button type="button" disabled={!caption.trim()} onClick={download}>
          <Download size={16} aria-hidden="true" /> Download caption
        </button>
      </div>
      <label className="sc-field">
        Open a caption file
        <input style={{ minWidth: 0 }} type="file" accept=".json,application/json" disabled={reading}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void read(file);
          }} />
      </label>
      {candidate && <>
        <p className="sc-caption-preview">{candidate}</p>
        <button type="button" onClick={() => {
          onRestore(candidate);
          setCandidate("");
          setMessage("Caption restored. Review the text and artwork rights before saving.");
        }}>{caption ? "Replace current caption" : "Use this caption"}</button>
      </>}
      <p role="status">{reading ? "Reading caption…" : message}</p>
    </div>
  </details>;
}

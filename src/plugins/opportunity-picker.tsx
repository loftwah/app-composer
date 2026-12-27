import { useEffect, useState } from "react";
import { Button } from "@cloudflare/kumo";
import { opportunityBrief, opportunitySources } from "../lib/opportunity-brief";
import type { WritingBrief } from "../lib/writing-desk";

async function loadSources(signal: AbortSignal) {
  const response = await fetch("/opportunities/data.json?limit=50", { signal, credentials: "omit" });
  if (!response.ok) throw new Error();
  return opportunitySources(await response.json());
}

export function OpportunityPicker({ onUse }: { onUse: (brief: WritingBrief) => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Awaited<ReturnType<typeof loadSources>>>();
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setMessage("Checking current listings…");
    setItems(undefined);
    setSelected("");
    void loadSources(controller.signal).then((sources) => {
      if (controller.signal.aborted) return;
      setItems(sources);
      setMessage(sources.length ? "" : "No current guides available.");
    }).catch(() => {
      if (!controller.signal.aborted) setMessage("Couldn’t load the directory. Close and reopen to retry.");
    });
    return () => controller.abort();
  }, [open]);

  const source = items?.find((item) => item.id === selected);
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Start from an opportunity</summary>
    <p role="status">{message}</p>
    {!!items?.length && <>
      <label>Listing<select value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">Choose a current listing</option>
        {items.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
      </select></label>
      <small>Check the organiser’s terms before review. Using a listing leaves this brief unsaved.</small>
      <div className="wd-actions">
        <Button type="button" variant="secondary" disabled={!source}
          onClick={() => source && onUse(opportunityBrief(source))}>Use listing</Button>
        {source && <a href={source.url} target="_blank" rel="noopener noreferrer">View listing</a>}
      </div>
    </>}
  </details>;
}

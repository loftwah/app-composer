import { useEffect, useRef, useState } from "react";
import {
  assumptions as ownershipFields,
  exampleInputs,
  ownershipRange,
  ownershipNote,
  auditSummary,
  checked,
  creditRule,
  forecast,
  ownership,
  parts,
  recipeAdvice,
  recipes,
  terms,
} from "../lib/cloudflare-recipe.mjs";
import "./cloudflare-recipe.css";

function AuditFile() {
  const [summary, setSummary] = useState("");
  const read = useRef(0);
  return (
    <details>
      <summary>Check an account snapshot privately</summary>
      <p>
        Choose your own JSON report from the Cloudflare cost audit. It stays in
        memory on this page. The copied plan excludes account data. Verify the
        account and invoice independently before acting.
      </p>
      <label>
        Audit report
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.currentTarget.files?.[0],
              current = ++read.current;
            e.currentTarget.value = "";
            setSummary("");
            if (!file) return;
            try {
              if (file.size > 2000000) throw Error();
              const result = auditSummary(JSON.parse(await file.text()));
              if (current === read.current) setSummary(result);
            } catch {
              if (current === read.current)
                setSummary(
                  "Could not read this file. Choose a JSON report under 2 MB.",
                );
            }
          }}
        />
      </label>
      <p role="status" style={{ whiteSpace: "pre-line" }}>
        {summary}
      </p>
      {summary && (
        <button
          type="button"
          onClick={() => {
            read.current++;
            setSummary("");
          }}
        >
          Clear snapshot
        </button>
      )}
    </details>
  );
}
type Recipe = keyof typeof recipes;
type Part = keyof typeof parts;
export default function CloudflareRecipe({
  privateView = false,
}: {
  privateView?: boolean;
}) {
  const [key, pick] = useState<Recipe>("static");
  const [base, setBase] = useState("2"),
    [used, setUsed] = useState("8");
  const [notice, status] = useState("");
  const revision = useRef(0);
  const output = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get("recipe");
    if (requested && Object.hasOwn(recipes, requested))
      pick(requested as Recipe);
  }, []);
  const [, summary, ids] = recipes[key] as [string, string, Part[]];
  const [edits, setEdits] = useState<
    Partial<Record<Recipe, Record<string, string>>>
  >({});
  const fields: Record<string, string> = edits[key] ?? {
    ...exampleInputs,
    providers: ids.includes("ai") ? exampleInputs.providers : "0",
    resources: key === "static" ? "0" : exampleInputs.resources,
    migration: key === "static" ? "0" : exampleInputs.migration,
  };
  const others = used === "" ? NaN : Number(used);
  const plan = forecast(key, Number(base), others);
  const projection = ownershipRange(key, Number(base), others, fields);
  const assumptions =
    key === "existing" || key === "static"
      ? ""
      : "Example only. " +
        base +
        "M new requests alongside " +
        used +
        "M existing requests, all averaging 5 ms CPU.";
  const result =
    plan ??
    "Estimate unknown. Check the inputs, service requirements and current prices.";
  const handoff = [
    recipeAdvice(key),
    assumptions,
    result,
    ownershipNote,
    projection.inputs,
    projection.summary,
  ]
    .filter(Boolean)
    .join("\n");
  function changed() {
    revision.current++;
    status("");
  }
  return (
    <section
      className="cf-recipe"
      id="recipe"
      aria-labelledby="cf-plan-title"
      onChange={changed}
    >
      <h2 id="cf-plan-title">What will my app cost?</h2>
      <p>
        Compare the parts you need before you connect anything. Prices in USD,
        checked {checked}.
      </p>
      <label>
        I want to
        <select value={key} onChange={(e) => pick(e.target.value as Recipe)}>
          {Object.entries(recipes).map(([id, [name]]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p aria-live="polite">
        <strong>{summary}</strong>
      </p>
      {ids.map((id) => (
        <article key={id}>
          <h3>
            <a href={parts[id].url}>{parts[id].name}</a>
          </h3>
          <p>{parts[id].reason}</p>
          <p>{parts[id].rate}</p>
        </article>
      ))}
      {assumptions && (
        <>
          <div className="cf-volume">
            <label>
              New requests (millions)
              <input
                type="number"
                min="1"
                max="1000"
                value={base}
                onChange={(e) => setBase(e.target.value)}
              />
            </label>
            <label>
              Other apps (millions)
              <input
                type="number"
                min="0"
                max="1000"
                value={used}
                onChange={(e) => setUsed(e.target.value)}
              />
            </label>
          </div>
          <p>
            Assume 5 ms CPU per request across one account. Use whole millions.
          </p>
        </>
      )}
      <p role="status" className="cf-estimate">
        {result}
      </p>
      <details>
        <summary>Estimate what it costs to own for a year</summary>
        <p>{ownershipNote}</p>
        <p>
          Include on-call time, storage, vendor support and the cost of moving
          your data. Exclude Worker compute from these fields. Your agent copy
          includes these numbers.
        </p>
        <div className="cf-volume">
          {Object.entries(ownershipFields).map(([id, [label]]) => (
            <label key={id}>
              {label}
              <input
                type="number"
                min="0"
                max="1000000"
                step="0.01"
                value={fields[id]}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setEdits((previous) => ({
                    ...previous,
                    [key]: { ...fields, [id]: value },
                  }));
                }}
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            changed();
            setEdits((previous) => ({ ...previous, [key]: undefined }));
          }}
        >
          Restore illustrative costs
        </button>
        <p className="cf-ownership" role="status">
          {projection.summary}
        </p>
      </details>
      <details>
        <summary>Credits, other charges and responsibilities</summary>
        <p>{creditRule}</p>
        {terms.map((t) => (
          <p key={t.name}>
            <a href={t.url}>{t.name}</a> · {t.rate}
          </p>
        ))}
        <p>{ownership}</p>
        <p>
          Compare your current agent and local tools before buying an API plan.
          Time retries and maintenance, include migration and support, then
          compare cost per usable result. Set an approved limit first.
        </p>
        <a href="/cloudflare#reference">
          Measured usage across two independent apps
        </a>
      </details>
      {privateView && <AuditFile />}
      <details>
        <summary>Review and copy the plan</summary>
        <textarea
          ref={output}
          readOnly
          aria-label="Public cost plan"
          value={handoff}
          rows={7}
        />
        <button
          type="button"
          onClick={async () => {
            const version = ++revision.current;
            try {
              await navigator.clipboard.writeText(handoff);
              if (version === revision.current) status("Plan copied.");
            } catch {
              if (version === revision.current) {
                output.current?.select();
                status("Copy the selected text manually.");
              }
            }
          }}
        >
          Copy plan for my agent
        </button>
        <span role="status">{notice}</span>
      </details>
    </section>
  );
}

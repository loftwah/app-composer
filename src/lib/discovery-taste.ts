import type { D1Database } from "@cloudflare/workers-types";
import type { Decision } from "./portfolio-decision-contract.ts";

export interface DecisionTasteSignal {
  source: "decision";
  assetId: string;
  revision: string;
  preference: "positive" | "negative";
  decisionId: string;
  responseRevision: number;
  choice: string;
  updatedAt: string;
}

type TasteRow = {
  brief: string;
  selected: string;
  decisionId: string;
  responseRevision: number;
  updatedAt: string;
};

export async function readDecisionTasteSignals(db: D1Database, owner: string): Promise<DecisionTasteSignal[]> {
  const { results } = await db.prepare(`
    SELECT brief.brief, response.selected, response.decision_id AS decisionId,
      response.revision AS responseRevision, response.saved_at AS updatedAt
    FROM composer_decision_responses AS response
    JOIN composer_decision_briefs AS brief
      ON brief.owner_id=response.owner_id AND brief.decision_id=response.decision_id
    WHERE response.owner_id=? AND json_extract(brief.brief, '$.subject.assetId') IS NOT NULL
      AND response.revision=(
        SELECT MAX(latest.revision) FROM composer_decision_responses latest
        WHERE latest.owner_id=response.owner_id AND latest.decision_id=response.decision_id
      )
    ORDER BY response.saved_at DESC, response.decision_id
    LIMIT 100
  `).bind(owner).all<TasteRow>();
  const signals: DecisionTasteSignal[] = [];
  for (const row of results) {
    try {
      const brief = JSON.parse(row.brief) as Decision;
      const selected = JSON.parse(row.selected) as string[];
      const subject = brief.subject;
      if (!subject || !/^[a-z0-9][a-z0-9-]{0,127}$/.test(subject.assetId) || !/^[a-f0-9]{64}$/.test(subject.revision))
        continue;
      const choice = selected.find((id) => ["feature", "pass", "build", "apply"].includes(id));
      if (!choice) continue;
      signals.push({
        source: "decision",
        assetId: subject.assetId,
        revision: subject.revision,
        preference: choice === "pass" ? "negative" : "positive",
        decisionId: row.decisionId,
        responseRevision: row.responseRevision,
        choice,
        updatedAt: row.updatedAt,
      });
    } catch {}
  }
  return signals;
}

import { useState } from "react";
import type {
  Decision,
  DecisionDetail,
} from "../lib/portfolio-decision-contract.ts";

const names = {
  task: "Task",
  content: "Content",
  character: "Character",
  continuity: "Continuity",
};
export function ShareDesignStudy({
  study,
  decision,
  preview,
}: {
  study: NonNullable<DecisionDetail["designComparison"]>;
  decision: Decision;
  preview: (id: string) => void;
}) {
  const [question, setQuestion] = useState("task");
  if (study.status === "unavailable" || !Array.isArray(study.questions))
    return (
      <p>
        We couldn’t verify these designs against the{" "}
        <a href={study.receipt}>saved comparison</a>. Review the captures
        directly.
      </p>
    );
  return (
    <details className="share-design-study">
      <summary>Clef 2 · Inconclusive across three image orders</summary>
      <p>{study.task}</p>
      <p>
        The same nine desktop captures produced three different task choices.
        Preview a result beside the baseline without changing your answer.
      </p>
      <label className="decision-comparison-picker">
        Question
        <select
          value={question}
          onChange={(event) => setQuestion(event.currentTarget.value)}
        >
          {Object.entries(names).map(([id, title]) => (
            <option value={id} key={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <p>{study.questions.find((q) => q.criterion === question)?.question}</p>
      <ul aria-live="polite">
        {study.runs.map((run) => {
          const answer = run.answers.find((a) => a.criterion === question)!;
          const option = decision.options.find((o) => o.id === answer.id)!;
          return (
            <li key={run.request}>
              <span>
                {run.order} · Image {answer.position}
              </span>
              {option.id === decision.baseline ? (
                <strong>{option.title} · Baseline</strong>
              ) : (
                <button type="button" onClick={() => preview(option.id)}>
                  Preview {option.title}
                </button>
              )}
              <span>
                Option weight {(answer.probability * 100).toFixed(2)}% ·
                Confidence {(answer.confidence * 100).toFixed(2)}%
              </span>
            </li>
          );
        })}
      </ul>
      <p>
        These numbers describe the model’s answers. They don’t measure usability
        or owner preference. The earlier grouped study used different encodings
        and a different model.
      </p>
      <a href={study.receipt} target="_blank" rel="noreferrer">
        Inspect the original questions, image order and results
      </a>
    </details>
  );
}

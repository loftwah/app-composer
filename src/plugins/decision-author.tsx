import { useEffect, useRef, useState, type SubmitEvent } from "react";
import {
  adminDecisions,
  decisionMediaUrl,
  newDecision,
} from "../lib/portfolio-decision-contract";
import { eventTrayDiagrams } from "../lib/event-tray-diagrams";
import { useNavigationGuard } from "./stacks/use-navigation-guard";

type BriefInput = ReturnType<typeof newDecision.parse>;
const blindChoice = "blind-review";
const choices = [
  { id: "option-a", label: "First option" },
  { id: "option-b", label: "Second option" },
] as const;

export function DecisionAuthor({
  save,
  close,
}: {
  save: (input: BriefInput) => Promise<void>;
  close: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const request = useRef<BriefInput>(null);
  const pending = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [locked, setLocked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [recommendationChoice, setRecommendationChoice] = useState("");
  const blindReview = recommendationChoice === blindChoice;
  useEffect(() => heading.current?.focus(), []);
  useNavigationGuard({
    changed: dirty,
    pending: saving,
    onPending: () =>
      setError("Wait for the decision save to finish before leaving."),
  });

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    setError("");
    let input = request.current;
    if (!input) {
      const data = new FormData(event.currentTarget);
      const value = (name: string) => String(data.get(name) ?? "").trim();
      const sources = [1, 2]
        .map((number) => ({
          label: value(`source-${number}-label`),
          url: value(`source-${number}-url`),
        }))
        .filter(({ label, url }) => label || url);
      if (
        sources.some(
          ({ label, url }) =>
            !label || !decisionMediaUrl.safeParse(url).success,
        )
      ) {
        setError(
          "Give each source a label and an HTTPS link without credentials.",
        );
        return;
      }
      const options = choices.map(({ id }) => ({
        id,
        title: value(`${id}-title`),
        pitch: value(`${id}-pitch`),
        outcome: value(`${id}-outcome`),
        pro: value(`${id}-pro`),
        con: value(`${id}-con`),
        diagram: value(`${id}-diagram`) || undefined,
      }));
      if (options[0].title.toLowerCase() === options[1].title.toLowerCase()) {
        setError("Give the two options distinct titles.");
        return;
      }
      const title = value("review-title");
      const explanation = value("review-explanation");
      if (Boolean(title) !== Boolean(explanation)) {
        setError("Give the decision both a short title and a plain-English explanation.");
        return;
      }
      const choice = value("recommendation");
      const parsed = newDecision.safeParse({
        requestId: crypto.randomUUID(),
        project: value("project"),
        question: value("question"),
        context: value("context"),
        reviewCopy: title ? { title, explanation } : undefined,
        maxSelections: data.has("combine") ? 2 : 1,
        ...(data.has("combine") && { allowAll: false }),
        sources,
        options,
        ...(choice === blindChoice
          ? { blindReview: true }
          : { recommendation: {
              choice,
              confidence: Number(value("confidence")) / 100,
              basis: value("basis"),
            } }),
      });
      if (!parsed.success) {
        setError(
          "Complete the question, sources and options. Recommend an option or choose Blind review.",
        );
        return;
      }
      input = parsed.data;
      request.current = input;
      setLocked(true);
    }
    pending.current = true;
    setSaving(true);
    try {
      await save(input);
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "The save could not be confirmed.",
      );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="decision-author-title"
      className="decision-author"
    >
      <h2 id="decision-author-title" tabIndex={-1} ref={heading}>
        New decision
      </h2>
      <p className="decision-question-meta">
        Save a private question for review. Choose Blind review to leave both options unselected.
      </p>
      <p><a href={adminDecisions+"?view=new&opportunity=new"}>Review an opportunity</a></p>
      <form
        aria-busy={saving}
        onSubmit={(event) => void submit(event)}
        onInput={() => setDirty(true)}
      >
        <fieldset disabled={locked} className="decision-author-fields">
          <legend>Decision brief</legend>
          <label>
            Project <input name="project" required maxLength={80} />
          </label>
          <label>
            Short title (optional)
            <input name="review-title" maxLength={100} />
          </label>
          <label>
            In plain English (with a short title)
            <textarea name="review-explanation" rows={2} maxLength={320} />
            <small>Say what the choice is and what changes depending on the answer.</small>
          </label>
          <label>
            Exact question <input name="question" required maxLength={180} />
          </label>
          <label>
            Full context{" "}
            <textarea name="context" rows={3} required maxLength={800} />
          </label>
          <fieldset>
            <legend>Sources</legend>
            {[1, 2].map((number) => (
              <div key={number} className="decision-author-pair">
                <label>
                  {number === 1
                    ? "Source title"
                    : "Second source title (optional)"}
                  <input
                    name={`source-${number}-label`}
                    required={number === 1}
                    maxLength={120}
                  />
                </label>
                <label>
                  {number === 1 ? "Source URL" : "Second source URL (optional)"}
                  <input
                    name={`source-${number}-url`}
                    type="url"
                    required={number === 1}
                    maxLength={2048}
                  />
                </label>
              </div>
            ))}
          </fieldset>
          <div className="decision-author-pair">
            {choices.map(({ id, label }) => (
              <fieldset key={id}>
                <legend>{label}</legend>
                <label>
                  Title <input name={`${id}-title`} required maxLength={100} />
                </label>
                <label>
                  What to do{" "}
                  <textarea
                    name={`${id}-pitch`}
                    rows={2}
                    required
                    maxLength={400}
                  />
                </label>
                <label>
                  Expected outcome{" "}
                  <textarea
                    name={`${id}-outcome`}
                    rows={2}
                    required
                    maxLength={400}
                  />
                </label>
                <label>
                  Benefit <input name={`${id}-pro`} required maxLength={300} />
                </label>
                <label>
                  Trade-off{" "}
                  <input name={`${id}-con`} required maxLength={300} />
                </label>
                <label>
                  Linkarooie example diagram (optional)
                  <select name={`${id}-diagram`}>
                    <option value="">No diagram</option>
                    {Object.entries(eventTrayDiagrams).map(([key, diagram]) => (
                      <option value={key} key={key}>{diagram.title}</option>
                    ))}
                  </select>
                </label>
              </fieldset>
            ))}
          </div>
          <label className="decision-author-combine">
            <input type="checkbox" name="combine" /> Allow both options to be selected
          </label>
          <fieldset>
            <legend>Recommendation</legend>
            <div className="decision-author-pair">
              <label>
                Recommend
                <select name="recommendation" required value={recommendationChoice}
                  onChange={(event) => setRecommendationChoice(event.currentTarget.value)}>
                  <option value="" disabled>
                    Choose an option
                  </option>
                  {choices.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                  <option value={blindChoice}>Blind review</option>
                </select>
              </label>
              <label>
                Confidence (%){" "}
                <input
                  name="confidence"
                  type="number"
                  required={!blindReview}
                  disabled={blindReview}
                  min={0}
                  max={100}
                />
              </label>
            </div>
            <label>
              Reason <textarea name="basis" rows={3} required={!blindReview} disabled={blindReview} maxLength={600} />
            </label>
          </fieldset>
        </fieldset>
        {error && (
          <p role="alert" className="decision-error">
            {error}
            {locked && " Retry to check the same request."}
          </p>
        )}
        <div className="decision-actions">
          <button type="submit" className="decision-primary" disabled={saving}>
            {saving
              ? "Saving…"
              : locked
                ? "Retry save"
                : "Save private decision"}
          </button>
          <button type="button" disabled={saving} onClick={close}>
            Back to Reviews
          </button>
        </div>
      </form>
    </section>
  );
}

(() => {
  const form = document.querySelector("#authorship-scenario");
  const format = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 2 });
  const fields = form?.querySelector("fieldset");
  if (!fields) return;
  const inputs = fields.querySelectorAll("input");
  const outputs = ["wrongly-flagged", "correctly-flagged", "missed-ai", "review-hours"].map((id) => document.getElementById(id));
  const explanation = document.getElementById("scenario-reading");

  form?.addEventListener("submit", (event) => event.preventDefault());
  function updateScenario() {
    if (!explanation) return;
    if (Array.from(inputs).some((input) => !input.validity.valid)) {
      for (const output of outputs) if (output) output.textContent = "—";
      explanation.textContent = "Check the submission count, percentages and review time.";
      return;
    }
    const [total, prevalence, falsePositive, sensitivity, minutes] = Array.from(inputs, (input) => input.valueAsNumber);
    const ai = total * prevalence / 100;
    const wrong = (total - ai) * falsePositive / 100;
    const correct = ai * sensitivity / 100;
    const flags = wrong + correct;
    const values = [wrong, correct, ai - correct, flags * minutes / 60];
    outputs.forEach((output, at) => { if (output) output.textContent = format.format(values[at]); });
    explanation.textContent = flags > 0
      ? `${format.format(100 * correct / flags)}% of flags would identify an AI-authored submission.`
      : "The entered rates imply zero flags.";
  }

  form?.addEventListener("input", updateScenario);
  fields.disabled = false;
  updateScenario();
})();

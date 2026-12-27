(() => {
  const year = document.querySelector('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());

  document.querySelectorAll('.nav-menu nav a').forEach(link => {
    link.addEventListener('click', () => {
      const menu = link.closest('details');
      if (menu) menu.open = false;
    });
  });

  const filter = document.querySelector('[data-library-filter]');
  if (filter) {
    const items = [...document.querySelectorAll('[data-library-item]')];
    const query = filter.querySelector('[data-filter-query]');
    const format = filter.querySelector('[data-filter-format]');
    const problem = filter.querySelector('[data-filter-problem]');
    const status = filter.querySelector('[data-filter-status]');
    const empty = document.querySelector('[data-library-empty]');
    const render = () => {
      const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let visible = 0;
      for (const item of items) {
        const haystack = `${item.textContent} ${item.dataset.search || ''}`.toLowerCase();
        const show = words.every(word => haystack.includes(word)) &&
          (!format.value || item.dataset.format === format.value) &&
          (!problem.value || item.dataset.problem === problem.value);
        item.hidden = !show;
        if (show) visible += 1;
      }
      status.textContent = `${visible} ${visible === 1 ? 'resource' : 'resources'} shown.`;
      if (empty) empty.hidden = visible !== 0;
    };
    filter.addEventListener('submit', event => event.preventDefault());
    [query, format, problem].forEach(control => control.addEventListener('input', render));
    render();
  }

  const lab = document.querySelector('[data-resilience-lab]');
  if (lab) {
    const form = lab.querySelector('form');
    const feedback = lab.querySelector('[data-lab-feedback]');
    const receipt = lab.querySelector('[data-lab-receipt]');
    const checklist = [...lab.querySelectorAll('[data-acceptance]')];
    let last = null;
    form.addEventListener('submit', event => {
      event.preventDefault();
      const choice = new FormData(form).get('decision');
      const correct = choice === 'independent';
      last = {
        scenario: 'github-dispatch-outage',
        choice,
        pass: correct,
        recordedAt: new Date().toISOString(),
        evidence: correct ? {
          removedDependency: 'GitHub Actions dispatch',
          retainedDependencies: ['GitHub-backed source events', 'GitHub check publication', 'Approval authority'],
          requiredProof: ['accepted revision', 'artifact digest', 'independent run receipt', 'deployment verification'],
        } : {
          reason: 'Runner speed or repeated dispatch cannot restore an unavailable control plane.',
        },
      };
      feedback.dataset.pass = String(correct);
      feedback.textContent = correct
        ? 'Correct. The pre-authorised independent control plane can accept the job. You still need the accepted revision, artifact digest, run receipt and a deployment check.'
        : 'Not yet. A faster runner still waits for GitHub Actions dispatch. Choose the path that removes the dispatch dependency without pretending every GitHub dependency disappears.';
      checklist[0].hidden = false;
      checklist[1].hidden = false;
      checklist[2].hidden = !correct;
      receipt.disabled = !correct;
    });
    receipt.addEventListener('click', () => {
      if (!last?.pass) return;
      const blob = new Blob([JSON.stringify({ academy: 'depot-academy', exercise: last }, null, 2) + '\n'], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'ci-resilience-receipt.json';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
})();

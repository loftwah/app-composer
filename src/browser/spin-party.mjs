// Keep only the running intersection. Never write individual turns to draw files,
// the URL or storage. Rebuild the full list for each handoff.
/**
 * @param {((name:'party')=>HTMLDialogElement) & ((name:'filter')=>HTMLInputElement) &
 *   ((name:'people')=>HTMLSelectElement) & ((name:'none'|'every')=>HTMLButtonElement) &
 *   ((name:string)=>HTMLElement)} find
 * @param {()=>string[]|undefined} read @param {()=>boolean} hasDraw
 * @param {(draw:import('../lib/spin-order.mjs').Draw)=>void} start
 */
export function mountParty(find, read, hasDraw, start) {
  const dialog = find('party');
  const ballot = find('ballot');
  const title = find('title');
  const filter = find('filter');
  const use = find('use');
  /** @type {string[]} */
  let entries = [];
  /** @type {string[]} */
  let agreed = [];
  let people = 0, turn = 0;

  /** @param {string} step @param {string} heading */
  function show(step, heading) {
    for (const name of ['setup', 'turn', 'handoff', 'final']) find(name).hidden = name !== step;
    title.textContent = heading;
    dialog.scrollTop = 0;
    title.focus({ preventScroll: true });
  }
  function setup() {
    turn = 0;
    agreed = [];
    find('agreed').replaceChildren();
    show('setup', 'Pass the phone');
  }
  find('pass').onclick = () => {
    const choices = read();
    if (!choices) return;
    entries = choices;
    dialog.showModal();
    setup();
  };
  function leave() {
    if (!turn || !find('final').hidden || confirm('End this round? Everyone will need to take another turn.'))
      dialog.close();
  }
  dialog.oncancel = (event) => {
    event.preventDefault();
    leave();
  };
  dialog.onclose = () => {
    ballot.replaceChildren();
    find('agreed').replaceChildren();
    filter.value = '';
    entries = agreed = [];
  };
  find('exit').onclick = leave;
  find('again').onclick = setup;
  find('revise').onclick = () => {
    dialog.close();
    find('list').focus();
  };

  const kept = () => entries.filter((_, i) => ballot.children[i].getAttribute('aria-pressed') === 'true');
  function count() {
    const matches = ballot.querySelectorAll('button:not([hidden])').length;
    const suffix = filter.value.trim() ? ' · ' + matches + ' shown' : '';
    find('countdown').textContent = kept().length + ' of ' + entries.length + ' kept' + suffix;
    find('none').disabled = find('every').disabled = matches === 0;
    find('none').textContent = suffix ? 'Cross off shown' : 'Cross off all';
    find('every').textContent = suffix ? 'Keep shown' : 'Keep all';
  }
  function narrow() {
    /** @param {string} value */
    const normal = (value) => value.trim().normalize('NFC').toLocaleLowerCase('en-AU');
    const query = normal(filter.value);
    for (const button of ballot.querySelectorAll('button')) button.hidden = !normal(button.textContent).includes(query);
    ballot.scrollTop = 0;
    count();
  }
  filter.oninput = narrow;
  /** @param {boolean} value */
  function selectAll(value) {
    for (const button of ballot.querySelectorAll('button')) {
      if (!button.hidden) button.setAttribute('aria-pressed', String(value));
    }
    filter.value = '';
    narrow();
  }
  find('none').onclick = () => selectAll(false);
  find('every').onclick = () => selectAll(true);
  function vote() {
    filter.hidden = entries.length <= 8;
    ballot.replaceChildren(
      ...entries.map((label) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.setAttribute('aria-label', 'Keep ' + label);
        button.setAttribute('aria-pressed', 'true');
        button.onclick = () => {
          button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
          count();
        };
        return button;
      }),
    );
    count();
    show('turn', 'Turn ' + turn + ' of ' + people);
    ballot.scrollTop = 0;
  }
  find('begin').onclick = () => {
    people = Number(find('people').value);
    turn = 1;
    agreed = entries;
    vote();
  };
  find('ready').onclick = vote;
  find('commit').onclick = () => {
    const choices = new Set(kept());
    agreed = agreed.filter((label) => choices.has(label));
    ballot.replaceChildren();
    find('countdown').textContent = '';
    filter.value = '';
    if (turn < people) {
      turn++;
      show('handoff', 'Pass to person ' + turn);
      return;
    }
    const n = agreed.length;
    find('agreed').replaceChildren(
      ...agreed.map((label) => {
        const item = document.createElement('li');
        item.textContent = label;
        return item;
      }),
    );
    find('reason').textContent =
      n === 0
        ? 'Try another list. Nobody has to settle for a choice they crossed off.'
        : n === 1
          ? 'All ' + people + ' of you kept this one. No spin needed.'
          : 'All ' +
            people +
            ' of you kept these ' +
            n +
            '. Each has a 1 in ' +
            n +
            ' chance on the first draw.';
    use.hidden = n < 2;
    find('caution').textContent = n >= 2 && hasDraw() ? 'This replaces the previous draw in this tab.' : '';
    use.textContent = hasDraw() ? 'Replace previous draw' : 'Draw from this list';
    show('final', n === 0 ? 'No match this time' : n === 1 ? 'It’s unanimous!' : 'The shortlist');
  };
  use.onclick = () => {
    dialog.close();
    start({ entries: agreed, limit: agreed.length, picks: [] });
  };
}

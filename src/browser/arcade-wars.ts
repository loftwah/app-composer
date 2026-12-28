import { bouts, letters, readDeck, remix, tally } from "../lib/arcade-wars";
export function mountWars(root: HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(s: string) =>
    root.querySelector<T>(s)!;
  const scene = get("#scene"),
    cue = get("#cue"),
    pass = get("#pass"),
    back = get("#back"),
    recap = get("#recap"),
    status = get("[role=status]");
  const fallback = get<HTMLInputElement>("input");
  const picks: number[] = [];
  let deck = readDeck(location.search),
    second = false;
  const bout = (i: number) => bouts[letters.indexOf(deck[i])];
  const selects = Array.from({ length: 5 }, (_, i) => {
    const el = document.createElement("select");
    el.setAttribute("aria-label", "Round " + (i + 1));
    bouts.forEach(([question], n) => el.add(new Option(question, letters[n])));
    get("form").append(el);
    return el;
  });
  let revision = 0;
  function clear() {
    revision++;
    fallback.hidden = true;
    fallback.value = "";
    status.textContent = "";
  }
  get("form").onchange = clear;
  function render(focus = true) {
    clear();
    const n = picks.length,
      waiting = n === 10 && !second,
      finished = n === 20;
    const step = n - (second ? 10 : 0);
    const round = Math.floor(step / 2);
    get<HTMLProgressElement>("progress").value = step;
    get("#pads").hidden = waiting || finished;
    pass.hidden = !waiting;
    back.hidden = step === 0 || finished;
    recap.hidden = !finished;
    get("#player").textContent = finished
      ? "Final score"
      : waiting
        ? "Half time"
        : second
          ? "Player 2"
          : "Player 1";
    get("[data-player-display]").hidden = waiting || second || finished;
    get("#meter").textContent = finished
      ? "5 rounds"
      : waiting
        ? "Picks hidden"
        : "Round " + (round + 1) + " / 5";
    if (finished) {
      const { points, rows } = tally(picks);
      scene.textContent =
        points[0] === points[1]
          ? "It’s a draw!"
          : "Player " + (points[0] > points[1] ? 1 : 2) + " wins!";
      cue.textContent =
        "Player 1 · " +
        points[0] +
        " / 5    —    Player 2 · " +
        points[1] +
        " / 5";
      get("ol").replaceChildren(
        ...rows.map(({ a, b, hitA, hitB }, i) => {
          const li = document.createElement("li"),
            label = document.createElement("strong");
          label.textContent = bout(i)[0];
          li.append(
            label,
            "P1 chose " +
              bout(i)[1 + a] +
              " · " +
              (hitA ? "guessed right" : "missed"),
            document.createElement("br"),
            "P2 chose " +
              bout(i)[1 + b] +
              " · " +
              (hitB ? "guessed right" : "missed"),
          );
          return li;
        }),
      );
    } else if (waiting) {
      scene.textContent = "Pass it to player 2.";
      cue.textContent = "Once they start, player 1’s picks are locked.";
    } else {
      const [question, a, b] = bout(round);
      scene.textContent = question;
      cue.textContent =
        step % 2
          ? "Now guess player " + (second ? 1 : 2) + "’s pick."
          : "Which would you choose?";
      root
        .querySelectorAll<HTMLButtonElement>("#pads button")
        .forEach((button, i) => {
          button.disabled = false;
          button.textContent = [a, b][i];
          button.onclick = () => {
            picks.push(i);
            render();
          };
        });
    }
    if (focus) scene.focus();
  }
  pass.onclick = () => {
    second = true;
    render();
  };
  back.onclick = () => {
    picks.pop();
    render();
  };
  function start(next: string, focus = true) {
    deck = next;
    selects.forEach((el, i) => (el.value = deck[i]));
    picks.length = 0;
    second = false;
    get<HTMLDetailsElement>("details").open = false;
    if (focus) history.replaceState(history.state, "", path(deck));
    render(focus);
  }
  const path = (ids: string) => location.pathname + "?v1=" + ids;
  const selected = () => {
    clear();
    const ids = selects.map((s) => s.value).join("");
    if (new Set(ids).size === 5) return ids;
    status.textContent = "Choose five different rounds.";
    selects[
      Array.from(ids).findIndex((id, i) => ids.indexOf(id) !== i)
    ].focus();
  };
  get("#start").onclick = () => {
    const ids = selected();
    if (ids) start(ids);
  };
  get("#shuffle").onclick = () => start(remix(deck));
  get("#again").onclick = () => start(deck);
  get("#invite").onclick = async () => {
    const ids = selected();
    if (!ids) return;
    const ticket = revision,
      url = location.origin + path(ids);
    try {
      await navigator.clipboard.writeText(url);
      if (ticket === revision) status.textContent = "Challenge link copied.";
    } catch {
      if (ticket === revision) {
        fallback.hidden = false;
        fallback.value = url;
        fallback.focus();
        fallback.select();
        status.textContent = "Copy the selected link.";
      }
    }
  };
  get("#picture").onclick = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const c = canvas.getContext("2d")!;
    const { points, rows } = tally(picks);
    c.fillStyle = "#170e27";
    c.fillRect(0, 0, 1080, 1350);
    const paint = (
      t: string,
      x: number,
      y: number,
      size: number,
      color: string,
      max = 940,
    ) => {
      c.fillStyle = color;
      c.font = "900 " + size + "px sans-serif";
      c.fillText(t, x, y, max);
    };
    const orange = "#ff964d",
      mint = "#83f5dc";
    paint("ARCADE WARS", 65, 133, 116, orange);
    paint("P1   " + points[0] + " / 5", 65, 265, 82, "white");
    paint("P2   " + points[1] + " / 5", 565, 265, 82, "white");
    paint("★  Correct prediction", 65, 336, 34, mint);
    rows.forEach(({ a, b, hitA, hitB }, i) => {
      const y = 400 + i * 162;
      c.fillStyle = "#382852";
      c.fillRect(65, y, 950, 4);
      paint(bout(i)[0], 65, y + 55, 36, mint);
      paint((hitA ? "★ " : "") + bout(i)[a + 1], 65, y + 117, 43, "white", 440);
      paint(
        (hitB ? "★ " : "") + bout(i)[b + 1],
        565,
        y + 117,
        43,
        "white",
        440,
      );
    });
    paint(
      "MAESTRO   /   PLAY   ·   Arcade Wars   /   v1   /   " + deck,
      65,
      1292,
      33,
      orange,
    );
    const link = document.createElement("a");
    link.download = "arcade-wars-" + deck + ".png";
    link.href = canvas.toDataURL();
    link.click();
  };
  start(deck, false);
}

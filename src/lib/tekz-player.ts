export {};

// Only one performance should be audible, including when a chapter starts.
const root = document.querySelector<HTMLElement>(".tekz")!;
const media = root.querySelectorAll<HTMLMediaElement>("video,audio");
media.forEach(item => item.addEventListener("play", () => {
  if (!item.paused) media.forEach(other => { if (item !== other) other.pause(); });
}));

const deck = root.querySelector<HTMLAudioElement>("#preview")!;
const now = root.querySelector<HTMLElement>("[data-now]")!;
const triggers = root.querySelectorAll<HTMLButtonElement>("button[data-sample]");
const rows = root.querySelectorAll<HTMLButtonElement>(".songs [data-src]");
let selection = -1;
function updateDeck() {
  triggers.forEach(button => {
    const playing = !deck.paused && Number(button.dataset.sample) === selection;
    button.setAttribute("aria-pressed", String(playing));
    if (button.dataset.src) {
      button.textContent = playing ? "Ⅱ" : "▶";
      button.setAttribute("aria-label", (playing ? "Pause " : "Preview ") + button.dataset.title);
    }
  });
}
root.querySelector<HTMLElement>(".monitor")!.hidden = false;
deck.onplay = deck.onpause = updateDeck;
triggers.forEach(button => {
  button.hidden = false;
  button.onclick = () => {
    const index = Number(button.dataset.sample);
    if (index === selection && !deck.paused) return deck.pause();
    if (selection !== index) {
      selection = index;
      deck.src = rows[index].dataset.src!;
    }
    now.textContent = rows[index].dataset.title + " · 12 seconds";
    deck.play().catch(error => {
      if (error.name !== "AbortError" && index === selection) {
        now.textContent = "Preview unavailable. Open the full song on YouTube.";
        updateDeck();
      }
    });
  };
});

const dialog = root.querySelector<HTMLDialogElement>(".test")!;
const trial = dialog.querySelector<HTMLAudioElement>("#trial")!;
const rail = dialog.querySelector<HTMLElement>(".rail")!;
const pad = dialog.querySelector<HTMLButtonElement>("[data-hit]")!;
const hits = dialog.querySelector<HTMLElement>("[data-hits]")!;
const response = dialog.querySelector<HTMLElement>("[data-response]")!;
const outcome = dialog.querySelector<HTMLElement>("[data-outcome]")!;
// Easy chart, track five, cut two. Omit the downbeat so the first target has a lead-in.
const notes = [4,8,12,14,16,20,24,28,30,32].map(slot => {
  const note = document.createElement("span");
  rail.append(note);
  return { at: slot * 30 / 94, note, hit: false };
});
let frame = 0;
let count = 0;
let active = false;
function draw() {
  const time = trial.currentTime;
  for (const n of notes) {
    const offset = n.at - time;
    n.note.hidden = n.hit || offset < -.21 || offset > 1.48;
    if (!n.note.hidden) n.note.style.left = (17 + offset * 54) + "%";
  }
  if (active && !trial.paused) frame = requestAnimationFrame(draw);
}
function stop() {
  active = false;
  cancelAnimationFrame(frame);
  trial.pause();
}
function start() {
  stop();
  notes.forEach(n => { n.hit = false; n.note.hidden = true; });
  count = 0;
  hits.textContent = "0 / 10";
  response.textContent = "Loading…";
  outcome.textContent = "Practice only. Gold records and scores count in Spawn.";
  trial.currentTime = 0;
  active = true;
  pad.focus({preventScroll:true});
  trial.play().catch(error => {
    if (error.name !== "AbortError") {
      stop();
      response.textContent = "Audio unavailable";
      outcome.textContent = "Try again or open the full game.";
    }
  });
}
trial.onplaying = () => {
  if (!active) return;
  response.textContent = "Ready";
  cancelAnimationFrame(frame);
  draw();
};
trial.onended = () => {
  stop();
  response.textContent = count === 10 ? "Full combo" : "Soundcheck over";
  outcome.textContent = count + " out of 10. Press Z in Spawn for the full 20 notes.";
};
function hit() {
  if (!active || trial.paused) return;
  const time = trial.currentTime;
  const target = notes.find(n => !n.hit && Math.abs(time - n.at) <= .21);
  if (target) {
    target.hit = true;
    hits.textContent = ++count + " / 10";
    response.textContent = Math.abs(time-target.at) < .078 ? "Perfect" : "Hit";
  } else response.textContent = "Off beat";
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    pad.animate([{backgroundColor:target?"#82eed0":"#ff9582"},{backgroundColor:"#ffbd56"}],160);
}
pad.onpointerdown = e => { if (e.button === 0) hit(); };
pad.onclick = e => { if (e.detail === 0) hit(); };
pad.onkeydown = e => {
  if (e.code !== "Space" && e.code !== "Enter") return;
  e.preventDefault();
  if (!e.repeat) hit();
};
dialog.querySelector<HTMLButtonElement>("[data-replay]")!.onclick = start;
dialog.querySelector<HTMLButtonElement>("[data-close]")!.onclick = () => dialog.close();
dialog.onclose = stop;
document.addEventListener("visibilitychange", () => {
  if (document.hidden && dialog.open) dialog.close();
});
root.querySelectorAll<HTMLButtonElement>("[data-try]").forEach(button => {
  button.hidden = false;
  button.onclick = () => {
    dialog.showModal();
    start();
  };
});

const share = root.querySelector<HTMLButtonElement>("[data-share]")!;
const feedback = root.querySelector<HTMLElement>("[data-copy]")!;
share.hidden = false;
share.onclick = async () => {
  const url = location.origin + location.pathname;
  const text = "Can you hit 16 of 20 on Protektahz Live? Try the soundcheck, then play on Spawn.";
  try {
    if (navigator.share) await navigator.share({ title:"Protektahz Live", text, url });
    else {
      await navigator.clipboard.writeText(text + " " + url);
      feedback.textContent = "Challenge copied";
    }
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) feedback.textContent = text + " " + url;
  }
};

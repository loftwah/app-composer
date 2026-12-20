export {};

// Only one performance should be audible, including when a chapter starts.
const root = document.querySelector<HTMLElement>(".tekz")!;
const media = root.querySelectorAll<HTMLMediaElement>("video,audio");
media.forEach(item => item.addEventListener("play", () => {
  if (item !== deck && !item.paused) setSequence(false);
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
const sequence = root.querySelector<HTMLButtonElement>("[data-sequence]")!;
let continuous = false;
function setSequence(on: boolean) {
  continuous = on;
  sequence.setAttribute("aria-pressed", String(on));
  sequence.textContent = on ? "Stop previews" : "Preview all 15";
}
function preview(index: number, restart = false) {
  if (selection !== index || deck.error) {
    selection = index;
    deck.src = rows[index].dataset.src!;
  } else if (restart) deck.currentTime = 0;
  const { title, clock } = rows[index].dataset;
  now.textContent = String(index+1).padStart(2, "0") + " · " + title + " · Cut 2 at " + clock;
  deck.play().catch(error => {
    if (error.name !== "AbortError" && index === selection) {
      setSequence(false);
      now.textContent = "Preview unavailable. Open the full song on YouTube.";
      updateDeck();
    }
  });
}
sequence.onclick = () => {
  setSequence(!continuous);
  if (continuous) preview(0, true);
  else deck.pause();
};
root.querySelector<HTMLButtonElement>("[data-prev]")!.onclick = () =>
  preview(selection <= 0 ? rows.length - 1 : selection - 1, true);
root.querySelector<HTMLButtonElement>("[data-next]")!.onclick = () =>
  preview((selection + 1) % rows.length, true);
deck.addEventListener("error", () => {
  if (!deck.error || selection < 0) return;
  setSequence(false);
  now.textContent = "Preview unavailable. Open the full song on YouTube.";
  updateDeck();
});
deck.onended = () => {
  if (continuous && selection < rows.length - 1) preview(selection + 1);
  else setSequence(false);
};
triggers.forEach(button => {
  button.hidden = false;
  button.onclick = () => {
    setSequence(false);
    const index = Number(button.dataset.sample);
    if (index === selection && !deck.paused) return deck.pause();
    preview(index);
  };
});

const dialog = root.querySelector<HTMLDialogElement>(".test")!;
const trial = dialog.querySelector<HTMLAudioElement>("#trial")!;
const pads = Array.from(dialog.querySelectorAll<HTMLButtonElement>("[data-hit]"));
const lanes = dialog.querySelectorAll<HTMLElement>("[data-lane]");
const levels = dialog.querySelectorAll<HTMLButtonElement>("[data-level]");
const hits = dialog.querySelector<HTMLElement>("[data-hits]")!;
const response = dialog.querySelector<HTMLElement>("[data-response]")!;
const outcome = dialog.querySelector<HTMLElement>("[data-outcome]")!;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
// Track five, Timbo King. Leave the downbeat out for a playable lead-in.
const cuts = [
  [[1.28,0],[2.55,0],[3.185,0],[4.455,0],[5.1,0],[6.35,0],[7.65,0],[8.29,0],[9.565,0],[10.205,0]],
  [[0.63,1],[0.95,2],[1.59,3],[1.905,2],[2.55,0],[3.185,1],[4.145,3],[4.455,2],[5.1,0],[5.735,1],[6.065,2],[6.69,3],[7.01,2],[7.65,0],[8.29,1],[8.61,2],[9.25,3],[9.565,0],[9.565,3],[10.205,3],[10.84,2],[11.17,1]]
];
let notes: {at:number; lane:number; el:HTMLElement; done:boolean}[] = [];
let frame = 0, count = 0, perfect = 0, combo = 0, best = 0, run = 0;
let active = false, hard = false, ready = false;
function draw() {
  const time = trial.currentTime;
  for (const n of notes) {
    if (n.done) continue;
    const offset = n.at - time;
    if (offset < -(hard ? .120001 : .190001)) {
      combo = 0;
      n.done = n.el.hidden = true;
      response.textContent = "Miss";
    } else {
      n.el.hidden = offset > 1.54;
      if (!n.el.hidden) n.el.style.top = (89 - offset * 58) + "%";
    }
  }
  if (active && !trial.paused) frame = requestAnimationFrame(draw);
}
function stop() {
  ++run;
  ready = active = false;
  cancelAnimationFrame(frame);
  trial.pause();
}
function start(level = hard) {
  stop();
  const id = run;
  hard = level;
  levels.forEach((button,i)=>button.setAttribute("aria-pressed",String(i===Number(hard))));
  pads.forEach((pad,i)=>{
    pad.hidden = lanes[i].hidden = !hard && i > 0;
    pad.textContent = hard ? "ASDF"[i] : "Tap or press Space";
    lanes[i].replaceChildren();
  });
  const chart = cuts[Number(hard)];
  notes = chart.map(([at,lane])=>{
    const el = document.createElement("span");
    el.className = chart.some(([t,l])=>t===at && lane!==l) ? "beat double" : "beat";
    el.hidden = true;
    lanes[lane].append(el);
    return {at,lane,el,done:false};
  });
  count = perfect = combo = best = 0;
  hits.textContent = "0 / " + notes.length;
  response.textContent = "Loading…";
  outcome.textContent = "Timbo King · Which Eva Way Tha Windz Blow";
  if (trial.error) trial.load();
  trial.currentTime = 0;
  active = true;
  pads[0].focus({preventScroll:true});
  trial.play().catch(() => {
    if (id !== run) return;
    stop();
    response.textContent = "Audio unavailable";
    outcome.textContent = "Try again or open the full game.";
  });
}
trial.onerror = () => {
  if (!active) return;
  stop();
  response.textContent = "Audio unavailable";
  outcome.textContent = "Try again or open the full game.";
};
trial.onwaiting = () => {
  if (!active) return;
  ready = false;
  response.textContent = "Loading…";
};
trial.onplaying = () => {
  if (!active || trial.paused) return;
  ready = true;
  response.textContent = "Tap on the line";
  cancelAnimationFrame(frame);
  draw();
};
trial.onended = () => {
  if (!active || !trial.ended) return;
  stop();
  response.textContent = perfect === notes.length && combo === notes.length ? "Perfect run" : combo === notes.length ? "Full combo" : "Soundcheck over";
  outcome.textContent = perfect + " perfect · Best combo " + best + " · Practice only";
};
function hit(i:number) {
  if (!ready || trial.paused) return;
  const time = trial.currentTime;
  const target = notes.find(n => n.lane===i && !n.done && Math.abs(time - n.at) <= (hard ? .120001 : .190001));
  if (target) {
    target.done = target.el.hidden = true;
    hits.textContent = ++count + " / " + notes.length;
    best = Math.max(best, ++combo);
    const error = time - target.at;
    if (Math.abs(error) <= .062001) {
      ++perfect;
      response.textContent = "Perfect × " + combo;
    } else response.textContent = error < 0 ? "Early" : "Late";
  } else {
    if (notes.some(n=>!n.done)) combo = 0;
    response.textContent = "Off beat";
  }
  if (!reduce.matches) {
    lanes[i].animate([{boxShadow:target?"inset 0 -65px 55px #fff8":"inset 0 -20px 20px #ff655549"},{boxShadow:"none"}],220);
    pads[i].animate([{transform:"translateY(4px)"},{transform:"none"}],130);
  }
}
pads.forEach((pad,i)=>{
  pad.onpointerdown = e => { if (e.button === 0) hit(i); };
  pad.onclick = e => { if (e.detail === 0) hit(i); };
});
dialog.onkeydown = e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code==="KeyR") {e.preventDefault();if(!e.repeat)start();return;}
  const lane = hard ? ["KeyA","KeyS","KeyD","KeyF"].indexOf(e.code) :
    e.code==="Space" && e.target===pads[0] ? 0 : -1;
  if (lane<0) return;
  e.preventDefault();
  if (!e.repeat) hit(lane);
};
levels.forEach((button,i)=>button.onclick=()=>start(i===1));
dialog.querySelector<HTMLButtonElement>("[data-replay]")!.onclick = () => start();
dialog.querySelector<HTMLButtonElement>("[data-close]")!.onclick = () => {stop();dialog.close();};
dialog.onclose = () => {if (!dialog.open) stop();};
document.addEventListener("visibilitychange", () => {
  if (document.hidden && dialog.open) dialog.close();
});
root.querySelectorAll<HTMLButtonElement>("[data-try]").forEach(button => {
  button.hidden = false;
  button.onclick = () => {
    dialog.showModal();
    start(false);
  };
});

const share = root.querySelector<HTMLButtonElement>("[data-share]")!;
const feedback = root.querySelector<HTMLElement>("[data-copy]")!;
share.hidden = false;
share.onclick = async () => {
  const url = location.origin + location.pathname;
  const text = "Can you hit 80% on Protektahz Live? Try the soundcheck, then play on Spawn.";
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

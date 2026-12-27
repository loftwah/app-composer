// Monitor controls live outside the project. A stream duck or a solo must
// never become a permanent edit to a beat or change its offline bounce.
export function liveMix(root, audio, read, external) {
  const canvas = root.querySelector("#sp-meter");
  const ctx = canvas.getContext("2d");
  const data = new Float32Array(2048);
  let hold = 0,
    until = 0,
    timer,
    last = -1,
    tail = 0;
  function draw() {
    timer = null;
    if (!root.open || document.hidden || !audio.meter) return;
    audio.meter.getFloatTimeDomainData(data);
    let level = 0;
    for (const v of data) level = Math.max(level, Math.abs(v));
    const now = performance.now();
    const n = Math.max(0, Math.min(24, Math.ceil(24 + 10 * Math.log10(level))));
    if (n >= hold || now > until) {
      hold = n;
      until = now + 650;
    }
    if (last !== n * 25 + hold) {
      last = n * 25 + hold;
      ctx.clearRect(0, 0, 144, 8);
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle =
          i >= n && i !== hold - 1
            ? "#19393d"
            : i >= 22
              ? "#ff6e59"
              : i >= 18
                ? "#ffcd68"
                : "#69eee0";
        ctx.fillRect(i * 6, 0, 5, 8);
      }
    }
    if (audio.playing || now < tail || hold) timer = setTimeout(draw, 65);
  }
  function wake() {
    tail = performance.now() + 3000;
    if (!timer && root.open && !document.hidden && audio.meter)
      timer = setTimeout(draw, 55);
  }
  document.addEventListener("visibilitychange", wake);
  let fadeTimer,
    target,
    previous = 0;
  function sync(seconds = 0) {
    const p = read();
    const end =
      p.volume *
      p.bandVolume *
      audio.duck *
      (audio.solo && audio.solo !== "bandVolume" ? 0 : 1);
    if (target === end) return;
    target = end;
    clearInterval(fadeTimer);
    const from = previous,
      start = performance.now();
    const run = () => {
      const f = seconds
        ? Math.min(1, (performance.now() - start) / (seconds * 1000))
        : 1;
      external((previous = from + (end - from) * f));
      if (f === 1) clearInterval(fadeTimer);
    };
    if (seconds) fadeTimer = setInterval(run, 50);
    run();
  }
  let talking = false;
  function talk(enabled) {
    talking = enabled;
    const p = read();
    audio.duck = talking ? p.talkLevel : 1;
    audio.mix(p.talkFade);
    sync(p.talkFade);
    const b = root.querySelector("[data-do=talk]");
    b.setAttribute("aria-pressed", String(enabled));
    b.textContent = enabled ? "Restore" : "Talk";
  }
  function solo(key) {
    audio.solo = key;
    audio.mix();
    sync();
    root.querySelector("#sp-busSolo").value = key;
  }
  return {
    clear() {
      hold = 0;
      last = -1;
      ctx.clearRect(0, 0, 144, 8);
    },
    wake,
    sync,
    talk,
    solo,
    get talking() {
      return talking;
    },
  };
}

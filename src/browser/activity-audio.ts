export function playActivity(
  button: HTMLButtonElement,
  counts: (number | null)[],
  select: (index: number) => void,
  signal?: AbortSignal,
) {
  const peak = Math.max(1, ...counts.map(value => value ?? 0));
  const notes = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  let context: AudioContext | undefined;
  let timer: number | undefined;
  function showPlayback(label: string, playing: boolean) {
    button.querySelector("span")!.textContent = label;
    button.toggleAttribute("data-playing", playing);
  }
  const stop = () => {
    if (!context) return;
    window.clearTimeout(timer);
    void context.close();
    context = undefined;
    showPlayback("Play chart", false);
  };
  button.hidden = false;
  button.title = "One beat per day. Higher notes mean more activity. Zero is a click. Missing days are silent.";
  button.addEventListener("click", async () => {
    if (context) return stop();
    try {
      const audio = new AudioContext();
      context = audio;
      showPlayback("Stop chart", true);
      await audio.resume();
      let index = 0;
      const tick = () => {
        if (audio !== context) return;
        if (index >= counts.length) return stop();
        select(index);
        const value = counts[index++];
        if (value !== null) {
          const start = audio.currentTime;
          const pitch = notes[Math.round(Math.sqrt(value / peak) * (notes.length - 1))];
          const frequency = value ? 164.81 * 2 ** (pitch / 12) : 850;
          for (const harmonic of [1, 2, 3]) {
            const tone = audio.createOscillator();
            const volume = audio.createGain();
            tone.frequency.value = frequency * harmonic;
            volume.gain.setValueAtTime(0, start);
            volume.gain.linearRampToValueAtTime(0.1 / harmonic ** 2, start + 0.006);
            const end = start + (value ? 0.38 : 0.036);
            volume.gain.exponentialRampToValueAtTime(0.0001, end);
            tone.connect(volume).connect(audio.destination);
            tone.start(start);
            tone.stop(end);
          }
        }
        timer = window.setTimeout(tick, counts.length > 7 && index < counts.length ? 235 : 475);
      };
      tick();
    } catch {
      stop();
      showPlayback("Audio unavailable", false);
      button.disabled = true;
    }
  }, {signal});
  window.addEventListener("pagehide", stop, {signal});
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  }, {signal});
  return stop;
}

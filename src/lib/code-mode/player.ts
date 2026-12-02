import { currentClipboard } from "../current-clipboard";
import { raceMomentPath } from "./moment";

type RaceEvent = { at: number; kind: string; label: string };

function startRace(root: HTMLElement) {
  const get = <T extends HTMLElement>(selector: string) =>
    root.querySelector<T>(selector)!;
  const seek = get<HTMLInputElement>("#race-seek");
  const clock = get<HTMLOutputElement>("#race-clock");
  const play = get<HTMLButtonElement>("[data-play]");
  const step = get<HTMLButtonElement>("[data-step]");
  const speed = get<HTMLSelectElement>("[data-speed]");
  const status = get("[data-announcement]");
  const copy = get<HTMLButtonElement>("[data-copy-moment]");
  const shareStatus = get("[data-moment-status]");
  const shareUrl = get<HTMLInputElement>("[data-moment-url]");
  const clipboard = currentClipboard();
  const lanes = [...root.querySelectorAll<HTMLElement>("[data-run]")];
  const events: Record<string, RaceEvent[]> = JSON.parse(
    get("[data-race-events]").textContent || "{}",
  );
  const visible = () => lanes.filter((lane) => !lane.hidden);
  const scale = Number(root.dataset.scale);
  let elapsed = 0,
    limit = 0,
    previous = 0,
    frame = 0;
  let times: number[] = [];

  function dismissSharedLink() {
    clipboard.invalidate();
    shareUrl.hidden = true;
    shareStatus.textContent = "";
  }

  function paint(at: number) {
    elapsed = Math.min(at, limit);
    seek.value = String(Math.round(elapsed));
    seek.setAttribute(
      "aria-valuetext",
      (elapsed / 1000).toFixed(2) + " seconds",
    );
    clock.value = (elapsed / 1000).toFixed(2) + " s";
    const cursor = (100 * elapsed) / scale + "%";
    for (const lane of visible()) {
      const marker = lane.querySelector(".race-cursor")!;
      marker.setAttribute("x1", cursor);
      marker.setAttribute("x2", cursor);
      const seen = events[lane.dataset.run!].filter(
        (event) => event.at <= elapsed,
      );
      const latest = seen.at(-1);
      lane.querySelector<HTMLElement>("[data-observation]")!.textContent =
        latest
          ? (latest.at / 1000).toFixed(2) + " s · " + latest.label
          : "Ready to replay";
      for (const counter of lane.querySelectorAll<HTMLElement>(
        "[data-counter]",
      )) {
        counter.textContent = String(
          seen.filter((event) => event.kind === counter.dataset.counter).length,
        );
      }
    }
    step.disabled = elapsed >= limit;
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    play.dataset.playing = "false";
    play.querySelector("span")!.textContent = "Play";
  }
  function tick(now: number) {
    paint(elapsed + (now - previous) * Number(speed.value));
    previous = now;
    if (elapsed < limit) frame = requestAnimationFrame(tick);
    else {
      stop();
      status.textContent = "Replay complete.";
    }
  }
  function reset(at = 0) {
    stop();
    dismissSharedLink();
    const selected = visible();
    limit = Math.max(...selected.map((lane) => Number(lane.dataset.duration)));
    times = [
      ...new Set(
        selected.flatMap((lane) => events[lane.dataset.run!].map((e) => e.at)),
      ),
    ].sort((a, b) => a - b);
    seek.max = String(limit);
    paint(at);
  }

  for (const select of root.querySelectorAll<HTMLSelectElement>(
    "[data-select]",
  )) {
    select.addEventListener("change", () => {
      for (const lane of lanes.filter(
        (lane) => lane.dataset.mode === select.dataset.select,
      ))
        lane.hidden = lane.dataset.run !== select.value;
      reset();
      status.textContent = "Run selected. Both lanes are at the start.";
    });
  }
  seek.addEventListener("input", () => {
    stop();
    dismissSharedLink();
    paint(Number(seek.value));
  });
  play.addEventListener("click", () => {
    if (frame) {
      stop();
      return;
    }
    dismissSharedLink();
    if (elapsed >= limit) paint(0);
    previous = performance.now();
    play.dataset.playing = "true";
    play.querySelector("span")!.textContent = "Pause";
    status.textContent = "";
    frame = requestAnimationFrame(tick);
  });
  step.addEventListener("click", () => {
    stop();
    dismissSharedLink();
    paint(times.find((time) => time > elapsed) ?? limit);
    status.textContent = visible()
      .map((lane) => lane.querySelector("[data-observation]")!.textContent)
      .join(". ");
  });
  copy.addEventListener("click", () => {
    stop();
    dismissSharedLink();
    const selected = visible();
    const direct = selected.find((lane) => lane.dataset.mode === "direct")!.dataset.run!;
    const native = selected.find((lane) => lane.dataset.mode === "native")!.dataset.run!;
    const path = raceMomentPath(root.dataset.replayPath!, direct, native, Math.floor(elapsed));
    const url = new URL(path, root.dataset.replayOrigin).href;
    void clipboard.write(url, {
      copied: () => { shareStatus.textContent = "Replay link copied."; },
      denied: () => {
        shareUrl.value = url;
        shareUrl.hidden = false;
        shareUrl.focus();
        shareUrl.select();
        shareStatus.textContent = "Copy the selected replay link.";
      },
    });
  });
  get("[data-reset]").addEventListener("click", () => {
    reset();
    status.textContent = "Replay reset.";
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  for (const link of root.querySelectorAll<HTMLAnchorElement>(
    ".race-inspect",
  )) {
    link.addEventListener("click", () => {
      const transcript = document.getElementById(link.hash.slice(1));
      if (transcript instanceof HTMLDetailsElement) transcript.open = true;
    });
  }
  get("[data-transport]").hidden = false;
  root.dataset.interactive = "true";
  reset(Number(root.dataset.start));
}
document.querySelectorAll<HTMLElement>("[data-race]").forEach(startRace);

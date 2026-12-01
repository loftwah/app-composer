import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const [origin, keyFile, evidence, mode = "kernel"] = process.argv.slice(2);
if (!origin || !keyFile || !evidence || !["kernel", "direct", "recovery", "warm"].includes(mode)) {
  throw new Error("Usage: node capture.mjs ORIGIN KEY_FILE EVIDENCE [kernel|direct|recovery|warm]");
}
const key = /(?:^|\n)LAB_KEY=([a-f0-9]{64})(?:\n|$)/.exec(await readFile(keyFile, "utf8"))?.[1];
if (!key) throw new Error("The private LAB_KEY file does not match the lab key format.");
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: evidence, size: { width: 1280, height: 720 } },
});
const page = await context.newPage();
const resources = new Set();
page.on("response", response => {
  const url = new URL(response.url());
  if (url.origin === origin) resources.add(`${response.status()} ${url.pathname}`);
});
try {
  if (mode === "recovery") {
    await page.addInitScript(() => {
      const NativeSocket = window.WebSocket;
      window.WebSocket = class extends NativeSocket {
        constructor(...args) {
          super(...args);
          window.activeLabSocket = this;
        }
      };
    });
  }
  await page.goto(origin + (mode === "direct" ? "/#direct" : "/"));
  await page.evaluate(() => {
    const events = [];
    window.capturedDoomEvents = events;
    for (const type of ["hello", "ready", "done", "error", "closed"]) {
      window.doomRunEvents.addEventListener(type, event => events.push({ ...event.detail, type, at: performance.now() }));
    }
    window.doomRunEvents.addEventListener("frame", event => {
      const { rgba, ...rest } = event.detail;
      let digest = 2166136261;
      for (const value of rgba) digest = Math.imul(digest ^ value, 16777619);
      events.push({ type: "frame", ...rest, pixelDigest: (digest >>> 0).toString(16) });
    });
  });
  await page.screenshot({ path: path.join(evidence, `${mode}-before.png`) });
  await page.getByLabel("Private lab key").fill(key);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.waitForFunction(() => window.capturedDoomEvents.some(event => ["frame", "error", "closed"].includes(event.type)),
    null, { timeout: 23_000 });
  if (!await page.evaluate(() => window.capturedDoomEvents.some(event => event.type === "frame"))) {
    throw new Error(await page.locator("#status").innerText());
  }
  if (mode === "recovery") {
    await page.evaluate(() => window.activeLabSocket.close(4001, "Reconnect verification"));
    await page.waitForFunction(() => window.capturedDoomEvents.some(event => event.type === "hello" && event.resumed),
      null, { timeout: 9000 });
  }

  const hold = async (keyName, duration) => {
    await page.keyboard.down(keyName);
    await page.waitForTimeout(duration);
    await page.keyboard.up(keyName);
  };
  await hold("ArrowUp", 700);
  await hold("ArrowLeft", 440);
  await hold("ArrowUp", 580);
  await hold("ControlLeft", 850);
  await page.screenshot({ path: path.join(evidence, `${mode}-gameplay.png`) });
  const deadline = Date.now() + (mode === "kernel" ? 33_000 : 4500);
  while (Date.now() < deadline) {
    await hold("ArrowUp", 850);
    await hold("ControlLeft", 720);
    await hold("ArrowRight", 520);
    await hold("Space", 170);
    await hold("ArrowUp", 750);
    await hold("ArrowLeft", 460);
  }
  await page.getByRole("button", { name: "End session" }).click();
  await page.waitForFunction(() => window.capturedDoomEvents.some(event => event.type === "closed"));
} finally {
  const events = await page.evaluate(() => window.capturedDoomEvents ?? []).catch(() => []);
  const frames = events.filter(event => event.type === "frame");
  const first = frames[0];
  const last = frames.at(-1);
  const latency = frames.flatMap(frame => frame.inputMs === null ? [] : [frame.inputMs]).sort((a, b) => a - b);
  const client = events.find(event => event.type === "closed");
  const summary = {
    origin, mode, browser: browser.version(), resources: [...resources].sort(),
    hello: events.filter(event => event.type === "hello"),
    ready: events.find(event => event.type === "ready"), done: events.find(event => event.type === "done"),
    client, fps: frames.length > 1 ? (frames.length - 1) * 1000 / (last.displayAt - first.displayAt) : null,
    displayedFrames: frames.length,
    displayedForSeconds: frames.length > 1 ? (last.displayAt - first.displayAt) / 1000 : null,
    distinctFrameDigests: new Set(frames.map(frame => frame.pixelDigest)).size,
    ackSamples: latency.length,
    ackMedianMs: latency.length ? latency[Math.floor(.5 * latency.length)] : null,
    ackP95Ms: latency.length ? latency[Math.ceil(.95 * latency.length) - 1] : null,
    framePayloadBytes: frames.reduce((sum, frame) => sum + frame.bytes, 0),
    errors: events.filter(event => event.type === "error"),
  };
  const telemetry = JSON.stringify({ summary, events }, null, 2) + "\n";
  await writeFile(path.join(evidence, `${mode}-telemetry.json`), telemetry);
  await writeFile(path.join(evidence, `${mode}-telemetry.sha256`), createHash("sha256").update(telemetry).digest("hex") + "\n");
  const video = page.video();
  await context.close();
  await video.saveAs(path.join(evidence, `${mode}-uninterrupted.webm`));
  await video.delete();
  await browser.close();
  console.log(JSON.stringify(summary, null, 2));
}

const element = id => document.getElementById(id);
const canvas = document.querySelector("canvas");
const context = canvas.getContext("2d", { alpha: false });
const form = document.querySelector("form");
const status = element("status");
const display = element("display-status");
const controls = new Map([
  ["ArrowUp", 103], ["ArrowDown", 108], ["ArrowLeft", 105], ["ArrowRight", 106],
  ["ControlLeft", 29], ["Space", 57],
]);

let socket;
let sessionId;
let retryTimer;
let stopped = false;
let retry = 0;
let attempt = 0;
let sequence = 0;
let paintChain = Promise.resolve();
let connectedAt = 0;
let firstAt = 0;
let bytes = 0;
let frames = 0;
let lastFrame = 0;
const samples = [];
const pressed = new Set();
const inputs = new Map();

const show = (id, value) => { element(id).textContent = value; };
const changeStatus = message => { status.textContent = message; };
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const eventStream = new EventTarget();
window.doomRunEvents = eventStream;

function record(type, data) {
  eventStream.dispatchEvent(new CustomEvent(type, { detail: data }));
}

function begin(resume = false) {
  const currentAttempt = ++attempt;
  const path = location.hash === "#direct" ? "/direct" : "/session";
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  inputs.clear();
  if (!resume) {
    sequence = 0;
    sessionId = undefined;
    connectedAt = performance.now();
    firstAt = bytes = frames = lastFrame = 0;
    samples.length = 0;
    for (const id of ["session-id", "version", "memory", "first", "frames", "latency", "transfer"]) show(id, "—");
    context.clearRect(0, 0, canvas.width, canvas.height);
    show("execution", path === "/direct" ? "DOOM WebAssembly → Cloudflare Durable Object" :
      "ARM64 DOOM → Unkernel Linux → Cloudflare Durable Object");
  }
  const target = protocol + "//" + location.host + path + (resume ? "?resume=" + sessionId : "");
  const current = new WebSocket(target, "doom-lab-v1");
  current.binaryType = "arraybuffer";
  socket = current;
  element("connect").disabled = true;
  element("stop").disabled = false;
  display.textContent = resume ? "Reconnecting" : "Connecting";
  changeStatus(resume ? "Trying to recover this session…" : "Opening a private connection…");

  current.addEventListener("message", message => {
    if (socket !== current) return;
    if (typeof message.data === "string") {
      const data = JSON.parse(message.data);
      record(data.type, data);
      if (data.type === "hello") {
        sessionId = data.id;
        show("session-id", data.id);
        show("version", data.version.slice(0, 8));
        element("version").title = data.version;
        if (data.resumed) changeStatus("Recovered the same active session.");
      }
      if (data.type === "stage") changeStatus(data.text + "…");
      if (data.type === "ready") {
        show("memory", data.guestMiB ? `${data.guestMiB} MiB · ${data.cpus} CPU` : `${number.format(data.wasmMemoryBytes / 1_048_576)} MiB linear`);
        changeStatus(data.guestMiB ? "Linux guest is running in a Durable Object. Game audio is off." :
          "The engine is running as Wasm in a Durable Object. Game audio is off.");
        canvas.focus({ preventScroll: true });
      }
      if (data.type === "done" || data.type === "error") {
        stopped = true;
        changeStatus(data.type === "error" ? data.text : "Session ended. Its live game state was released.");
      }
      return;
    }
    const receivedAt = performance.now();
    const view = new DataView(message.data);
    if (view.byteLength <= 8) return;
    const frame = view.getUint32(0);
    const ack = view.getUint32(4);
    bytes += view.byteLength;
    paintChain = paintChain.then(async () => {
      const payload = new Blob([message.data.slice(8)]).stream().pipeThrough(new DecompressionStream("deflate"));
      const rgba = new Uint8ClampedArray(await new Response(payload).arrayBuffer());
      if (socket !== current || frame <= lastFrame) return;
      context.putImageData(new ImageData(rgba, canvas.width, canvas.height), 0, 0);
      lastFrame = frame;
      const displayAt = performance.now();
      if (!firstAt) {
        firstAt = displayAt;
        show("first", Math.round(firstAt - connectedAt) + " ms");
      }
      frames++;
      display.textContent = `Remote frame ${frame}`;
      const fps = (frames - 1) * 1000 / Math.max(1, displayAt - firstAt);
      show("frames", `${frames} · ${number.format(fps)} fps`);
      show("transfer", number.format(bytes / 1_048_576) + " MiB");
      const sentAt = inputs.get(ack);
      if (sentAt !== undefined) {
        samples.push(displayAt - sentAt);
        show("latency", Math.round(samples.at(-1)) + " ms");
        for (const seq of inputs.keys()) if (seq <= ack) inputs.delete(seq);
      }
      record("frame", { frame, ack, receivedAt, displayAt, bytes: view.byteLength,
        inputMs: sentAt === undefined ? null : displayAt - sentAt, rgba });
    }).catch(() => {
      stopped = true;
      changeStatus("Could not decode the remote framebuffer.");
      current.close();
    });
  });
  current.addEventListener("close", event => {
    if (socket !== current || currentAttempt !== attempt) return;
    pressed.clear();
    if (!stopped && firstAt && event.code !== 1000 && retry++ === 0) {
      retryTimer = setTimeout(() => { retryTimer = undefined; begin(true); }, 350);
      return;
    }
    element("stop").disabled = true;
    element("connect").disabled = false;
    display.textContent = lastFrame ? "Last received frame" : "Awaiting connection";
    if (!stopped) changeStatus("Connection ended. Check the lab key and try again when the slot is available.");
    record("closed", { code: event.code, frames, bytes, firstFrameMs: firstAt ? firstAt - connectedAt : null });
  });
}

function sendKey(code, down) {
  if (socket?.readyState !== WebSocket.OPEN || !firstAt) return;
  const seq = ++sequence;
  inputs.set(seq, performance.now());
  if (inputs.size > 64) inputs.delete(inputs.keys().next().value);
  socket.send(JSON.stringify({ type: "key", code, down, seq }));
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const secret = element("key").value.trim();
  element("key").value = "";
  element("connect").disabled = true;
  stopped = false;
  retry = 0;
  changeStatus("Authorising this browser…");
  try {
    const response = await fetch("/authorize", { method: "POST", headers: { Authorization: "Bearer " + secret } });
    if (!response.ok) throw new Error("Check the private lab key.");
    begin();
  } catch {
    changeStatus("Authorisation failed. Check the private lab key and try again.");
    element("connect").disabled = false;
  }
});
element("stop").addEventListener("click", () => {
  stopped = true;
  if (retryTimer !== undefined) {
    clearTimeout(retryTimer);
    retryTimer = undefined;
    attempt++;
    element("stop").disabled = true;
    element("connect").disabled = false;
    display.textContent = "Last received frame";
    changeStatus("Reconnect cancelled. The server will release the session.");
  } else if (socket?.readyState === WebSocket.CONNECTING) {
    changeStatus("Connection cancelled.");
    socket.close(1000);
  } else if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "stop" }));
  }
});
canvas.addEventListener("keydown", event => {
  const code = controls.get(event.code);
  if (!code) return;
  event.preventDefault();
  if (pressed.has(code)) return;
  pressed.add(code);
  sendKey(code, true);
});
window.addEventListener("keyup", event => {
  const code = controls.get(event.code);
  if (!pressed.delete(code)) return;
  event.preventDefault();
  sendKey(code, false);
});
canvas.addEventListener("blur", () => {
  for (const code of pressed) sendKey(code, false);
  pressed.clear();
});

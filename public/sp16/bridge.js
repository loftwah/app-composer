import { scope, validCommand, validId } from "./protocol.js";

const companion = "http://127.0.0.1:47161";
const lifetime = 2 * 60 * 60 * 1000;

export function mountBridge(container, execute, revoke = () => {}) {
  container.innerHTML = `<link rel="stylesheet" href="/sp16/bridge.css">
    <p>Start the Spin MCP server on this computer. Pair only with your own agent. Leave its window open.</p>
    <fieldset><legend>Read transport and library. Also allow</legend>
    <label><input type="checkbox" value="perform"> Performance</label>
    <label><input type="checkbox" value="wheel"> Wheel</label>
    <label><input type="checkbox" value="edit"> Edit beats and record</label>
    <label><input type="checkbox" value="save"> Save a copy</label>
    <label><input type="checkbox" value="files"> Download WAV or MIDI here</label></fieldset>
    <button type="button" data-pair>Pair agent</button>
    <button type="button" data-pause hidden>Pause agent</button>
    <output role="status">Agent off</output>
    <details><summary>Agent activity</summary><ol></ol></details>`;
  const field = container.querySelector("fieldset");
  const pair = container.querySelector("[data-pair]");
  const pause = container.querySelector("[data-pause]");
  const status = container.querySelector("output");
  const history = container.querySelector("ol");
  const kill = document.createElement("button");
  kill.type = "button";
  kill.className = "sp-agent-active";
  let current;
  function indicator() {
    const { session, paused } = current;
    const tag = session.slice(0, 8);
    kill.textContent = `Agent ${paused ? "paused" : "on"} · ${tag} · Disconnect`;
    status.textContent = ` ${tag} · ${paused ? "Paused" : "Connected"}`;
    pause.textContent = paused ? "Resume agent" : "Pause agent";
  }
  function disconnect(message = "Agent off") {
    if (!current) return;
    const { popup, port, timer, receive } = current;
    current = undefined;
    revoke();
    clearTimeout(timer);
    window.removeEventListener("message", receive);
    window.removeEventListener("pagehide", leave);
    document.removeEventListener("fullscreenchange", place);
    port?.postMessage({ closed: true });
    port?.close();
    setTimeout(() => popup.close(), 250);
    observer.disconnect();
    kill.remove();
    field.disabled = false;
    pause.hidden = true;
    pair.textContent = "Pair agent";
    status.textContent = message;
  }
  const leave = () => disconnect();
  const place = () => {
    const target =
      document.querySelector("dialog:modal") ||
      document.fullscreenElement ||
      document.body;
    if (kill.parentNode !== target) target.append(kill);
  };
  const observer = new MutationObserver(place);
  kill.onclick = leave;
  pause.onclick = () => {
    if (!current) return;
    current.paused = !current.paused;
    if (current.paused) revoke();
    current.port.postMessage({ paused: current.paused });
    indicator();
  };
  pair.onclick = () => {
    if (current) return disconnect();
    const popup = window.open(
      companion,
      "_blank",
      "popup,width=420,height=280",
    );
    if (!popup) {
      status.textContent = "Allow the local agent window and try again.";
      return;
    }
    const session = crypto.randomUUID();
    const grants = [
      "read",
      ...Array.from(field.querySelectorAll(":checked"), (input) => input.value),
    ];
    const seen = new Map();
    let revision = 0,
      busy = false,
      start = 0,
      count = 0;
    field.disabled = true;
    pair.textContent = "Disconnect";
    status.textContent = " Connecting…";
    function receive(event) {
      if (
        event.origin !== companion ||
        event.source !== popup ||
        event.data !== "sp16-ready-v1"
      )
        return;
      window.removeEventListener("message", receive);
      const { port1: port, port2 } = new MessageChannel();
      const active = current;
      active.port = port;
      const expires = Date.now() + lifetime;
      port.onmessage = async ({ data }) => {
        if (active !== current) return;
        if (data?.closed || Date.now() >= expires || popup.closed)
          return leave();
        if (data?.connected && pause.hidden) {
          clearTimeout(active.timer);
          active.timer = setTimeout(leave, lifetime);
          pause.hidden = false;
          place();
          for (const dialog of document.querySelectorAll("dialog"))
            observer.observe(dialog, {
              attributes: true,
              attributeFilter: ["open"],
            });
          document.addEventListener("fullscreenchange", place);
          indicator();
          return;
        }
        const { id, cmd } = data || {};
        if (data?.session !== session || !validId(id)) return;
        const send = (result) =>
          port.postMessage({ version: 1, session, id, revision, ...result });
        const signature = JSON.stringify(cmd);
        if (seen.has(id)) {
          const prior = seen.get(id);
          return send(
            prior.signature === signature
              ? prior.reply
              : { status: "rejected", error: "Command ID already used" },
          );
        }
        if (seen.size >= 12000) return disconnect("Session full. Pair again.");
        const action = cmd?.action;
        const now = performance.now();
        if (now - start > 1000) {
          start = now;
          count = 0;
        }
        const denied =
          !validCommand(cmd) || !grants.includes(scope(action))
            ? "Check permissions and arguments"
            : active.paused && action !== "disconnect"
              ? "Agent paused"
              : ++count > 24
                ? "Too many commands"
                : busy
                  ? "Wait for the previous command"
                  : "";
        let reply = { status: "rejected", error: denied };
        if (!denied) {
          busy = true;
          seen.set(id, { signature, reply: { status: "accepted" } });
          try {
            const result = action === "disconnect" ? null : await execute(cmd);
            if (active !== current) return;
            revision++;
            reply = { status: result?.status ?? "executed", result, revision };
          } catch {
            reply = {
              status: "failed",
              error: "Check the instrument and selected value",
            };
          } finally {
            busy = false;
          }
        }
        // Catalogue and state queries can return large results. Retain the receipt only.
        const receipt =
          JSON.stringify(reply).length > 512
            ? { status: reply.status, revision, replay: true }
            : { ...reply, revision };
        seen.set(id, { signature, reply: receipt });
        send(reply);
        const item = document.createElement("li");
        item.textContent = `${new Date().toLocaleTimeString()} · ${scope(action) ? action : "Invalid request"} · ${reply.status}`;
        history.prepend(item);
        if (history.children.length > 20) history.lastChild.remove();
        if (!denied && action === "disconnect") {
          active.paused = true;
          setTimeout(() => {
            if (active === current) leave();
          }, 500);
        }
      };
      popup.postMessage({ session, grants, expires, version: 1 }, companion, [
        port2,
      ]);
    }
    current = {
      popup,
      session,
      receive,
      paused: false,
      timer: setTimeout(
        () => disconnect("Start the local Spin server and try again."),
        10000,
      ),
    };
    window.addEventListener("message", receive);
    window.addEventListener("pagehide", leave);
  };
  return leave;
}

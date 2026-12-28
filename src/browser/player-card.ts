import pin from "../../lib/player/source.json" with { type: "json" };
import manifest from "../../lib/player/app.manifest.json" with { type: "json" };

const service = new URL(pin.origin);
const {
  consumerOrigin,
  protocol: v,
  games,
  sessionSeconds,
} = manifest.interaction;
const uuid = (x: unknown) =>
  typeof x === "string" &&
  /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(x);
const names = ["Nova Fox", "Echo Finch", "Pixel Koala", "Orbit Wren"];
function exact(
  value: unknown,
  fields: string,
): value is Record<string, unknown> {
  const keys = fields.split(" ");
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  );
}
export function ready(event: MessageEvent, popup: Window, game: string) {
  const x = event.data;
  return (
    games.includes(game) &&
    event.isTrusted &&
    event.source === popup &&
    event.origin === service.origin &&
    !event.ports.length &&
    exact(x, "v op game proof build") &&
    x.v === v &&
    x.op === "ready" &&
    x.game === game &&
    x.build === pin.commit &&
    uuid(x.proof)
  );
}
type Read = { challenge: string; seq: number; nonce: string; game: string };
export function response(x: unknown, expected: Read, now: number) {
  if (
    !games.includes(expected.game) ||
    !exact(x, "v op game challenge nonce seq player expires") ||
    x.v !== v ||
    x.op !== "profile" ||
    x.game !== expected.game ||
    x.challenge !== expected.challenge ||
    x.nonce !== expected.nonce ||
    x.seq !== expected.seq ||
    !exact(x.player, "id name") ||
    !uuid(x.player.id) ||
    typeof x.player.name !== "string" ||
    !names.includes(x.player.name) ||
    typeof x.expires !== "number" ||
    !Number.isSafeInteger(x.expires) ||
    x.expires <= now ||
    x.expires > now + sessionSeconds * 1000
  )
    return null;
  return { id: String(x.player.id), name: x.player.name, expires: x.expires };
}
// No identity is loaded on startup. Never merge display fields into game state.
export function mountPlayer(root: HTMLElement) {
  const game = root.dataset.playerCard!;
  if (
    window !== top ||
    location.origin !== consumerOrigin ||
    !games.includes(game) ||
    location.pathname !== "/play/" + game
  )
    return;
  const label = root.querySelector<HTMLElement>("[data-player-label]")!;
  const note = root.querySelector<HTMLElement>("[data-player-note]")!;
  const action = root.querySelector<HTMLButtonElement>("[data-player-action]")!;
  const guest = label.textContent;
  const display = root.parentElement!.querySelector<HTMLElement>(
    "[data-player-display]",
  )!;
  function mask() {
    label.textContent = guest;
    display.textContent = "";
  }
  let stop: ((message: string) => void) | undefined;
  root.hidden = false;
  action.onclick = () => {
    if (stop) {
      stop("Disconnected. Your round stays here.");
      return;
    }
    const challenge = crypto.randomUUID();
    let popup: Window | null;
    try {
      popup = window.open(
        service.href + "#" + game,
        "_blank",
        "popup,width=510,height=740",
      );
    } catch {
      popup = null;
    }
    if (!popup || popup.closed) {
      note.textContent =
        "The player window was blocked. Keep playing as a guest or allow popups and try again.";
      return;
    }
    const began = Date.now();
    let port: MessagePort | undefined,
      accepted = false,
      finished = false;
    let beforeResume = 0;
    let pending: Read | undefined,
      seq = 0,
      expires = 0,
      profileId = "",
      last = began;
    action.textContent = "Cancel link";
    note.textContent =
      "Check the game and fictional card in the new window. You can keep playing as a guest.";
    const lost = "Player session ended. Your game continues as a guest.";
    function finish(message = lost) {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      window.removeEventListener("message", handshake);
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", resume);
      if (port) {
        port.postMessage({
          v,
          op: "leave",
          game,
          challenge,
          seq: ++seq,
          nonce: crypto.randomUUID(),
        });
        port.close();
      }
      mask();
      action.textContent = "Link player card";
      note.textContent = message;
      stop = undefined;
    }
    function read() {
      if (!port || pending || finished) return;
      pending = { game, challenge, seq: ++seq, nonce: crypto.randomUUID() };
      port.postMessage({ v, op: "read", ...pending });
    }
    function receive(e: MessageEvent) {
      if (finished) return;
      const x = e.data;
      if (!e.isTrusted || e.ports.length || popup!.closed || Date.now() < began)
        return finish();
      if (
        !accepted &&
        exact(x, "v op game challenge") &&
        x.v === v &&
        x.op === "accepted" &&
        x.game === game &&
        x.challenge === challenge &&
        Date.now() < began + 120000
      ) {
        accepted = true;
        last = Date.now();
        read();
        return;
      }
      const result = pending && response(x, pending, Date.now());
      if (
        !result ||
        (!document.hidden && last + 15000 <= Date.now()) ||
        (expires && (result.expires !== expires || result.id !== profileId))
      )
        return finish();
      pending = undefined;
      last = Date.now();
      expires = result.expires;
      profileId = result.id;
      if (document.hidden) return;
      if (seq <= beforeResume) {
        read();
        return;
      }
      if (!display.textContent) {
        display.textContent =
          game === "arcade-wars" ? " · " + result.name : result.name + " · ";
        label.textContent =
          (game === "arcade-wars" ? "Player 1 · " : "") +
          result.name +
          " · " +
          result.id.slice(0, 8);
        action.textContent = "Disconnect";
        note.textContent =
          "Linked for up to 15 minutes. Keep the player window open.";
      }
    }
    function handshake(event: MessageEvent) {
      if (
        finished ||
        port ||
        !ready(event, popup!, game) ||
        Date.now() >= began + 120000
      )
        return;
      const channel = new MessageChannel();
      port = channel.port1;
      port.onmessage = receive;
      port.onmessageerror = () => finish();
      popup!.postMessage(
        { v, op: "request", game, proof: event.data.proof, challenge },
        service.origin,
        [channel.port2],
      );
    }
    function resume() {
      if (profileId) {
        mask();
        note.textContent = "Checking the player card…";
      }
      beforeResume = seq;
      if (document.hidden) return;
      if (popup!.closed || (expires && Date.now() >= expires)) return finish();
      if (accepted) {
        // Restart only the response deadline. A suspended tab keeps the
        // absolute expiry, and an in-flight reply predating resume cannot
        // unmask the name until a new challenge response follows it.
        last = Date.now();
        read();
      }
    }
    const hide = () => finish();
    const timer = setInterval(() => {
      const now = Date.now();
      if (
        popup.closed ||
        now < began ||
        (expires && now >= expires) ||
        (accepted && !document.hidden && now - last >= 15000)
      )
        return finish();
      if (!port && now - began >= 12000)
        return finish(
          "Couldn’t verify the player window. Check your connection and try again. Your game stays here.",
        );
      if (!accepted && now - began >= 120000) return finish();
      if (accepted && !document.hidden && now - last >= 3000) read();
    }, 500);
    stop = finish;
    addEventListener("message", handshake);
    addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", resume);
  };
}

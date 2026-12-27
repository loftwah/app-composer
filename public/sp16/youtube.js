// Keep third-party code inside the cross-origin player. No project data enters this window.
const channel = new BroadcastChannel("jam-" + location.hash.slice(1));
const frame = document.querySelector("iframe");
const status = document.querySelector("[role=status]");
const origin = "https://www.youtube.com";
let ready = false,
  volume = 0,
  retry,
  timer;
function send(data) {
  frame.contentWindow.postMessage(
    JSON.stringify({ ...data, id: 1, channel: "widget" }),
    origin,
  );
}
function apply() {
  if (!ready) return;
  send({ event: "command", func: "setVolume", args: [volume] });
  status.textContent = "Backing × Master · " + volume + "%";
}
function clear() {
  clearInterval(retry);
  clearTimeout(timer);
}
function fail() {
  clear();
  status.textContent = "Can’t link this video. Try YouTube only in Spin.";
  channel.postMessage("error");
}
window.addEventListener("message", (e) => {
  if (e.source !== frame.contentWindow || e.origin !== origin) return;
  let data;
  try {
    data = JSON.parse(e.data);
  } catch {
    return;
  }
  if (data?.event === "onError") fail();
  if (!ready && ["onReady", "initialDelivery"].includes(data?.event)) {
    ready = true;
    clear();
    send({ event: "command", func: "addEventListener", args: ["onError"] });
    apply();
  }
});
channel.onmessage = ({ data }) => {
  if (!Number.isInteger(data?.volume) || data.volume < 0 || data.volume > 100)
    return;
  volume = data.volume;
  if (!frame.hasAttribute("src") && /^[a-zA-Z0-9_-]{11}$/.test(data.video)) {
    const params = new URLSearchParams({
      enablejsapi: "1",
      origin: location.origin,
      playsinline: "1",
    });
    frame.src = origin + "/embed/" + data.video + "?" + params;
    retry = setInterval(() => send({ event: "listening" }), 250);
    timer = setTimeout(fail, 12000);
  }
  apply();
};
window.addEventListener("pagehide", () => {
  clear();
  channel.postMessage("left");
  channel.close();
});
channel.postMessage("ready");

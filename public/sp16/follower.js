// The performance tab accepts no commands or state from the overlay.
export function follow(root, read) {
  const button = root.querySelector('[data-do="overlay"]');
  let channel,
    viewer,
    step = 0;
  function stop() {
    channel?.postMessage({ closed: true });
    channel?.close();
    channel = null;
    viewer = null;
    button.textContent = "Silent follower";
    window.removeEventListener("pagehide", stop);
  }
  function update(tick, pad) {
    if (Number.isInteger(tick)) step = tick;
    if (!channel) return;
    if (viewer.closed) return stop();
    const {
      bpm,
      swing,
      pattern,
      kit,
      groove,
      playing,
      volume,
      soloBus,
      winner,
      recording,
      talk,
      drums,
      band,
      click,
    } = read();
    channel.postMessage({
      bpm,
      swing,
      pattern,
      kit,
      groove,
      playing,
      volume,
      soloBus,
      recording,
      talk,
      drums,
      band,
      click,
      step,
      pad,
      winner,
    });
  }
  if (!window.BroadcastChannel) {
    button.disabled = true;
    button.title = "This browser does not support local overlays.";
    return () => {};
  }
  button.onclick = () => {
    if (channel) {
      viewer.close();
      stop();
      return;
    }
    const id = crypto.randomUUID();
    channel = new BroadcastChannel("sp16-" + id);
    viewer = window.open(
      "/sp16/follow.html#" + id,
      "_blank",
      "popup,width=700,height=340",
    );
    if (!viewer) {
      stop();
      button.textContent = "Allow pop-ups and retry";
      return;
    }
    button.textContent = "Close follower";
    channel.onmessage = ({ data }) => {
      if (data === "ready") update();
      if (data === "left") stop();
    };
    window.addEventListener("pagehide", stop);
  };
  return update;
}

if (document.querySelector("[data-follow-view]")) {
  const el = (id) => document.getElementById(id);
  const id = location.hash.slice(1);
  if (/^[a-f0-9-]{36}$/.test(id) && window.BroadcastChannel) {
    const channel = new BroadcastChannel("sp16-" + id);
    history.replaceState(null, "", location.pathname);
    for (let i = 0; i < 16; i++) {
      el("steps").append(document.createElement("i"));
      el("pads").append(document.createElement("i"));
    }
    for (const input of document.querySelectorAll("input"))
      input.onchange = () => {
        if (input.value === "transparent")
          document.body.classList.toggle("clear", input.checked);
        else el(input.value).hidden = !input.checked;
      };
    el("clean").onclick = () => {
      el("controls").hidden = true;
    };
    document.onkeydown = (event) => {
      if (event.key === "Escape") el("controls").hidden = false;
    };
    document.body.ondblclick = () => {
      el("controls").hidden = false;
    };
    channel.onmessage = ({ data }) => {
      if (data.closed) {
        el("groove").textContent = "Disconnected";
        el("details").textContent = "";
        el("steps").hidden = true;
        el("winner").textContent = "";
        channel.close();
        return;
      }
      const { bpm, kit, groove, playing, pattern, step, pad, winner } = data;
      if (el("groove").textContent !== groove)
        el("groove").textContent = groove;
      const details = [
        kit,
        bpm + " BPM",
        ...(data.recording ? [data.recording] : []),
        ...(data.talk ? ["TALK"] : []),
        ...(data.soloBus ? ["Solo " + data.soloBus.replace("Volume", "")] : []),
        "M " +
          Math.round(data.volume * 100) +
          " · D " +
          Math.round(data.drums * 100) +
          " · C " +
          Math.round(data.click * 100) +
          " · B " +
          Math.round(data.band * 100),
        playing
          ? step < 0
            ? "IN " + Math.ceil(-step / 4)
            : "ABCD"[pattern] +
              " · " +
              (1 + Math.floor(step / 16)) +
              "." +
              (1 + Math.floor((step % 16) / 4))
          : "Stopped",
      ].join(" / ");
      if (el("details").textContent !== details)
        el("details").textContent = details;
      if (el("winner").textContent !== (winner || ""))
        el("winner").textContent = winner || "";
      const previous = el("steps").querySelector(".lit");
      previous?.classList.remove("lit");
      if (playing) el("steps").children[step % 16]?.classList.add("lit");
      if (
        Number.isInteger(pad) &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        el("pads").children[pad]?.animate(
          [{ backgroundColor: "#fff" }, { backgroundColor: "#38424a" }],
          200,
        );
      }
    };
    window.onpagehide = () => {
      channel.postMessage("left");
      channel.close();
    };
    channel.postMessage("ready");
  }
}

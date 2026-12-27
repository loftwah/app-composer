const status = document.querySelector("#status");
const open = document.querySelector("#open");
try {
  const { mount } = await import("./studio.js");
  const unavailable = () => {
    throw new Error("Wheel control requires the instrument inside Spin.");
  };
  const studio = await mount({
    board: unavailable,
    wheel: unavailable,
    stop() {},
  });
  status.textContent =
    "This standalone player uses your local beats. Open Sounds inside Spin for the wheel and soundboard.";
  document.querySelector('#sp16 [data-do="board"]').hidden = true;
  document.querySelector('#sp16 [data-do="wheel"]').parentElement.hidden = true;
  document.querySelector('#sp16 [data-do="hide"]').textContent = "Minimise";
  open.disabled = false;
  open.onclick = () => studio.show();
  studio.show();
} catch (error) {
  status.textContent =
    "SP-16 could not open. Reconnect and refresh your offline copy in Spin.";
  console.error(error);
}

// Same origin preference as Composer's src/browser/control-material.ts.
(() => {
  const key = "composer:control-material";
  const nav = document.querySelector("nav");
  const button = nav.querySelector("button");
  function apply(solid) {
    nav.dataset.material = solid ? "solid" : "system";
    button.setAttribute("aria-pressed", String(solid));
  }
  try {
    apply(localStorage.getItem(key) === "solid");
  } catch {
    apply(false);
  }
  button.hidden = false;
  button.addEventListener("click", () => {
    apply(nav.dataset.material !== "solid");
    try {
      localStorage.setItem(key, nav.dataset.material);
    } catch {
      // Keep the current page usable when the browser denies storage.
    }
  });
  window.addEventListener("storage", event => {
    if (event.key === key) apply(event.newValue === "solid");
  });
})();

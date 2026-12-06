const key = "composer:control-material";

export function bindControlMaterial(surface: HTMLElement, button: HTMLButtonElement) {
  function apply(solid: boolean) {
    surface.dataset.material = solid ? "solid" : "system";
    button.setAttribute("aria-pressed", String(solid));
  }

  try {
    apply(localStorage.getItem(key) === "solid");
  } catch {
    apply(false);
  }
  button.hidden = false;
  const toggle = () => {
    const solid = surface.dataset.material !== "solid";
    apply(solid);
    try {
      localStorage.setItem(key, solid ? "solid" : "system");
    } catch {
      // The control still works for the current page when storage is unavailable.
    }
  };
  button.addEventListener("click", toggle);
  return () => button.removeEventListener("click", toggle);
}

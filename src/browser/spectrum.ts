// Light follows the pointer only over a reflective surface. One paint per
// frame, no idle loop or sensor access, and no movement in the reading column.
const motion = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none) and (prefers-contrast: no-preference)");
const panels = ".campaign-print,.campaign-copy,.campaign-links,.campaign-destinations,.home-features article,.articles [data-article-entry],.directory-entry,.project-card,.site-header";
let active: HTMLElement | null = null;
let frame = 0;
function reset() {
  cancelAnimationFrame(frame);
  active?.style.removeProperty("--beam-x");
  active?.style.removeProperty("--pitch");
  active?.style.removeProperty("--yaw");
  active = null;
}
function reflect(event: PointerEvent) {
  if (event.pointerType === "touch") return;
  const panel = event.target instanceof Element ? event.target.closest<HTMLElement>(panels) : null;
  if (active !== panel) reset();
  if (!panel) return;
  active = panel;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const box = panel.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
    panel.style.setProperty("--beam-x", Math.round(x * 100) + "%");
    if (panel.classList.contains("campaign-print")) {
      const y = (event.clientY - box.top) / box.height;
      panel.style.setProperty("--pitch", (0.5 - y) * 7 + "deg");
      panel.style.setProperty("--yaw", (x - 0.5) * 6 + "deg");
    }
  });
}

function burst(event: PointerEvent) {
  if (event.button !== 0 || !(event.target instanceof Element) ||
    !event.target.closest(".home-opening :is(a, button),.site-header :is(button,summary),.article-search button,.directory-tools summary") ||
    event.target.closest("[data-material=solid],:disabled")) return;
  const colours = ["#ff7a19", "#ff46a6", "#ffffff", "#53ebff", "#bb92ff"];
  for (let i = 0; i < 10; i++) {
    const spark = document.createElement("i");
    spark.className = "maestro-spark";
    spark.setAttribute("aria-hidden", "true");
    spark.style.left = event.clientX + "px";
    spark.style.top = event.clientY + "px";
    spark.style.background = colours[i % colours.length];
    document.body.append(spark);
    const direction = "rotate(" + i * 36 + "deg) ";
    const travel = i % 2 ? 52 : 82;
    const flash = spark.animate([
      { transform: direction + "translateX(9px) scale(.4)", opacity: 0 },
      { transform: direction + "translateX(30px)", opacity: 1, offset: .2 },
      { transform: direction + "translateX(" + travel + "px) scale(.1)", opacity: 0 }
    ], { duration: 440, easing: "cubic-bezier(.15,.6,.25,1)" });
    flash.onfinish = flash.oncancel = () => spark.remove();
  }
}
function update() {
  reset();
  if (motion.matches) {
    document.addEventListener("pointermove", reflect, { passive: true });
    document.addEventListener("pointerleave", reset);
    document.addEventListener("pointerdown", burst, { passive: true });
  } else {
    document.removeEventListener("pointermove", reflect);
    document.removeEventListener("pointerleave", reset);
    document.removeEventListener("pointerdown", burst);
  }
}
motion.addEventListener("change", update);
update();

export {};

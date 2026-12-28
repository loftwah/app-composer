import {
  brandPreviewSizes,
  brandPreviewPath,
} from "../lib/admin-brand-contract";
import {
  elements,
  point,
  regions,
  type ReviewNote,
} from "../lib/brand-preview-review";

// Read geometry only, and only for an exact private preview opened by this gesture.
export function pickInPreview(
  note: ReviewNote,
  revision: number,
  build: string,
  finish: (value: ReviewNote | null, message: string) => void,
) {
  const { width, height } = brandPreviewSizes[note.viewport];
  const href = new URL(
    brandPreviewPath(note.screen, revision) + "&pick=1",
    location.origin,
  ).href;
  const child = window.open(
    href,
    "_blank",
    `popup=yes,width=${width},height=${height}`,
  );
  if (!child) {
    finish(null, "The preview window was blocked. Choose a region below.");
    return;
  }
  child.opener = null;
  let doc: Document | undefined;
  let done = false;
  let attempts = 0;
  const block = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const blocked = [
    "pointerdown",
    "mousedown",
    "auxclick",
    "submit",
    "contextmenu",
    "beforeinput",
  ];
  const stop = () => {
    if (done) return;
    done = true;
    try {
      if (!child.closed && child.location.href === href) {
        child.document.body.inert = true;
        child.close();
      }
    } catch {
      /* Never access a different origin. */
    }
    clearInterval(timer);
    doc?.removeEventListener("click", pick, true);
    for (const event of blocked) doc?.removeEventListener(event, block, true);
    doc?.removeEventListener("keydown", escape, true);
  };
  function fail(message: string) {
    stop();
    finish(null, message);
  }
  function escape(event: KeyboardEvent) {
    if (
      !["PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End"].includes(
        event.key,
      )
    )
      block(event);
    if (event.key === "Escape")
      fail("Selection cancelled. Your notes are intact.");
  }
  const exact = () =>
    child.location.href === href &&
    child.innerWidth === width &&
    child.innerHeight === height &&
    child.document === doc &&
    doc.body.hasAttribute("data-brand-selecting") &&
    doc.querySelector(".composer-brand-preview") &&
    doc.querySelector(
      `link[data-composer-brand-version="${revision}"][data-composer-build="${build}"]`,
    );
  function pick(event: MouseEvent) {
    event.preventDefault();
    event.stopImmediatePropagation();
    try {
      if (!exact())
        return fail(
          "Preview changed. Reopen the saved screen or choose a region.",
        );
      const target = event.target as HTMLElement;
      const tag = target?.localName;
      if (
        target.getRootNode() !== doc ||
        target.shadowRoot ||
        event.composedPath()[0] !== target ||
        !elements.includes(tag as (typeof elements)[number])
      )
        return fail("This element is unsupported. Choose its region instead.");
      const box = target.getBoundingClientRect();
      const fraction = (n: number, total: number) =>
        Math.round(10000 * Math.min(1, Math.max(0, n / total)));
      const result = point.parse({
        element: tag,
        left: fraction(box.left, width),
        right: fraction(box.right, width),
        top: fraction(box.top, height),
        bottom: fraction(box.bottom, height),
        scrollX: Math.round(child!.scrollX),
        scrollY: Math.round(child!.scrollY),
      });
      const region =
        regions[
          Math.floor(((result.left + result.right) * 3) / 20000) +
            3 * Math.floor(((result.top + result.bottom) * 3) / 20000)
        ];
      const scheme = child!.getComputedStyle(doc!.documentElement).colorScheme;
      const theme =
        scheme === "light" || scheme === "dark" ? scheme : "unspecified";
      stop();
      window.focus();
      finish(
        { ...note, region, theme, point: result },
        "Element selected. Describe the change.",
      );
    } catch {
      fail("Could not confirm the element. Use a region instead.");
    }
  }
  const timer = window.setInterval(() => {
    if (done) return;
    try {
      if (child.closed || ++attempts > 600)
        return fail(
          "Preview closed or timed out. Choose a region or try again.",
        );
      if (!doc) {
        if (
          child.location.href === "about:blank" ||
          child.document.readyState !== "complete"
        )
          return;
        if (
          child.location.href === href &&
          child.document.body.hasAttribute("data-brand-selecting") &&
          !child.document.querySelector('h1,[role="heading"]')
        )
          return;
        doc = child.document;
        if (!exact())
          return fail(
            `Could not confirm the saved ${width} × ${height} screen. Use a region instead.`,
          );
        doc.addEventListener("click", pick, true);
        doc.addEventListener("keydown", escape, true);
        for (const event of blocked) doc.addEventListener(event, block, true);
        doc.querySelector(".composer-brand-preview")!.textContent =
          "Select one visible element. Escape cancels. This preview is read only.";
        doc.body.inert = false;
        child.focus();
      } else if (!exact())
        fail("Preview changed. Reopen the saved screen or choose a region.");
    } catch {
      fail("This window is unavailable. Choose a region instead.");
    }
  }, 120);
  return stop;
}

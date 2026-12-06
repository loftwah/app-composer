import type { MouseEvent } from "react";

export function rememberDecisionLink(event: MouseEvent<HTMLAnchorElement>) {
  if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  window.history.replaceState({ ...window.history.state, decisionReturnFocus: event.currentTarget.href }, "");
}

export function restoreDecisionLink(section: HTMLElement, focusHeading = false) {
  let frame = 0;
  function restore() {
    const href = window.history.state?.decisionReturnFocus;
    if (!href && !focusHeading) return;
    if (href) window.history.replaceState({ ...window.history.state, decisionReturnFocus: null }, "");
    if (document.activeElement !== document.body) return;
    const link = [...section.querySelectorAll<HTMLAnchorElement>("a[data-decision-return]")]
      .find((candidate) => candidate.href === href);
    (link ?? section.querySelector<HTMLElement>("[data-decision-heading]"))?.focus({ preventScroll: true });
  }
  function afterPageShown() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(restore); });
  }
  window.addEventListener("pageshow", afterPageShown);
  afterPageShown();
  return () => {
    window.removeEventListener("pageshow", afterPageShown);
    cancelAnimationFrame(frame);
  };
}

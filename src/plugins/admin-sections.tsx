import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight } from "lucide-react";

type Section = {
  label: HTMLElement;
  name: string;
  count: number;
  current: boolean;
  folders: string;
};

function Disclosure({ section }: { section: Section }) {
  const [open, setOpen] = useState(false);
  const { name, count, current } = section;
  const Icon = open ? ChevronDown : ChevronRight;
  const title = current
    ? "Other sections"
    : name === "Plugins" && section.folders
      ? "Workspace tools"
      : name;
  return (
    <button
      type="button"
      className="af-section"
      aria-expanded={open}
      aria-label={title}
      aria-description={section.folders || undefined}
      onClick={() => setOpen(!open)}
    >
      <Icon size={16} aria-hidden="true" />
      <span className="af-section-name">
        {title}
        {!open && section.folders && <small>{section.folders}</small>}
      </span>
      <span aria-hidden="true">{count}</span>
    </button>
  );
}

// Keep EmDash's links, access filters, folder preferences and current section.
// If the host markup changes, the native menu remains available as supplied.
export function AdminSections() {
  const [sections, setSections] = useState<Section[]>([]);
  useLayoutEffect(() => {
    const initial = document.querySelector(".emdash-sidebar");
    const shell = initial?.parentElement;
    if (!shell) return;
    function collect() {
      const sidebar = shell!.querySelector(":scope > .emdash-sidebar");
      if (!sidebar) {
        setSections([]);
        return;
      }
      const next: Section[] = [];
      for (const label of sidebar.querySelectorAll<HTMLElement>(
        '[data-sidebar="group-label"]',
      )) {
        const menu = label.nextElementSibling;
        const name = label.firstElementChild?.textContent?.trim();
        if (!name || !menu?.matches('[data-sidebar="menu"]')) continue;
        const entries = Array.from(menu.children);
        const active = entries.filter((item) =>
          item.querySelector('[aria-current="page"], [data-active="true"]'),
        );
        const other = entries.filter((item) => !active.includes(item));
        if (other.length < 2) continue;
        next.push({
          label,
          name,
          count: other.length,
          current: active.length > 0,
          folders: other
            .map((item) =>
              item.querySelector("button[aria-expanded]")?.textContent?.trim(),
            )
            .filter(Boolean)
            .slice(0, 4)
            .join(" · "),
        });
      }
      setSections(next);
    }
    const observer = new MutationObserver((records) => {
      // Kumo replaces the desktop aside with a nav at its mobile breakpoint.
      // Rebind the portals to the new group labels without observing page content.
      if (records.some((record) => record.target === shell)) {
        watch();
        return;
      }
      if (
        records.some(
          (record) =>
            record.type === "attributes" ||
            (record.target as Element).matches(
              '[data-sidebar="group"], [data-sidebar="menu"], [data-sidebar="content"]',
            ),
        )
      )
        collect();
    });
    function watch() {
      observer.disconnect();
      observer.observe(shell!, { childList: true });
      const sidebar = shell!.querySelector(":scope > .emdash-sidebar");
      if (sidebar)
        observer.observe(sidebar, {
          childList: true,
          subtree: true,
          attributeFilter: ["aria-current", "data-active"],
        });
      collect();
    }
    watch();
    return () => observer.disconnect();
  }, []);
  return sections.map((section) =>
    createPortal(<Disclosure section={section} />, section.label, section.name),
  );
}

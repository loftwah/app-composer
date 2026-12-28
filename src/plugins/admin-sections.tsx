import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight } from "lucide-react";

type Section = {
  label: HTMLElement;
  name: string;
  count: number;
  current: boolean;
};

function Disclosure({ section }: { section: Section }) {
  const [open, setOpen] = useState(false);
  const { name, count, current } = section;
  const Icon = open ? ChevronDown : ChevronRight;
  return (
    <button
      type="button"
      className="af-section"
      aria-expanded={open}
      onClick={() => setOpen(!open)}
    >
      <Icon size={16} aria-hidden="true" />
      {current ? "Other sections" : name}
      <span aria-hidden="true">{count}</span>
    </button>
  );
}

// Keep EmDash's links, access filters, folder preferences and current section.
// If the host markup changes, the native menu remains available as supplied.
export function AdminSections() {
  const [sections, setSections] = useState<Section[]>([]);
  useLayoutEffect(() => {
    const sidebar = document.querySelector(".emdash-sidebar");
    if (!sidebar) return;
    function collect() {
      const next: Section[] = [];
      for (const label of sidebar!.querySelectorAll<HTMLElement>(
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
        });
      }
      setSections(next);
    }
    collect();
    const observer = new MutationObserver((records) => {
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
    observer.observe(sidebar, {
      childList: true,
      subtree: true,
      attributeFilter: ["aria-current", "data-active"],
    });
    return () => observer.disconnect();
  }, []);
  return sections.map((section) =>
    createPortal(<Disclosure section={section} />, section.label, section.name),
  );
}

import { AdminFinder } from "./admin-finder";
import { useEffect, useRef } from "react";
import { Boxes, Inbox, ListChecks, Images, Layers, ArrowRight } from "lucide-react";
import build from "../lib/build.json";
import { bindControlMaterial } from "../browser/control-material";
import { adminTime } from "../lib/admin-time";
import { ownerFocusStatus, useComposerPriorities } from "../lib/composer-priority-client";
import {
  commandCentreUrl,
  composerPrioritiesUrl,
  composerProjectRepository,
} from "../lib/composer-priority-decision";
import type { ComposerPriorityStatus } from "../lib/composer-priorities.ts";
import "./activity-journal.css";

const destinations = [
  ["Projects", commandCentreUrl(composerProjectRepository, "map"), Boxes],
  ["Inbox", "/_emdash/admin/plugins/composer-stacks/enquiries", Inbox],
  ["Decisions", composerPrioritiesUrl, ListChecks],
  ["Media", "/_emdash/admin/media", Images],
] as const;

export function WorkspaceShortcuts() {
  const navigation = useRef<HTMLElement>(null);
  const solid = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (navigation.current && solid.current) {
      return bindControlMaterial(navigation.current, solid.current);
    }
  }, []);

  return (
    <nav className="composer-workspace-links composer-control-material" aria-label="Composer workspace" ref={navigation}>
      {destinations.map(([label, href, Icon]) => (
        <a key={label} href={href} data-workspace-link={label}>
          <Icon aria-hidden="true" size={22} />
          {label}
        </a>
      ))}
      <button type="button" className="workspace-solid" aria-label="Solid controls" ref={solid} hidden>
        <Layers aria-hidden="true" size={18} />
        Solid
      </button>
    </nav>
  );
}

const journalReturnKey = "composer:activity-journal-return";

export function ActivityJournal() {
  const { data: focus } = useComposerPriorities<ComposerPriorityStatus>(true);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    function restoreLink() {
      try {
        const href = sessionStorage.getItem(journalReturnKey);
        if (!href || !list.current) return;
        const link = [...list.current.querySelectorAll("a")].find((anchor) => anchor.getAttribute("href") === href);
        if (!link) return;
        sessionStorage.removeItem(journalReturnKey);
        if (document.activeElement === document.body) link.focus();
      } catch {
        // The links still navigate when the browser cannot persist focus.
      }
    }
    if ((performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "back_forward") {
      restoreLink();
    }
    const restoreFromCache = (event: PageTransitionEvent) => {
      if (event.persisted) restoreLink();
    };
    window.addEventListener("pageshow", restoreFromCache);
    return () => window.removeEventListener("pageshow", restoreFromCache);
  }, [focus?.decisionUrl, focus?.savedAt]);

  const activity = [
    {
      href: "/build.json",
      title: <>Serving build <code>{build.commit.slice(0, 12)}</code></>,
      timestamp: build.sourceCommittedAt,
      datePrefix: "Source committed ",
    },
    ...(focus?.savedAt ? [{
      href: focus.decisionUrl,
      title: <>Focus decision · revision {focus.revision}</>,
      description: ownerFocusStatus(focus),
      timestamp: focus.savedAt,
      datePrefix: "Saved ",
    }] : []),
  ].sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp));

  return (
    <div className="composer-activity-journal">
      <AdminFinder />
      <a className="journal-home" href="/_emdash/admin/plugins/composer-stacks/overview">
        Workspace home <ArrowRight aria-hidden="true" size={18} />
      </a>
      <WorkspaceShortcuts />
      <ul role="list" aria-label="Current workspace activity" ref={list}>
        {activity.map((item) => (
          <li key={item.href}>
            <a
              href={item.href}
              onClick={(event) => {
                if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                try {
                  sessionStorage.setItem(journalReturnKey, item.href);
                } catch {
                  // Browser storage is optional for navigation.
                }
              }}
            >
              {item.title}
            </a>
            {"description" in item && <p>{item.description}</p>}
            <p>{item.datePrefix}<time dateTime={item.timestamp}>{adminTime(item.timestamp)}</time></p>
          </li>
        ))}
      </ul>
    </div>
  );
}

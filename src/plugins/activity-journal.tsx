import build from "../lib/build.json";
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
  ["Projects", commandCentreUrl(composerProjectRepository, "understanding")],
  ["Inbox", "/_emdash/admin/plugins/composer-stacks/enquiries"],
  ["Decisions", composerPrioritiesUrl],
  ["Media", "/_emdash/admin/media"],
] as const;

export function WorkspaceShortcuts() {
  return (
    <nav className="composer-workspace-links" aria-label="Composer workspace">
      {destinations.map(([label, href]) => <a key={label} href={href}>{label}</a>)}
    </nav>
  );
}

export function ActivityJournal() {
  const { data: focus } = useComposerPriorities<ComposerPriorityStatus>(true);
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
      <WorkspaceShortcuts />
      <ul role="list" aria-label="Current workspace activity">
        {activity.map((item) => (
          <li key={item.href}>
            <a href={item.href}>{item.title}</a>
            {"description" in item && <p>{item.description}</p>}
            <p>{item.datePrefix}<time dateTime={item.timestamp}>{adminTime(item.timestamp)}</time></p>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Search only the destinations supplied by the current shell. Never restore
// record URLs, search text, workspace IDs or an old permission set from history.
const tasks: Record<string, string> = {
  "Workspace home": "attention health problems overview status alerts",
  "Command centre": "project map repo github issues releases",
  "Creator stacks": "publish create page compose guestbook draft",
  Decisions: "priorities focus approve pending review",
  "Workspace maintenance": "guestbook connection check recovery export backup",
  "App resources": "guestbook invitation settings configuration drift",
  "Delivery runs": "deploy build release failed rollback production",
  "Workspace access": "team roles permissions invite members",
  Connections: "integrations credentials providers accounts",
  "Incident Desk": "broken failures outage errors",
  "Writing Desk": "write edit drafts articles captions",
  "Brand Studio": "logo colours colors appearance theme",
  "Share calendar": "schedule posts social publish",
  "Share connections": "social accounts channels",
  "Share artwork": "covers images gallery",
  "Images & video": "media studio edit trim clips",
  "Manage mini-apps": "install apps library catalogue",
  "Project analytics": "traffic visits visitors reports",
  "Workspace outcomes": "analytics reports metrics results",
  "Agent proposals": "agent review approve pending requests",
  "Plugin Trust Centre": "plugins audit security permissions",
  Inbox: "enquiries inquiries messages briefs",
  "Audience inbox": "messages responses feedback",
};

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function matchPages(pages: string[][], query: string) {
  const term = normalize(query);
  if (!term) return pages;
  const words = term.split(" ");
  return pages
    .flatMap((page) => {
      const label = normalize(page[0]);
      const corpus = label + " " + (tasks[page[0]] ?? "");
      if (!words.every((word) => corpus.includes(word))) return [];
      return [
        {
          page,
          rank:
            label === term
              ? 0
              : label.startsWith(term)
                ? 1
                : label.includes(term)
                  ? 2
                  : 3,
        },
      ];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ page }) => page);
}

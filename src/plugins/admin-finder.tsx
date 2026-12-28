import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { ArrowUpRight, Search, Plug, Star, X } from "lucide-react";
import { createPortal } from "react-dom";
import { AdminSections } from "./admin-sections";
import { matchPages } from "../lib/admin-page-search";
import "./admin-finder.css";

const publicPages = [
  ["Share gallery", "/share"],
  ["Share videos", "/share?view=films"],
  ["Spin wheels", "https://spin.loftwah.com/"],
  ["Spin slots", "https://spin.loftwah.com/?display=slots"],
  ["MCP guide", "/activity/portfolio/room/agents"],
];
const favouritesKey = "maestro:admin-pins:1";
function readPins(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(favouritesKey) ?? "[]");
    return Array.isArray(value)
      ? value.filter((item) => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function readRecent(pages: string[][]): string[] {
  try {
    const key = "composer:recent-admin:1";
    const paths = pages
      .map(([, href]) => href)
      .filter((href) => /^\/_emdash\/admin\/[a-z0-9/-]*$/i.test(href));
    const recent = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    const previous = Array.isArray(recent)
      ? recent
          .filter((path) => paths.includes(path) && path !== location.pathname)
          .slice(0, 3)
      : [];
    if (paths.includes(location.pathname))
      sessionStorage.setItem(
        key,
        JSON.stringify([location.pathname, ...previous]),
      );
    return previous;
  } catch {
    return [];
  }
}

function navigation() {
  const links = new Map<string, string>();
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    ".emdash-sidebar li a[href]",
  )) {
    if (
      link.origin !== location.origin ||
      !link.pathname.startsWith("/_emdash/admin/")
    )
      continue;
    const label = link.textContent?.trim();
    if (label) links.set(link.pathname + link.search, label);
  }
  if (!links.size) {
    links.set("/_emdash/admin/", "Dashboard");
    for (const link of document.querySelectorAll<HTMLAnchorElement>(
      "a[data-workspace-link]",
    )) {
      if (link.origin === location.origin)
        links.set(link.pathname + link.search, link.textContent?.trim() ?? "");
    }
  }
  return [...links].map(([href, label]) => [label, href]);
}

function Endpoint({ url, name }: { url: string; name: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Copied");
    } catch {
      setMessage("Select the address above to copy it.");
    }
  }
  return (
    <>
      <code>{url}</code>
      <button type="button" onClick={copy}>
        Copy {name} URL
      </button>
      <span role="status">{message}</span>
    </>
  );
}

function AgentTools() {
  const [tools, setTools] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const endpoint = location.origin + "/api/signal-room/mcp";
  async function check() {
    setBusy(true);
    setTools([]);
    setMessage("Checking public tools…");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          Accept: "application/json, text/event-stream",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/list",
          params: {},
        }),
      });
      if (!response.ok) throw new Error();
      const body = await response.text();
      const data =
        body
          .split(/\r?\n/)
          .find((line) => line.startsWith("data:"))
          ?.slice(5) ?? body;
      const names = JSON.parse(data).result.tools.map(
        (tool: { name: string }) => tool.name,
      );
      setTools(names);
      setMessage(names.length + " public tools available");
    } catch {
      setMessage("Couldn’t read the public tool list. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="af-tools">
      <strong>Public MCP</strong>
      <p>Search Share and Spin or read project activity. No token needed.</p>
      <Endpoint url={endpoint} name="public MCP" />
      <button type="button" disabled={busy} onClick={check}>
        Check public tools
      </button>
      <span role="status">{message}</span>
      <ul>
        {tools.map((tool) => (
          <li key={tool}>
            <code>{tool}</code>
          </li>
        ))}
      </ul>
      <strong>EmDash MCP</strong>
      <p>
        Workspace tools require Cloudflare Access and a scoped EmDash token.
      </p>
      <Endpoint url={location.origin + "/_emdash/api/mcp"} name="EmDash MCP" />
      <a href="https://github.com/loftwah/app-composer/blob/main/docs/agent-connect.md">
        Set up workspace access ↗
      </a>
    </section>
  );
}

export function AdminFinder() {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [pages, setPages] = useState<string[][]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [header, setHeader] = useState<HTMLElement | null>(null);
  // Direct plugin visits can mount the shell and page in one React commit.
  // Resolve the breadcrumbs slot after commit, with inline controls as fallback.
  useLayoutEffect(() => {
    setHeader(
      document.querySelector<HTMLElement>(
        "#admin-root header.sticky:has(> [data-sidebar=trigger]) > .flex-1",
      ),
    );
    const items = navigation();
    setPages(items);
    setRecent(readRecent(items));
  }, []);
  const [pins, setPins] = useState(readPins);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("All");
  const [agents, setAgents] = useState(false);
  function open(mcp = false) {
    const items = navigation();
    setPages(items);
    setRecent(readRecent(items));
    setPins(readPins());
    setAgents(mcp);
    setScope("All");
    setQuery("");
    dialog.current?.showModal();
  }
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.key !== "/" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        document.querySelector(
          'dialog[open], [role="dialog"][aria-modal="true"]',
        ) ||
        (event.target as Element)?.closest(
          'input, textarea, select, [contenteditable], [role="textbox"]',
        )
      )
        return;
      event.preventDefault();
      open();
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (dialog.current?.open && !agents) search.current?.focus();
  }, [pages, agents]);
  const all = [...pages, ...publicPages];
  const matching = matchPages(all, query);
  const scopes = {
    All: matching,
    Workspace: matching.filter((item) => pages.includes(item)),
    Public: matching.filter((item) => publicPages.includes(item)),
  };
  const results = scopes[scope as keyof typeof scopes];
  const unpinned = results.filter(([, href]) => !pins.includes(href));
  const recentItems = recent.flatMap((path) =>
    unpinned.filter(([, href]) => href === path),
  );
  const admin = unpinned.filter(
    (item) => pages.includes(item) && !recentItems.includes(item),
  );
  const groups: [string, string[][]][] = query.trim()
    ? [["Matches", results]]
    : [
        [
          "Pinned on this device",
          results.filter(([, href]) => pins.includes(href)),
        ],
        ["Recent in this tab", recentItems],
        [
          "Composer",
          admin.filter(([, href]) =>
            href.startsWith("/_emdash/admin/plugins/"),
          ),
        ],
        [
          "EmDash",
          admin.filter(
            ([, href]) => !href.startsWith("/_emdash/admin/plugins/"),
          ),
        ],
        ["Public", unpinned.filter((item) => publicPages.includes(item))],
      ];
  function move(event: ReactKeyboardEvent) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const links = Array.from(
      dialog.current?.querySelectorAll<HTMLAnchorElement>(".af-item a") ?? [],
    );
    if (!links.length) return;
    event.preventDefault();
    const index = links.indexOf(event.target as HTMLAnchorElement);
    const next = index + (event.key === "ArrowDown" ? 1 : -1);
    if (index < 0 && next < 0) links.at(-1)?.focus();
    else (links[next] ?? search.current)?.focus();
  }
  const finder = (
    <div className="admin-finder">
      <button
        type="button"
        aria-label="Find a page"
        aria-haspopup="dialog"
        onClick={() => open()}
      >
        <Search size={17} />
        <span>Find a page</span> <kbd>/</kbd>
      </button>
      <button type="button" aria-haspopup="dialog" onClick={() => open(true)}>
        <Plug size={17} />
        MCP
      </button>
      {pins.length > 0 && (
        <nav aria-label="Pinned pages">
          {all
            .filter(([, href]) => pins.includes(href))
            .map(([label, href]) => (
              <a href={href} key={href}>
                {label}
              </a>
            ))}
        </nav>
      )}
      <dialog ref={dialog} aria-label="Workspace navigation">
        <header>
          <button
            type="button"
            aria-pressed={!agents}
            onClick={() => setAgents(false)}
          >
            Pages
          </button>
          <button
            type="button"
            aria-pressed={agents}
            onClick={() => setAgents(true)}
          >
            MCP
          </button>
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </header>
        {agents ? (
          <AgentTools />
        ) : (
          <>
            <input
              type="search"
              ref={search}
              value={query}
              aria-label="Find a page"
              placeholder="Try project map, publish or traffic"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Escape" && query) {
                  event.preventDefault();
                  setQuery("");
                  return;
                }
                const first = dialog.current?.querySelector("a");
                if (event.key === "Enter") first?.click();
                move(event);
              }}
            />
            <div className="af-scopes" role="group" aria-label="Search in">
              {Object.entries(scopes).map(([name, items]) => (
                <button
                  type="button"
                  key={name}
                  aria-pressed={scope === name}
                  onClick={() => setScope(name)}
                >
                  {name} <span>{items.length}</span>
                </button>
              ))}
            </div>
            <div className="af-results" key={scope + query}>
              {!results.length && (
                <p role="status">
                  {matching.length
                    ? "Try All to see matches elsewhere."
                    : "No pages found. Try a shorter name."}
                </p>
              )}
              {groups.map(
                ([name, items]) =>
                  items.length > 0 && (
                    <section key={name}>
                      <strong>{name}</strong>
                      {items.map(([label, href]) => {
                        const pinned = pins.includes(href);
                        return (
                          <div className="af-item" key={href}>
                            <a href={href} onKeyDown={move}>
                              {label}
                              {publicPages.some((page) => page[1] === href) && (
                                <ArrowUpRight size={16} />
                              )}
                            </a>
                            <button
                              type="button"
                              aria-pressed={pinned}
                              aria-label={"Pin " + label}
                              title={(pinned ? "Unpin " : "Pin ") + label}
                              onClick={() => {
                                const next = pinned
                                  ? pins.filter((item) => item !== href)
                                  : [...pins, href];
                                setPins(next);
                                search.current?.focus();
                                try {
                                  localStorage.setItem(
                                    favouritesKey,
                                    JSON.stringify(next),
                                  );
                                } catch {
                                  return;
                                }
                              }}
                            >
                              <Star
                                size={17}
                                fill={pinned ? "currentColor" : "none"}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </section>
                  ),
              )}
            </div>
          </>
        )}
      </dialog>
    </div>
  );
  return (
    <>
      <AdminSections />
      {header ? createPortal(finder, header) : finder}
    </>
  );
}

export function withFinder(pages: Record<string, ComponentType>) {
  return Object.fromEntries(
    Object.entries(pages).map(([path, Page]) => [
      path,
      function WorkspacePage() {
        return (
          <>
            <AdminFinder />
            <Page />
          </>
        );
      },
    ]),
  );
}

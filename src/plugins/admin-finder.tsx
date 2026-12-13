import { useEffect, useRef, useState, type ComponentType } from "react";
import { ArrowUpRight, Search, Plug, Star, X } from "lucide-react";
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

function navigation() {
  const links = new Map<string, string>();
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    'aside[aria-label="Admin navigation"] li a[href]',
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
  const [pins, setPins] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [agents, setAgents] = useState(false);
  function open(mcp = false) {
    setPages(navigation());
    setPins(readPins());
    setAgents(mcp);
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
  const results = all.filter(([label]) =>
    query
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((word) => label.toLowerCase().includes(word)),
  );
  const groups: [string, string[][]][] = [
    [
      "Pinned on this device",
      results.filter(([, href]) => pins.includes(href)),
    ],
    [
      "Administration",
      results.filter((item) => pages.includes(item) && !pins.includes(item[1])),
    ],
    [
      "Public",
      results.filter(
        (item) => publicPages.includes(item) && !pins.includes(item[1]),
      ),
    ],
  ];
  return (
    <div className="admin-finder">
      <button type="button" aria-haspopup="dialog" onClick={() => open()}>
        <Search size={17} />
        Find a page <kbd>/</kbd>
      </button>
      <button type="button" aria-haspopup="dialog" onClick={() => open(true)}>
        <Plug size={17} />
        MCP
      </button>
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
              placeholder="Search admin, Share or Spin"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                const first = dialog.current?.querySelector("a");
                if (event.key === "Enter") first?.click();
                if (event.key === "ArrowDown") first?.focus();
              }}
            />
            <div className="af-results" key={query}>
              {!results.length && (
                <p role="status">No pages found. Try a shorter name.</p>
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
                            <a href={href}>
                              {label}
                              {publicPages.some((page) => page[1] === href) && (
                                <ArrowUpRight size={16} />
                              )}
                            </a>
                            <button
                              type="button"
                              aria-pressed={pinned}
                              aria-label={"Pin " + label}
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

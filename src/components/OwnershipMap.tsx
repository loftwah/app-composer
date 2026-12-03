import { useState } from "react";
import "./ownership-map.css";

const systems = [
  {
    id: "maestro", name: "Maestro", connection: "Coordinates the work",
    owns: "Creator workspaces, composition drafts and decisions.",
    handoff: "The Command centre reads source and release evidence. The project keeps its own code, runtime and permissions.",
    links: [["Project directory", "/projects"], ["Project Map", "/_emdash/admin/plugins/composer-stacks/command-centre?view=map"]],
  },
  {
    id: "github", name: "GitHub", connection: "Source and work",
    owns: "Repositories, issues, pull requests and source history.",
    handoff: "Project Map reads approved repository evidence. A handoff points to the exact issue and uses the agent’s existing GitHub access.",
    links: [["Maestro repository", "https://github.com/loftwah/app-composer"], ["Project Map guide", "https://github.com/loftwah/app-composer/blob/main/docs/project-map.md"]],
  },
  {
    id: "cloudflare", name: "Cloudflare", connection: "Runtime and storage",
    owns: "The selected account holds its deployments, data bindings and infrastructure access.",
    handoff: "A project can run independently of Maestro. The publisher verifies the serving revision on the intended Worker and route.",
    links: [["Deployment and costs", "/cloudflare"], ["Release evidence", "/release"]],
  },
  {
    id: "agents", name: "Your agent", connection: "Work and handoff",
    owns: "The agent operates in its own environment under the access you grant it.",
    handoff: "Get Ready prepares a brief. The scoped MCP interface exposes specific operations and recorded results.",
    links: [["Get Ready", "/ready"], ["Agent connection guide", "https://github.com/loftwah/app-composer/blob/main/docs/agent-connect.md"]],
  },
  {
    id: "studio", name: "Media Studio", connection: "Assets and publication",
    owns: "Media, versions, jobs, review and publication in the Studio workspace.",
    handoff: "Maestro opens Studio through its existing sign-in path. Studio resolves access for its own media and agent operations.",
    links: [["Open Media Studio", "https://media.loftwah.com/"], ["Workflow evidence", "/media-studio#evidence"]],
  },
  {
    id: "fungi", name: "Fungi & Oyster", connection: "Independent creative tools",
    owns: "The Fungi project owns its upstream tools. The selected Oyster installation holds its own app records.",
    handoff: "In the recorded Prints trial, an authorised Oyster session produced and retained the original. Prints Desktop could export the same bytes.",
    links: [["Upstream guide", "https://docs.fungi.computer/ecosystem"], ["Verify a Prints receipt", "https://prints.loftwah.com/make#proof"]],
  },
  {
    id: "apps", name: "Independent apps", connection: "App-owned data and usage",
    owns: "Each app owns its source, runtime data, release and measurement. Guestbook owns current contribution eligibility.",
    handoff: "Maestro mounts selected app versions and reads public aggregates. Signal Room keeps each project’s measurements in its own channel.",
    links: [["Browse the projects", "/projects"], ["Open Signal Room", "/activity/portfolio/room"]],
  },
] as const;

export function OwnershipMap() {
  const [selection, select] = useState<(typeof systems)[number]["id"]>("maestro");
  const selected = systems.find(({ id }) => id === selection)!;
  return (
    <div className="ownership-map">
      <div className="ownership-spokes" role="group" aria-label="Connected systems">
        {systems.map(({ id, name, connection }) => (
          <button key={id} type="button" data-node={id} aria-pressed={id === selection} onClick={() => select(id)}>
            <span>{connection}</span>
            <strong>{name}</strong>
          </button>
        ))}
      </div>
      <section className="ownership-reading" aria-label={selected.name + " ownership"} aria-live="polite">
        <h3>{selected.name}</h3>
        <dl>
          <div><dt>Who holds the records</dt><dd>{selected.owns}</dd></div>
          <div><dt>How it connects</dt><dd>{selected.handoff}</dd></div>
        </dl>
        <div className="ownership-links">
          {selected.links.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
        </div>
      </section>
    </div>
  );
}

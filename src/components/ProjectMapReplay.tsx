import { useState } from "react";
import { CopyProjectBrief, ProjectMap, type MapStation } from "./ProjectMap";

const repo = "https://github.com/loftwah/app-composer";
const revision = "cbdf2a0c384c265948c398d43be50c82c3f1554d";
const replayBrief = [
  "# Trace a published Maestro change",
  "",
  "Use these public links for a read-only review of how Maestro connects release receipts to the code serving production.",
  "",
  `- [Issue #1596](${repo}/issues/1596)`,
  `- [Merged PR #1746](${repo}/pull/1746)`,
  `- [Recorded merge source](${repo}/commit/${revision})`,
  "- [Current serving build](https://composer.loftwah.com/build.json)",
  "",
  "Report what changed, which revision is serving at the time of your check, and which source supports each claim. Keep the recorded merge and current serving revision distinct.",
].join("\n");

export function ProjectMapReplay({ initialStation = "work" }: { initialStation?: MapStation }) {
  const [station, setStation] = useState<MapStation>(initialStation);
  return (
    <ProjectMap station={station} onStation={setStation} signals={{
      work: { label: "Issue #1596" },
      review: { label: "PR #1746" },
      live: { label: "Source recorded" },
      handoff: { label: "What to do next" },
    }}>
      {station === "work" && (
        <>
          <h3>What actually changed in production?</h3>
          <p>When a project has several release receipts, the serving revision can get lost in the history. Issue #1596 tracks making project evidence easier to understand.</p>
          <div className="project-map-actions">
            <button type="button" onClick={() => setStation("review")}>Inspect the change</button>
            <a href={repo + "/issues/1596"}>Read issue #1596</a>
          </div>
        </>
      )}
      {station === "review" && (
        <>
          <h3>Give each receipt a route back to production</h3>
          <p>PR #1746 marked the revision the live build reported and linked older receipts to an exact source comparison. It kept the serving state unknown when the live build could not be read.</p>
          <div className="project-map-actions">
            <button type="button" onClick={() => setStation("live")}>Inspect the revision</button>
            <a href={repo + "/pull/1746"}>Read PR #1746 and its checks</a>
          </div>
        </>
      )}
      {station === "live" && (
        <>
          <h3>Follow the evidence to the source</h3>
          <p>The change merged as <code>{revision.slice(0, 12)}</code> on 3 December 2026. The current build is a separate observation.</p>
          <div className="project-map-actions">
            <a className="project-map-primary" href="/build.json">Inspect the current build</a>
            <a href={repo + "/commit/" + revision}>View merged source</a>
          </div>
        </>
      )}
      {station === "handoff" && (
        <>
          <h3>Pick up from the evidence</h3>
          <p>Copy or download this brief to ask your agent to check the public issue, merged change and current build.</p>
          <CopyProjectBrief brief={replayBrief} fileName="maestro-project-map-replay.md" />
          <div className="project-map-actions">
            <a href="https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/command-centre?view=map&station=handoff">Sign in to hand off your own issue</a>
            <a href="/docs#project-map">API and MCP guidance</a>
          </div>
        </>
      )}
    </ProjectMap>
  );
}

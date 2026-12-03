import { useState } from "react";
import { ProjectMap, type MapStation } from "./ProjectMap";

const repo = "https://github.com/loftwah/app-composer";
const revision = "cbdf2a0c384c265948c398d43be50c82c3f1554d";

export function ProjectMapReplay() {
  const [station, setStation] = useState<MapStation>("work");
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
          <p>Give your agent an issue to work from and use the linked source and receipts to inspect what happened. In your own workspace you can turn on rules that prepare a summary draft after publication or leave an item when a platform request needs attention.</p>
          <div className="project-map-actions">
            <a className="project-map-primary" href="https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/command-centre?view=map&station=handoff">Open Command centre</a>
            <a href="/docs#project-map">API and MCP guidance</a>
          </div>
        </>
      )}
    </ProjectMap>
  );
}

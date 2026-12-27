// Test-only harness for the native command-centre page. It transpiles the real
// page source with the repository's TypeScript, strips the CSS import, and
// renders the exported board with react-dom/server. No production module or
// fake source is shipped from here.
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = fileURLToPath(new URL("..", import.meta.url));

export async function loadCommandCentrePage(t) {
  mkdirSync(join(root, ".private"), { recursive: true });
  const directory = mkdtempSync(join(root, ".private/command-centre-ui-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const compile = (sourcePath, output) => {
    const source = readFileSync(join(root, sourcePath), "utf8")
      .replace(/^import "\.\.?\/[^"]+\.css";$/gm, "")
      .replace('from "./game-capture-panel"', 'from "./capture.mjs"')
      .replace('from "../components/OwnerFeedback"', 'from "./feedback.mjs"')
      .replace('from "../components/Explain"', 'from "./explain.mjs"')
      .replace(/^import \{ mapStations, type MapStation \} from "[^"]+";$/m, 'const mapStations = ["work", "review", "live", "handoff"];')
      .replace(/^import \{ ProjectMapPanel \} from "[^"]+";$/m, "const ProjectMapPanel = () => null;")
      .replace(/from "\.\.\/(lib|browser)\/([a-z-]+)(\.ts|\.mjs)?"/g, (_, folder, module, extension) =>
        `from ${JSON.stringify(pathToFileURL(join(root, `src/${folder}/${module}${extension ?? ".ts"}`)).href)}`,
      );
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    });
    writeFileSync(output, compiled.outputText);
  };
  const target = join(directory, "page.mjs");
  compile("src/plugins/game-capture-panel.tsx", join(directory, "capture.mjs"));
  compile("src/components/OwnerFeedback.tsx", join(directory, "feedback.mjs"));
  compile("src/components/Explain.tsx", join(directory, "explain.mjs"));
  compile("src/plugins/command-centre-page.tsx", target);
  return import(pathToFileURL(target).href);
}

export function renderBoard(board, report, requestedView = "pulse") {
  return renderToStaticMarkup(
    React.createElement(board, { report, requestedView, onViewChange() {} }),
  );
}

export function renderPicker(picker, selected) {
  return renderToStaticMarkup(
    React.createElement(picker, { selected, view: "map", onSelect() {} }),
  );
}

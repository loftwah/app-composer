import pkg from "../../lib/get-ready/package.json" with { type: "json" };

// Follow the same release lines as the downloadable local adapter.
export const readyNodeMinimums = pkg.engines.node.split(" || ").map(range => {
  const parts = /^>=(\d+)\.(\d+)\.(\d+) <(\d+)$/.exec(range);
  if (!parts || Number(parts[1]) + 1 !== Number(parts[4]))
    throw Error("Review the Get Ready Node version guidance.");
  return parts.slice(1, 4).join(".");
});
export const readyNodeLabel = "Node.js " + new Intl.ListFormat("en-AU", {
  type: "disjunction",
}).format(readyNodeMinimums.map(min => min + "+"));

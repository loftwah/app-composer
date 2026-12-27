// Woodhouse's redirect discards the query. Only rebuild these public filters
// from the visitor's own copy of the original bookmark.
export function woodhouseSearch(
  input: string,
  projects: string[],
  maxSearch: number,
) {
  const raw = input.trim();
  if (
    raw.length > 4096 ||
    !/^https:\/\/woodhouse\.loftwah\.com\/share\/?\?/.test(raw) ||
    /[\p{Cc}\\]/u.test(raw)
  )
    return null;
  const params = new URL(raw).searchParams;
  const searches = params.getAll("artQ");
  const ids = [...params.getAll("artProject"), ...params.getAll("project")];
  if (searches.length > 1 || ids.length > 1) return null;
  const query = searches[0]?.trim() ?? "";
  const project = ids[0] ?? "";
  if (!query && !project) return null;
  if (project && !projects.includes(project)) return null;
  if (query.length > maxSearch || /[\p{Cc}\p{Cf}\uFFFD]/u.test(query))
    return null;

  const filters = new URLSearchParams();
  if (query) filters.set("art", query);
  if (project) filters.set("project", project);
  if (params.get("analytics") === "off" || params.has("qa"))
    filters.set("analytics", "off");
  return { query, project, href: "/share?" + filters };
}

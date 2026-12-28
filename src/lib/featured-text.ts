// Only a live, source-owned public record may supply display text. No fallback copy.
type Selection = {
  provider: string;
  resource: string;
  origin: string;
  permalink: (id: string, revision: number) => string;
  include: (id: string, featured: boolean) => boolean;
};
export function featureableText(value: unknown, selection: Selection) {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const { id, revision, title, description, url } = row;
  if (
    row.contract !== 1 ||
    row.provider !== selection.provider ||
    row.resource !== selection.resource ||
    row.visibility !== "public" ||
    typeof id !== "string" ||
    !/^[a-z0-9-]{6,64}$/.test(id) ||
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    typeof title !== "string" ||
    title.length > 240 ||
    !title.trim() ||
    typeof description !== "string" ||
    description.length > 800 ||
    !description.trim() ||
    typeof url !== "string" ||
    !selection.include(id, row.featured === true)
  )
    return null;
  const path = selection.permalink(id, revision);
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    url !== selection.origin + path
  )
    return null;
  return { id, revision, title, description, path };
}
export async function currentTexts(
  input: URLSearchParams,
  origin: string,
  request = fetch,
) {
  const read = async (path: string) => {
    const response = await request(path, {
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    if (
      !response.ok ||
      !response.headers.get("content-type")?.startsWith("application/json")
    )
      throw Error();
    return response.json();
  };
  const room = input.get("room"),
    note = input.get("note");
  if (
    room !== null &&
    input.getAll("room").length === 1 &&
    note === null &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
      room,
    )
  ) {
    const view = await read("/api/questions/" + room);
    if (
      view.schema !== "questions/v1" ||
      view.resource !== room ||
      !Array.isArray(view.items) ||
      view.items.length > 40
    )
      throw Error();
    const selection: Selection = {
      provider: "questions",
      resource: room,
      origin,
      include: (_, featured) => featured,
      permalink: (id, revision) =>
        "/questions?room=" + room + "&item=" + id + "&revision=" + revision,
    };
    if (
      typeof view.config?.title !== "string" ||
      !view.config.title.trim() ||
      view.config.title.length > 100
    )
      throw Error();
    return {
      title: "Room · " + view.config.title,
      items: view.items
        .map((item: unknown) => featureableText(item, selection))
        .filter(Boolean),
    };
  }
  if (
    note &&
    input.getAll("note").length === 1 &&
    room === null &&
    /^note-[a-z0-9-]{1,59}$/.test(note)
  ) {
    const invitation = await read("/leave-a-message");
    const resource = "2056b6dd-bd53-4fe0-afeb-d2985cd417c4";
    if (
      !invitation.ok ||
      invitation.resource !== resource ||
      typeof invitation.collection !== "string" ||
      !new RegExp("^/guestbook/r/" + resource + "/c/[1-9][0-9]*/$").test(
        invitation.collection,
      )
    )
      throw Error();
    const item = await read(invitation.collection + "api/items/" + note);
    const entry = featureableText(item, {
      provider: "guestbook",
      resource,
      origin,
      include: (id) => id === note,
      permalink: (id) => invitation.collection + "item/" + id,
    });
    return {
      title: "Shared Guestbook note",
      items: entry && item.synthetic === false ? [entry] : [],
    };
  }
  throw Error();
}

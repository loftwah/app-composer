// One fictional, read-only bulletin with a revocable private field sheet.
export default {
  async fetch(request, { DB, MEDIA, OWNER, READER }) {
    const path = new URL(request.url).pathname;
    const credential = request.headers.get("authorization");
    const actor =
      credential === "Bearer " + OWNER
        ? "operator"
        : credential === "Bearer " + READER
          ? "reader"
          : null;
    if (path === "/old")
      return Response.redirect(new URL("/", request.url), 301);
    if (path === "/mark" || path === "/sheet") {
      if (
        path === "/sheet" &&
        !(await DB.prepare(
          "SELECT id FROM access WHERE id=? AND active=1 AND role='owner'",
        )
          .bind(actor)
          .first())
      )
        return new Response(null, { status: 403 });
      const object = await MEDIA.get(path.slice(1));
      return new Response(object.body, {
        headers: {
          "Content-Type": object.httpMetadata.contentType,
          "Cache-Control": "private, no-store",
        },
      });
    }
    if (path !== "/") return new Response(null, { status: 404 });
    if (request.method === "POST") {
      if (actor !== "operator") return new Response(null, { status: 403 });
      const { title, revision } = await request.json();
      if (typeof title !== "string" || !/^[a-zA-Z0-9 .]{1,80}$/.test(title))
        return new Response(null, { status: 400 });
      const change = await DB.prepare(
        "UPDATE walks SET title=?, revision=revision+1 WHERE id=1 AND revision=? AND frozen=0",
      )
        .bind(title, revision)
        .run();
      return new Response(null, { status: change.meta.changes ? 204 : 409 });
    }
    const record = await DB.prepare(
      "SELECT title,excerpt FROM walks WHERE id=1 AND removed=0",
    ).first();
    return Response.json(record);
  },
};

import type { D1Database } from "@cloudflare/workers-types";
import type { APIContext } from "astro";
import { z } from "zod";
import {
  reviewList,
  reviewSave,
  reviewHistory,
  reviewData,
} from "./brand-preview-review.ts";
import build from "./build.json" with { type: "json" };
import {
  adminBrandConfig,
  brandTarget,
  brandDefaults,
  adminBrandCss,
  approvedMark,
  approvedFavicon,
  brandBuildRevision,
  brandPreviewHandoff,
  brandPreviewPath,
  brandPreviewScreen,
  normaliseAdminBrandConfig,
  type AdminBrandConfig,
  type BrandTarget,
  type BrandSnapshot,
  type BrandVersion,
} from "./admin-brand-contract.ts";

export interface BrandRuntime {
  DB?: D1Database;
  PUBLIC_ORIGIN?: unknown;
  RESOURCE_ACCOUNT_ID?: unknown;
  RESOURCE_ENVIRONMENT?: unknown;
}
export interface BrandContext {
  user?: { id: string; role: number; disabled?: boolean };
  request: Request;
  input?: unknown;
}
const version = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const command = z.discriminatedUnion("action", [
  reviewList,
  reviewSave,
  z.object({ action: z.literal("read") }).strict(),
  z.strictObject({
    action: z.literal("preview-handoff"),
    revision: z
      .string()
      .regex(/^[1-9][0-9]*$/)
      .transform(Number)
      .pipe(version),
    build: brandBuildRevision,
    screen: brandPreviewScreen,
  }),
  z
    .object({
      action: z.literal("save"),
      expectedRevision: z.number().int().min(0),
      expectedBuild: brandBuildRevision.optional(),
      reviewId: z.uuidv4().optional(),
      config: adminBrandConfig,
    })
    .strict(),
  z
    .object({
      action: z.enum(["publish", "rollback"]),
      expectedRevision: z.number().int().min(0),
      targetVersion: version,
      target: brandTarget,
    })
    .strict(),
]);
interface Row {
  scope: string;
  revision: number;
  draft_json: string;
  published_version: number | null;
  operation_id: string;
}
interface VersionRow {
  version: number;
  config_json: string;
  event: BrandVersion["event"];
  actor_id: string;
  created_at: string;
}
class BrandError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
function selectedTarget(runtime: BrandRuntime): BrandTarget {
  return brandTarget.parse({
    account: runtime.RESOURCE_ACCOUNT_ID,
    app: "composer",
    environment: runtime.RESOURCE_ENVIRONMENT,
  });
}
const scopeOf = (target: BrandTarget) =>
  `${target.account}:composer:${target.environment}`;
function matches(config: AdminBrandConfig, target: BrandTarget) {
  if (JSON.stringify(config.target) !== JSON.stringify(target))
    throw new BrandError(
      "SCOPE",
      "This configuration belongs to a different account, app or environment.",
    );
  return config;
}
const parsedConfig = (text: string, target: BrandTarget) =>
  matches(normaliseAdminBrandConfig(JSON.parse(text)), target);
async function state(db: D1Database, target: BrandTarget) {
  return db
    .prepare("SELECT * FROM composer_admin_brands WHERE scope=?")
    .bind(scopeOf(target))
    .first<Row>();
}
async function storedVersion(
  db: D1Database,
  target: BrandTarget,
  selected: number,
) {
  return db
    .prepare(
      "SELECT * FROM composer_admin_brand_versions WHERE scope=? AND version=?",
    )
    .bind(scopeOf(target), selected)
    .first<VersionRow>();
}
async function previewConfig(
  db: D1Database,
  target: BrandTarget,
  selected: number,
) {
  const row = await storedVersion(db, target, selected);
  return row ? parsedConfig(row.config_json, target) : null;
}
async function snapshot(
  db: D1Database,
  target: BrandTarget,
): Promise<BrandSnapshot> {
  const current = await state(db, target);
  const rows = await db
    .prepare(
      "SELECT * FROM composer_admin_brand_versions WHERE scope=? ORDER BY version DESC LIMIT 25",
    )
    .bind(scopeOf(target))
    .all<VersionRow>();
  const publishedRow = current?.published_version
    ? await storedVersion(db, target, current.published_version)
    : null;
  if (
    current?.published_version &&
    (!publishedRow || publishedRow.event === "draft")
  )
    throw new BrandError(
      "UNAVAILABLE",
      "Published appearance could not be confirmed.",
    );
  return {
    ok: true,
    target,
    revision: current?.revision ?? 0,
    draft: current
      ? parsedConfig(current.draft_json, target)
      : brandDefaults(target),
    publishedVersion: current?.published_version ?? null,
    published: publishedRow
      ? parsedConfig(publishedRow.config_json, target)
      : null,
    history: rows.results.map((row) => ({
      version: row.version,
      event: row.event,
      config: parsedConfig(row.config_json, target),
      actor: row.actor_id,
      createdAt: row.created_at,
    })),
  };
}
function authorised(ctx: BrandContext, runtime: BrandRuntime, owner = true) {
  if (
    !ctx.user ||
    ctx.user.disabled ||
    (owner
      ? ctx.user.role !== 50
      : ![10, 20, 30, 40, 50].includes(ctx.user.role))
  )
    throw new BrandError(
      "FORBIDDEN",
      "Brand Studio requires an enabled EmDash administrator.",
    );
  if (
    !runtime.DB ||
    typeof runtime.PUBLIC_ORIGIN !== "string" ||
    new URL(ctx.request.url).origin !== runtime.PUBLIC_ORIGIN
  )
    throw new BrandError(
      "UNAVAILABLE",
      "Appearance is disconnected from this configured account and environment.",
    );
  return { db: runtime.DB, target: selectedTarget(runtime) };
}
export async function manageAdminBrand(
  ctx: BrandContext,
  runtime: BrandRuntime,
) {
  try {
    const { db, target } = authorised(ctx, runtime);
    const requestUrl = new URL(ctx.request.url);
    if (
      [...requestUrl.searchParams.keys()].some(
        (key) => requestUrl.searchParams.getAll(key).length !== 1,
      )
    )
      throw new BrandError("INVALID", "Choose each appearance operation once.");
    const input = command.parse(ctx.input);
    const actor = ctx.user!.id;
    const selectedScope = scopeOf(target);
    const owner =
      "EXISTS (SELECT 1 FROM users WHERE id=? AND role=50 AND disabled=0)";
    const reviewId = input.action === "save" ? input.reviewId : undefined;
    if (
      input.action === "preview-review" ||
      input.action === "preview-history" ||
      reviewId
    ) {
      if (
        !actor ||
        ctx.request.headers.has("Authorization") ||
        (ctx.request.headers.has("Origin") &&
          ctx.request.headers.get("Origin") !== requestUrl.origin) ||
        !(await db
          .prepare("SELECT 1 FROM users WHERE id=? AND role=50 AND disabled=0")
          .bind(actor)
          .first())
      )
        throw new BrandError(
          "FORBIDDEN",
          "Open preview notes as the signed-in administrator.",
        );
    }
    const reviewScope = [selectedScope, actor, requestUrl.origin];
    const history = async () => {
      const rows = await db
        .prepare(
          `SELECT payload, returned_version,created_at FROM composer_brand_preview_reviews
        WHERE scope=? AND actor_id=? AND origin=? AND ${owner}
        ORDER BY created_at DESC,rowid DESC LIMIT 25`,
        )
        .bind(...reviewScope, actor)
        .all<{
          payload: string;
          returned_version: number | null;
          created_at: string;
        }>();
      return reviewHistory.parse({
        ok: true,
        actor,
        reviews: rows.results.map((row) => ({
          ...reviewData.parse(JSON.parse(row.payload)),
          returned: row.returned_version,
          created: row.created_at,
        })),
      });
    };
    if (ctx.request.method === "GET") {
      if (input.action === "preview-history") return await history();
      if (input.action === "preview-handoff") {
        const current = await state(db, target);
        if (
          input.build !== build.commit ||
          input.revision !== current?.revision ||
          !(await previewConfig(db, target, input.revision))
        )
          throw new BrandError(
            "CONFLICT",
            "The saved preview or Composer build changed. Reload and review the current preview before copying.",
          );
        return brandPreviewHandoff.parse({
          ok: true,
          target,
          revision: input.revision,
          build: build.commit,
          screen: input.screen,
          preview: new URL(
            brandPreviewPath(input.screen, input.revision),
            requestUrl.origin,
          ).href,
        });
      }
      if (input.action !== "read")
        throw new BrandError(
          "INVALID",
          "Read the current appearance before making a change.",
        );
      return await snapshot(db, target);
    }
    if (
      ctx.request.method !== "POST" ||
      ctx.request.headers.get("Origin") !== runtime.PUBLIC_ORIGIN ||
      ctx.request.headers.get("X-EmDash-Request") !== "1"
    )
      throw new BrandError(
        "FORBIDDEN",
        "Save appearance from the signed-in administration form.",
      );
    if (input.action === "preview-review") {
      const { review } = input;
      if (
        input.actor !== actor ||
        review.origin !== requestUrl.origin ||
        scopeOf(review.target) !== selectedScope ||
        requestUrl.search
      )
        throw new BrandError(
          "FORBIDDEN",
          "This request belongs to another reviewer or project.",
        );
      const payload = JSON.stringify(review);
      const getReview = async (id: string) =>
        db
          .prepare(
            `SELECT payload FROM composer_brand_preview_reviews WHERE scope=? AND actor_id=? AND origin=? AND review_id=? AND ${owner}`,
          )
          .bind(...reviewScope, id, actor)
          .first<{ payload: string }>();
      const existing = await getReview(review.id);
      if (existing?.payload === payload) return await history();
      if (
        existing ||
        review.build !== build.commit ||
        (review.previous && !(await getReview(review.previous))) ||
        !(await previewConfig(db, target, review.revision))
      )
        throw new BrandError(
          "CONFLICT",
          "The original review or preview changed. Reload the saved version before starting a new request.",
        );
      await db
        .prepare(
          `INSERT INTO composer_brand_preview_reviews(scope,actor_id,origin,review_id,version,build,payload)
      SELECT ?,?,?,?,?,?,? FROM composer_admin_brands WHERE scope=? AND revision=? AND ${owner}
      ON CONFLICT(scope,actor_id,review_id) DO NOTHING`,
        )
        .bind(
          ...reviewScope,
          review.id,
          review.revision,
          review.build,
          payload,
          selectedScope,
          review.revision,
          actor,
        )
        .run();
      if ((await getReview(review.id))?.payload !== payload)
        throw new BrandError(
          "CONFLICT",
          "This draft or request changed. Keep your notes and check the saved version.",
        );
      return await history();
    }
    if (
      input.action === "read" ||
      input.action === "preview-handoff" ||
      input.action === "preview-history"
    )
      throw new BrandError("INVALID", "Use the read-only appearance route.");
    if (
      input.action === "save" &&
      input.expectedBuild &&
      input.expectedBuild !== build.commit
    )
      throw new BrandError(
        "CONFLICT",
        "Composer changed since the preview was reviewed. The returned change was not saved.",
      );
    const before = await state(db, target);
    if ((before?.revision ?? 0) !== input.expectedRevision)
      throw new BrandError(
        "CONFLICT",
        "Appearance changed in another session. Reload and compare before saving.",
      );
    let config: AdminBrandConfig;
    if (input.action === "save") config = matches(input.config, target);
    else {
      matches({ ...brandDefaults(target), target: input.target }, target);
      const source = await storedVersion(db, target, input.targetVersion);
      if (
        !source ||
        (input.action === "publish" &&
          input.targetVersion !== before?.revision) ||
        (input.action === "rollback" && source.event === "draft")
      )
        throw new BrandError(
          "INVALID",
          "Select the current saved draft to publish, or a previously published version to restore.",
        );
      config = parsedConfig(source.config_json, target);
    }
    const revision = input.expectedRevision + 1,
      operation = crypto.randomUUID(),
      scope = scopeOf(target),
      json = JSON.stringify(config);
    const published =
      input.action === "save" ? (before?.published_version ?? null) : revision;
    const guard = reviewId
      ? ` AND ${owner} AND EXISTS (SELECT 1 FROM composer_brand_preview_reviews WHERE scope=? AND actor_id=? AND origin=? AND review_id=? AND version=? AND build=? AND json_extract(payload,'$.judgement')='Request changes' AND returned_version IS NULL)`
      : "";
    if (
      reviewId &&
      (input.action !== "save" ||
        input.expectedBuild !== build.commit ||
        !before)
    )
      throw new BrandError(
        "CONFLICT",
        "Recheck the original preview before saving this return.",
      );
    await db.batch([
      db
        .prepare(
          `INSERT INTO composer_admin_brands (scope,revision,draft_json,published_version,operation_id) ${reviewId ? "SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM composer_admin_brands WHERE scope=?)" : "VALUES (?,?,?,?,?)"}
        ON CONFLICT(scope) DO UPDATE SET revision=excluded.revision,draft_json=excluded.draft_json,
        published_version=excluded.published_version,operation_id=excluded.operation_id
        WHERE composer_admin_brands.revision=?${guard}`,
        )
        .bind(
          scope,
          revision,
          json,
          published,
          operation,
          ...(reviewId ? [scope] : []),
          input.expectedRevision,
          ...(reviewId
            ? [
                actor,
                ...reviewScope,
                reviewId,
                input.expectedRevision,
                build.commit,
              ]
            : []),
        ),
      db
        .prepare(
          `INSERT INTO composer_admin_brand_versions (scope,version,config_json,event,actor_id)
        SELECT scope,revision,draft_json,?,? FROM composer_admin_brands WHERE scope=? AND operation_id=?`,
        )
        .bind(
          input.action === "save" ? "draft" : input.action,
          ctx.user!.id,
          scope,
          operation,
        ),
      ...(reviewId
        ? [
            db
              .prepare(
                `UPDATE composer_brand_preview_reviews SET returned_version=? WHERE scope=? AND actor_id=? AND origin=? AND review_id=? AND returned_version IS NULL AND EXISTS (SELECT 1 FROM composer_admin_brands WHERE scope=? AND operation_id=?)`,
              )
              .bind(revision, ...reviewScope, reviewId, scope, operation),
          ]
        : []),
    ]);
    const after = await state(db, target);
    if (after?.operation_id !== operation)
      throw new BrandError(
        "CONFLICT",
        "Appearance changed while saving. Reload and compare; your form has been retained.",
      );
    return await snapshot(db, target);
  } catch (error) {
    return {
      ok: false as const,
      code:
        error instanceof BrandError
          ? error.code
          : error instanceof z.ZodError
            ? "INVALID"
            : "UNAVAILABLE",
      message:
        error instanceof BrandError
          ? error.message
          : error instanceof z.ZodError
            ? "Use a supported appearance configuration with plain text names and the approved Composer mark."
            : "Appearance could not be confirmed. Existing administration remains available; reload to retry.",
    };
  }
}

/** Same-origin stylesheet served by authenticated Composer middleware.
 * A normal <link> cannot supply EmDash private plugin routes' custom header.
 */
export async function adminBrandStyles(
  ctx: BrandContext,
  runtime: BrandRuntime,
) {
  if (ctx.request.method !== "GET")
    return new Response(null, {
      status: 405,
      headers: { Allow: "GET", "Cache-Control": "private, no-store" },
    });
  try {
    const { db, target } = authorised(ctx, runtime, false);
    const url = new URL(ctx.request.url);
    if (
      [...url.searchParams.keys()].some(
        (key) =>
          !["version", "preview"].includes(key) ||
          url.searchParams.getAll(key).length !== 1,
      )
    )
      throw new BrandError("INVALID", "Invalid appearance selection");
    const selected = version.parse(Number(url.searchParams.get("version")));
    const row = await storedVersion(db, target, selected);
    const preview = url.searchParams.get("preview") === "1";
    if (!row || (row.event === "draft" && (!preview || ctx.user?.role !== 50)))
      throw new BrandError(
        "FORBIDDEN",
        "Draft appearance is private to administrators.",
      );
    return new Response(adminBrandCss(parsedConfig(row.config_json, target)), {
      headers: {
        "Content-Type": "text/css; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("/* Appearance unavailable. */", {
      status: 403,
      headers: {
        "Content-Type": "text/css; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
}

export interface BrandPresentation {
  version: number;
  preview: boolean;
  stylesheet: string;
  selecting?: boolean;
}
export async function prepareAdminBrand(
  context: Pick<APIContext, "request" | "url" | "locals">,
  runtime: BrandRuntime,
): Promise<BrandPresentation | null> {
  if (
    !context.url.pathname.startsWith("/_emdash/admin") &&
    context.url.pathname !== "/_emdash/api/manifest"
  )
    return null;
  if (
    !context.locals.emdash ||
    !context.locals.user ||
    context.locals.user.disabled
  )
    return null;
  try {
    const { db, target } = authorised(
      { request: context.request, user: context.locals.user },
      runtime,
      false,
    );
    let previewText = context.url.searchParams.get("brandPreview");
    if (context.url.pathname === "/_emdash/api/manifest") {
      const referer = context.request.headers.get("Referer");
      if (referer) {
        const source = new URL(referer);
        if (
          source.origin === context.url.origin &&
          source.pathname.startsWith("/_emdash/admin")
        )
          previewText = source.searchParams.get("brandPreview");
      }
    }
    const preview = previewText !== null;
    if (preview && context.locals.user.role !== 50) return null;
    const current = await state(db, target);
    const selected = preview
      ? version.parse(Number(previewText))
      : current?.published_version;
    if (!selected) return null;
    const row = !preview ? await storedVersion(db, target, selected) : null;
    const config = preview
      ? await previewConfig(db, target, selected)
      : row && row.event !== "draft"
        ? parsedConfig(row.config_json, target)
        : null;
    if (!config) return null;
    const emdash = context.locals.emdash;
    context.locals.emdash = {
      ...emdash,
      config: {
        ...emdash.config,
        admin: {
          ...emdash.config.admin,
          siteName: config.siteName,
          footerLabel: config.footerLabel,
          logo: approvedMark,
          favicon: approvedFavicon,
        },
      },
    };
    return {
      version: selected,
      preview,
      ...(preview && context.url.searchParams.get("pick") === "1"
        ? { selecting: true }
        : {}),
      stylesheet: `/_emdash/composer-admin-brand.css?version=${selected}${preview ? "&preview=1" : ""}`,
    };
  } catch {
    return null;
  }
}
export async function brandAdminResponse(
  response: Response,
  presentation: BrandPresentation | null,
) {
  if (
    !presentation ||
    !response.headers.get("Content-Type")?.includes("text/html") ||
    !response.ok
  )
    return response;
  const html = await response.text();
  const link = `<link rel="stylesheet" href="${presentation.stylesheet.replaceAll("&", "&amp;")}" data-composer-brand-version="${presentation.version}" data-composer-build="${build.commit}">`;
  const note = presentation.selecting
    ? `<div role="status" class="composer-brand-preview">Preparing element selection. Close this window if it stays inactive.</div>`
    : presentation.preview
      ? `<div role="status" class="composer-brand-preview">Saved appearance preview · version ${presentation.version}. Publishing is a separate action in Brand Studio.</div>`
      : "";
  const headers = new Headers(response.headers);
  headers.delete("Content-Length");
  return new Response(
    html
      .replace("</head>", link + "</head>")
      .replace(
        /(<body\b[^>]*>)/,
        (match) =>
          (presentation.selecting
            ? match.replace("<body", "<body inert data-brand-selecting")
            : match) + note,
      ),
    { status: response.status, headers },
  );
}

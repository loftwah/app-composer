// Creator workspaces and saved stacks (#113/#114).
//
// A stack is a named, saved composition of mini-app instances. It stores
// presentation and route configuration only: app-owned records, media and
// credentials stay in the app that owns them. Every operation resolves the
// caller's workspace from server-side membership; a client-supplied workspace
// or owner id is never trusted on its own.
import type { D1Database } from "@cloudflare/workers-types";
import {
  appSettings,
  validateAppSettingValue,
  type AppSettingField,
} from "./app-settings.mjs";

export type Role = "owner" | "editor" | "viewer";
export interface Workspace {
  id: string;
  name: string;
  role: Role;
}
export interface StackResource {
  id: string;
  configurationRevision: number;
  digest: string;
  source: string;
  path: string;
  shared: boolean;
}
export interface StackInstance {
  id: string;
  app: string;
  label: string;
  caption: string;
  visible: boolean;
  binding: { mode: "own" | "shared"; shareOf: string | null };
  config: Record<string, string>;
  resource?: StackResource;
}
export interface StackDocument {
  version: number;
  name: string;
  description: string;
  theme: string;
  instances: StackInstance[];
}
// Earlier immutable snapshots omit instance defaults. Validate their original
// shape without filling defaults: their exact JSON also owns social identity.
export interface PublicationInstance {
  id: string;
  app: string;
  label: string;
  caption?: string;
  visible?: boolean;
  binding?: { mode?: "own" | "shared"; shareOf?: string | null };
  config?: Record<string, string>;
  resource?: StackResource;
}
export interface PublicationDocument {
  version: number;
  name: string;
  description?: string;
  theme: string;
  instances: PublicationInstance[];
}
export interface Stack {
  id: string;
  slug: string;
  name: string;
  status: "draft" | "published" | "archived";
  revision: number;
  publishedRevision: number | null;
  updatedAt: string;
  publishedAt: string | null;
  draft: StackDocument;
  published: PublicationDocument | null;
}
export interface PublicStack {
  id: string;
  slug: string;
  revision: number;
  publishedAt: string;
  name: string;
  description: string;
  theme: string;
  document: PublicationDocument;
}
export interface DeclaredField {
  key: string;
  label: string;
  type: "string" | "select";
  default: string;
  maxLength: number | null;
  options: string[] | null;
}
type Row = Record<string, unknown>;
const record = (value: unknown): value is Row =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const positiveInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
const isRole = (value: unknown): value is Role =>
  value === "owner" || value === "editor" || value === "viewer";
const unavailable = () =>
  new StackError(
    "UNAVAILABLE",
    "Stored stack data could not be read safely. Refresh before trying again.",
    503,
  );

export const STACK_VERSION = 1;
export const LIMITS = {
  workspaceName: 60,
  stackName: 80,
  slug: 40,
  description: 240,
  instances: 12,
  instanceLabel: 60,
  instanceCaption: 200,
};
export const THEMES = ["daylight", "midnight"];
export const STATUSES = ["draft", "published", "archived"];
export const BINDING_MODES = ["own", "shared"];
// This independently hosted tool is a link only. The pin records the reviewed
// version for import comparisons. It grants no configuration or resource access.
export const mapSource = Object.freeze({
  id: "migration-map",
  repository: "https://github.com/loftwah/app-composer-migration-map",
  commit: "5e2d3db7a90e6df61dd4472fd1df30a034d769ef",
  manifestDigest:
    "sha256:c4b95f614c7b789e9485a52e68576d25b4ee499096356c5f11d9843a12bc89e3",
});
export const mapSite =
  "https://app-composer-migration-map.loftwah.workers.dev/";
function reviewedSource(id: string) {
  if (id === mapSource.id) return { ...mapSource };
  return Object.hasOwn(appSettings, id) ? { ...appSettings[id].source } : null;
}
// The reviewed apps a stack may reference. Keep in step with src/lib/apps.ts.
// `purpose` is the public sentence used by the editor, the public page and
// sharing; it describes what the software does, not how it is built.
export const STACK_APPS: Record<
  string,
  { name: string; route: string; standalone: string; purpose: string }
> = {
  guestbook: {
    name: "Here / there",
    route: "/guestbook",
    standalone: "https://guestbook.loftwah.com",
    purpose:
      "Collect visitor photos and messages, with approval before publication.",
  },
  showcase: {
    name: "Linkarooie",
    route: "/showcase",
    standalone: "https://showcase.loftwah.com",
    purpose: "Your links, projects and favourite finds in one place.",
  },
  linkcheck: {
    name: "Link Check",
    route: "https://share.loftwah.com",
    standalone: "https://share.loftwah.com",
    purpose: "Check a link’s status, redirects and sharing preview.",
  },
  hello: {
    name: "Hello World",
    route: "https://ready.loftwah.com",
    standalone: "https://ready.loftwah.com",
    purpose: "Deploy your first app and confirm it is live.",
  },
  [mapSource.id]: {
    name: "Migration Map",
    route: mapSite,
    standalone: mapSite,
    purpose:
      "Check old links and prepare redirects in your browser. Each visitor starts with a fictional example.",
  },
  state: {
    name: "Carry / forward",
    route: "https://ai.loftwah.com",
    standalone: "https://ai.loftwah.com",
    purpose: "Carry your context between AI tools.",
  },
};
// Least privilege for the first invited-creator slice. Owner adds workspace and
// destructive actions; editor works on content; viewer reads and exports.
// `rollback` changes only which stored publication is public, so an editor may
// do it, but it never restores app content or media.
export const CAPABILITIES: Record<string, string[]> = {
  owner: [
    "read",
    "export",
    "create",
    "save",
    "publish",
    "unpublish",
    "archive",
    "restore",
    "duplicate",
    "rollback",
    "delete",
  ],
  editor: [
    "read",
    "export",
    "create",
    "save",
    "publish",
    "unpublish",
    "archive",
    "restore",
    "duplicate",
    "rollback",
  ],
  viewer: ["read", "export"],
};
export class StackError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function capabilityFor(role: unknown, action: string) {
  const allowed =
    typeof role === "string" && Object.hasOwn(CAPABILITIES, role)
      ? CAPABILITIES[role]
      : null;
  return Boolean(allowed && allowed.includes(action));
}
export function requireCapability(role: unknown, action: string) {
  if (!capabilityFor(role, action))
    throw new StackError(
      "FORBIDDEN",
      "This role cannot " + action + " in this workspace.",
      403,
    );
}

// Only trusted in-process platform code can create this identity. JSON imports
// cannot reproduce WeakMap membership or select the execution grant.
interface PlatformActor {
  userId: string;
  requestId: string;
  leaseToken: string;
}
const platformActors = new WeakMap<object, PlatformActor>();
export function trustedPlatformActor(
  userId: string,
  requestId: string,
  leaseToken: string,
): object {
  if (
    ![userId, requestId, leaseToken].every(
      (value) => typeof value === "string" && value.length > 0,
    )
  )
    throw new StackError(
      "FORBIDDEN",
      "A current platform execution is required.",
      403,
    );
  const actor = Object.freeze({});
  platformActors.set(actor, { userId, requestId, leaseToken });
  return actor;
}
function platformActor(actor: unknown): PlatformActor | undefined {
  return actor !== null && typeof actor === "object"
    ? platformActors.get(actor)
    : undefined;
}
// Resource staging shares the same unforgeable in-process execution identity.
export function platformExecutionIdentity(
  actor: unknown,
): Readonly<PlatformActor> | undefined {
  const execution = platformActor(actor);
  return execution ? Object.freeze({ ...execution }) : undefined;
}
function actorId(actor: unknown): unknown {
  return platformActor(actor)?.userId ?? actor;
}

// Native requests supply the authenticated actor. Trusted server-side tools
// and existing fixtures may omit it; no browser field selects this authority.
function writeMembership(workspaceId: string, actor: unknown, action: string) {
  if (actor === null) return { sql: "", values: [] };
  const execution = platformActor(actor);
  const member = actorId(actor);
  if (
    typeof member !== "string" ||
    !member ||
    (execution && action !== "publish")
  )
    throw new StackError(
      "FORBIDDEN",
      "A current workspace member is required.",
      403,
    );
  const roles = Object.keys(CAPABILITIES).filter((role) =>
    capabilityFor(role, action),
  );
  const membershipSQL = ` AND EXISTS(SELECT 1 FROM creator_members WHERE workspace_id=? AND user_id=? AND role IN (${roles.map(() => "?").join(",")}))`;
  if (execution)
    return {
      sql:
        membershipSQL +
        ` AND EXISTS(SELECT 1 FROM creator_platform_requests r
        JOIN creator_platform_profiles p ON p.workspace_id=r.workspace_id
        WHERE r.id=? AND r.workspace_id=? AND r.stack_id=creator_stacks.id
        AND r.lease_token=? AND r.status IN ('running','verifying')
        AND r.lease_until>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)
        AND r.policy_revision=p.revision AND json_extract(p.profile_json,'$.enabled')=1)`,
      values: [
        workspaceId,
        member,
        ...roles,
        execution.requestId,
        workspaceId,
        execution.leaseToken,
      ],
    };
  return {
    // Managed mode remains an authority boundary when policy is paused. The
    // predicate belongs to the write, closing races after the HTTP preflight.
    sql:
      membershipSQL +
      " AND NOT EXISTS(SELECT 1 FROM creator_platform_profiles WHERE workspace_id=?)",
    values: [workspaceId, member, ...roles, workspaceId],
  };
}
async function acknowledgedWrite(
  db: D1Database,
  workspaceId: string,
  actor: unknown,
  action: string,
  row: Row | null | undefined,
  message: string,
) {
  if (!row && actor !== null)
    requireCapability(
      await membership(db, workspaceId, actorId(actor)),
      action,
    );
  return acknowledgedStack(row, message);
}

const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= max &&
  !/[\u0000-\u001f\u007f]/.test(value);
const isOptionalText = (value: unknown, max: number) =>
  value === undefined ||
  value === null ||
  (typeof value === "string" &&
    value.trim().length <= max &&
    !/[\u0000-\u001f\u007f]/.test(value));
const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z0-9-]{6,64}$/.test(value);

// Declared, validated app capability. Composer reads the composition contract's
// declared configuration and capabilities; it never invents a control an app
// has not published, and it never stores credentials in a stack document.
export function declaredConfig(appId: string): DeclaredField[] | null {
  const model = Object.hasOwn(appSettings, appId)
    ? appSettings[appId]
    : undefined;
  if (!model) return null;
  return model.fields.map((field) => ({
    key: field.key,
    label: field.label,
    type: field.type,
    default: field.default ?? "",
    maxLength: field.maxLength ?? null,
    options: field.choices?.length
      ? field.choices.map((choice) => choice.value)
      : null,
  }));
}
export function appCapabilities(appId: string) {
  return Object.hasOwn(appSettings, appId)
    ? [...appSettings[appId].capabilities]
    : [];
}
// A stack may only carry configuration an app has declared for itself, and the
// values are validated with the same rules the operator apply path uses.
function normaliseInstanceConfig(
  app: string,
  config: unknown,
  label: string,
): Record<string, string> {
  if (config === undefined || config === null) return {};
  if (typeof config !== "object" || Array.isArray(config))
    throw new StackError(
      "INVALID",
      "Check the settings stored on this instance.",
    );
  // An empty group is not a claim about the app; it is simply nothing set here.
  if (!Object.keys(config).length) return {};
  const declared = declaredConfig(app);
  if (!declared)
    throw new StackError(
      "INVALID",
      "Only " + label + "’s declared settings can be stored on this instance.",
    );
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(config)) {
    const field = declared.find((entry) => entry.key === key);
    if (!field)
      throw new StackError(
        "INVALID",
        "“" + key + "” is not a setting " + label + " declares.",
      );
    if (value === "" || value === null || value === undefined) continue;
    try {
      clean[key] = validateAppSettingValue(
        modelField(app, field),
        value,
        label,
      );
    } catch (error) {
      throw new StackError(
        "INVALID",
        error instanceof Error ? error.message : "Check the instance settings.",
      );
    }
  }
  return clean;
}
const modelField = (app: string, field: DeclaredField): AppSettingField => {
  const model = appSettings[app];
  const declared = model.fields.find((entry) => entry.key === field.key);
  if (!declared) throw new StackError("INVALID", "Choose a declared setting.");
  return declared;
};

export function slugify(name: unknown) {
  const slug = String(name)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, LIMITS.slug)
    .replace(/-+$/g, "");
  if (!slug)
    throw new StackError(
      "INVALID",
      "Choose a name with at least one letter or number.",
    );
  return slug;
}

// Reserve the collision suffix before truncating so a maximum-length name can
// still receive a distinct slug.
function collisionSlug(slug: string) {
  const suffix = "-" + crypto.randomUUID().slice(0, 4);
  return (
    slug.slice(0, LIMITS.slug - suffix.length).replace(/-+$/g, "") + suffix
  );
}

// Validate and normalise a whole stack document. Unknown apps, duplicate
// instance ids, unsupported fields, out-of-range values and undeclared settings
// are refused before anything is written.
export function normaliseStack(input: unknown): StackDocument {
  if (!record(input))
    throw new StackError("INVALID", "Choose a stack document.");
  if (input.version !== STACK_VERSION)
    throw new StackError(
      "INVALID",
      "This stack document version is not supported.",
    );
  if (!isText(input.name, LIMITS.stackName))
    throw new StackError(
      "INVALID",
      "Name the stack in up to " + LIMITS.stackName + " characters.",
    );
  if (!isOptionalText(input.description, LIMITS.description))
    throw new StackError(
      "INVALID",
      "Keep the description under " + LIMITS.description + " characters.",
    );
  const theme = input.theme ?? "midnight";
  if (typeof theme !== "string" || !THEMES.includes(theme))
    throw new StackError("INVALID", "Choose a supported theme.");
  if (
    !Array.isArray(input.instances) ||
    input.instances.length > LIMITS.instances
  )
    throw new StackError(
      "INVALID",
      "A stack holds up to " + LIMITS.instances + " app instances.",
    );
  const seen = new Set<string>();
  const instances: StackInstance[] = input.instances.map(
    (instance: unknown): StackInstance => {
      if (!record(instance))
        throw new StackError("INVALID", "Check every app instance.");
      if (!isId(instance.id))
        throw new StackError(
          "INVALID",
          "Every instance needs a stable identifier.",
        );
      if (seen.has(instance.id))
        throw new StackError(
          "INVALID",
          "Two instances cannot share an identifier.",
        );
      seen.add(instance.id);
      const appId = instance.app;
      if (typeof appId !== "string" || !Object.hasOwn(STACK_APPS, appId))
        throw new StackError(
          "INVALID",
          "Choose a reviewed app for every instance.",
        );
      const app = STACK_APPS[appId];
      if (!app)
        throw new StackError(
          "INVALID",
          "Choose a reviewed app for every instance.",
        );
      if (!isText(instance.label, LIMITS.instanceLabel))
        throw new StackError("INVALID", "Give every instance a short label.");
      if (!isOptionalText(instance.caption, LIMITS.instanceCaption))
        throw new StackError(
          "INVALID",
          "Keep instance captions under " +
            LIMITS.instanceCaption +
            " characters.",
        );
      if (
        instance.visible !== undefined &&
        typeof instance.visible !== "boolean"
      )
        throw new StackError("INVALID", "Visibility must be on or off.");
      const bindingInput = instance.binding ?? {};
      if (!record(bindingInput))
        throw new StackError("INVALID", "Check how every instance is bound.");
      const mode = bindingInput.mode ?? "own";
      if (mode !== "own" && mode !== "shared")
        throw new StackError("INVALID", "Choose how the instance is bound.");
      const shareOf = mode === "shared" ? bindingInput.shareOf : null;
      if (mode === "shared" && !isId(shareOf))
        throw new StackError(
          "INVALID",
          "A shared instance must name the instance it reuses.",
        );
      if (
        mode === "shared" &&
        instance.config &&
        (!record(instance.config) || Object.keys(instance.config).length)
      ) {
        throw new StackError(
          "INVALID",
          "A shared instance inherits its settings; it cannot also store its own.",
        );
      }
      const config =
        mode === "shared"
          ? {}
          : normaliseInstanceConfig(appId, instance.config, app.name);
      return {
        id: instance.id,
        app: appId,
        label: instance.label.trim(),
        caption:
          typeof instance.caption === "string" ? instance.caption.trim() : "",
        visible: instance.visible !== false,
        binding: {
          mode,
          shareOf: typeof shareOf === "string" ? shareOf : null,
        },
        config,
      };
    },
  );
  // A shared instance must point at another instance of the same app, and the
  // referenced instance must be the independently configured one. This is what
  // makes "reused" and "independent" mean something for app content, which the
  // app itself owns as one set of records.
  instances.forEach((instance) => {
    if (instance.binding.mode !== "shared") return;
    const source = instances.find(
      (entry) => entry.id === instance.binding.shareOf,
    );
    if (!source || source.id === instance.id)
      throw new StackError(
        "INVALID",
        "A shared instance must reuse another instance in this stack.",
      );
    if (source.app !== instance.app)
      throw new StackError(
        "INVALID",
        "A shared instance must reuse an instance of the same app.",
      );
    if (source.binding.mode === "shared")
      throw new StackError(
        "INVALID",
        "Reuse the independently configured instance, not another shared one.",
      );
  });
  // Composer can only apply one configuration per app-owned resource. A second
  // independently configured instance of the same app would silently overwrite
  // the first, so it is refused rather than reported as applied.
  const ownByApp = new Set();
  instances.forEach((instance) => {
    if (instance.binding.mode !== "own") return;
    // Guestbook's resource contract provisions each owned instance separately.
    // Other apps keep their current single-resource limit until they expose
    // the same reviewed app-owned boundary.
    if (instance.app === "guestbook") return;
    if (ownByApp.has(instance.app))
      throw new StackError(
        "INVALID",
        "This stack already configures " +
          STACK_APPS[instance.app].name +
          " independently. Reuse that instance instead so the two cannot disagree.",
      );
    ownByApp.add(instance.app);
  });
  return {
    version: STACK_VERSION,
    name: input.name.trim(),
    description:
      typeof input.description === "string" ? input.description.trim() : "",
    theme,
    instances,
  };
}

export function emptyStack(name: string): StackDocument {
  return {
    version: STACK_VERSION,
    name: name.trim(),
    description: "",
    theme: "midnight",
    instances: [],
  };
}

// The declared, validated settings an instance may carry, and the plan a safe
// activation would use. Credentials never appear here; only declared values and
// the exact pinned source they belong to.
export function instanceConfiguration(stack: unknown, instanceId: string) {
  const instance = normaliseStack(stack).instances.find(
    (entry) => entry.id === instanceId,
  );
  if (!instance)
    throw new StackError(
      "NOT_FOUND",
      "That instance is not in this stack.",
      404,
    );
  return {
    app: instance.app,
    name: STACK_APPS[instance.app].name,
    mode: instance.binding.mode,
    shareOf: instance.binding.shareOf,
    declared: declaredConfig(instance.app) ?? [],
    capabilities: appCapabilities(instance.app),
    config: instance.config,
    source: reviewedSource(instance.app),
  };
}

// Portable configuration export and import. The export is deliberately narrow:
// it is the stack document plus the declared instance configuration, and it says
// so. Importing creates a new draft in the caller's workspace — never a
// publication, never an overwrite — so a restore cannot silently change what the
// public already sees, and it cannot pretend app records or media came with it.
export function exportStack(stack: Pick<Stack, "draft" | "slug" | "revision">) {
  const document = normaliseStack(stack.draft);
  return {
    format: "app-composer.stack/v1",
    stack: stack.slug,
    revision: stack.revision,
    document,
    sources: stackSources(document),
    configuration: document.instances.map((instance) => ({
      instance: instance.id,
      app: instance.app,
      mode: instance.binding.mode,
      shareOf: instance.binding.shareOf,
      settings: instance.config,
    })),
    covers: {
      composition: true,
      instanceConfiguration: true,
      publicationHistory: false,
      appRecords: false,
      appMedia: false,
      credentials: false,
    },
  };
}

function stackSources(document: ReturnType<typeof normaliseStack>) {
  return document.instances.map(({ id, app }) => ({
    instance: id,
    app,
    source: reviewedSource(app),
    capabilities: [...appCapabilities(app)].sort(),
  }));
}

// The file can describe an earlier catalogue but cannot select executable code.
// Old exports contain no source snapshot and can only become unpublished drafts.
function checkSources(
  payload: Record<string, unknown>,
  document: ReturnType<typeof normaliseStack>,
) {
  if (!Object.hasOwn(payload, "sources")) return "legacy" as const;
  const expected = stackSources(document);
  const saved = payload.sources;
  if (
    !Array.isArray(saved) ||
    saved.length !== expected.length ||
    expected.some(({ instance, app, source, capabilities }, i) => {
      const row = saved[i];
      if (
        !record(row) ||
        instance !== row.instance ||
        app !== row.app ||
        !Array.isArray(row.capabilities) ||
        row.capabilities.length !== capabilities.length ||
        JSON.stringify(row.capabilities) !== JSON.stringify(capabilities)
      )
        return true;
      const pin = row.source;
      if (!source) return pin !== null;
      return (
        !record(pin) ||
        Object.keys(pin).length !== Object.keys(source).length ||
        Object.entries(source).some(([key, value]) => pin[key] !== value)
      );
    })
  ) {
    throw new StackError(
      "INVALID",
      "An app version or its capabilities have changed. Compare the original stack with the current app before exporting again.",
    );
  }
  return expected.some((row) => !row.source)
    ? ("partial" as const)
    : ("matched" as const);
}

export function describeImport(payload: unknown) {
  if (!record(payload))
    throw new StackError("INVALID", "Choose an exported stack file.");
  if (payload.format !== "app-composer.stack/v1")
    throw new StackError(
      "INVALID",
      "This file was not exported by App Composer stack sharing.",
    );
  const document = normaliseStack(payload.document);
  const shared = document.instances.filter(
    (instance) => instance.binding.mode === "shared",
  ).length;
  return {
    sourceStatus: checkSources(payload, document),
    name: document.name,
    instances: document.instances.length,
    shared,
    configured: document.instances.filter(
      (instance) => Object.keys(instance.config).length,
    ).length,
    apps: [
      ...new Set(
        document.instances.map((instance) => STACK_APPS[instance.app].name),
      ),
    ],
    covers: {
      composition: true,
      instanceConfiguration: true,
      publicationHistory: false,
      appRecords: false,
      appMedia: false,
      credentials: false,
    },
  };
}

export async function importStack(
  db: D1Database,
  workspaceId: string,
  payload: unknown,
  { name, actor = null }: { name?: unknown; actor?: unknown } = {},
) {
  const access = writeMembership(workspaceId, actor, "create");
  const summary = describeImport(payload);
  // The validated import document remains data, never execution authority.
  if (!record(payload))
    throw new StackError("INVALID", "Choose an exported stack file.");
  const chosen =
    typeof name === "string" && name.trim()
      ? name.trim().slice(0, LIMITS.stackName)
      : summary.name;
  if (!isText(chosen, LIMITS.stackName))
    throw new StackError(
      "INVALID",
      "Name the imported stack in up to " + LIMITS.stackName + " characters.",
    );
  let slug = slugify(chosen);
  if (
    await db
      .prepare("SELECT id FROM creator_stacks WHERE slug = ?")
      .bind(slug)
      .first()
  )
    slug = collisionSlug(slug);
  const document = freshInstanceIdentities({
    ...normaliseStack(payload.document),
    name: chosen,
  });
  const id = crypto.randomUUID();
  // Imported stacks arrive as drafts: nothing becomes public until the creator
  // publishes, and no publication history is invented.
  const row = await db
    .prepare(
      `INSERT INTO creator_stacks (id, workspace_id, slug, name, draft_json)
    SELECT ?,?,?,?,? WHERE 1${access.sql} RETURNING *`,
    )
    .bind(
      id,
      workspaceId,
      slug,
      document.name,
      JSON.stringify(document),
      ...access.values,
    )
    .first<Row>();
  return acknowledgedWrite(
    db,
    workspaceId,
    actor,
    "create",
    row,
    "Workspace access changed before this stack was created. Refresh its access.",
  );
}

// The workspace bootstrap: an authenticated creator gets one personal
// workspace, created once and reused. Membership is the only source of
// authority for every later call.
//
// A creator who already belongs to a workspace (an invitation) keeps that
// workspace as the one they land in. D1 batch() makes the parent, personal
// selection and membership one transaction, with the FK parent written first.
// Conditions are checked inside that transaction, so concurrent first visits
// cannot leave a losing candidate workspace behind. Existing partial personal
// selections can be completed on retry. Further memberships remain possible.
export async function workspaceForUser(
  db: D1Database,
  user: unknown,
): Promise<Workspace> {
  if (!record(user) || typeof user.id !== "string" || !user.id)
    throw new StackError("FORBIDDEN", "Sign in to use creator stacks.", 403);
  const existing = await db
    .prepare(
      `SELECT w.id, w.name, m.role FROM creator_members m JOIN creator_workspaces w ON w.id = m.workspace_id WHERE m.user_id = ?
      ORDER BY CASE WHEN w.id=(SELECT workspace_id FROM creator_personal_workspaces WHERE user_id=?) THEN 0 ELSE 1 END,m.created_at,w.id LIMIT 1`,
    )
    .bind(user.id, user.id)
    .first<Row>();
  if (existing) return workspaceRow(existing);
  const name =
    (typeof user.name === "string" &&
      user.name.trim().slice(0, LIMITS.workspaceName)) ||
    "My workspace";
  const candidate = crypto.randomUUID();
  const results = await db.batch<Row>([
    db
      .prepare(
        `INSERT OR IGNORE INTO creator_workspaces (id, name)
      SELECT COALESCE((SELECT workspace_id FROM creator_personal_workspaces WHERE user_id = ?), ?), ?
      WHERE NOT EXISTS (SELECT 1 FROM creator_members WHERE user_id = ?)`,
      )
      .bind(user.id, candidate, name, user.id),
    db
      .prepare(
        `INSERT OR IGNORE INTO creator_personal_workspaces (user_id, workspace_id)
      SELECT ?, ? WHERE EXISTS (SELECT 1 FROM creator_workspaces WHERE id = ?)
      AND NOT EXISTS (SELECT 1 FROM creator_members WHERE user_id = ?)`,
      )
      .bind(user.id, candidate, candidate, user.id),
    db
      .prepare(
        `INSERT OR IGNORE INTO creator_members (workspace_id, user_id, role)
      SELECT workspace_id, ?, 'owner' FROM creator_personal_workspaces WHERE user_id = ?
      AND NOT EXISTS (SELECT 1 FROM creator_members WHERE user_id = ?)`,
      )
      .bind(user.id, user.id, user.id),
    db
      .prepare(
        `SELECT w.id, w.name, m.role FROM creator_members m JOIN creator_workspaces w ON w.id = m.workspace_id
      WHERE m.user_id = ? ORDER BY CASE WHEN w.id=(SELECT workspace_id FROM creator_personal_workspaces WHERE user_id=?) THEN 0 ELSE 1 END,m.created_at,w.id LIMIT 1`,
      )
      .bind(user.id, user.id),
  ]);
  const row = results[3]?.results?.[0];
  if (!row)
    throw new StackError(
      "UNAVAILABLE",
      "The workspace could not be opened. Try again.",
      503,
    );
  return workspaceRow(row);
}

export async function membership(
  db: D1Database,
  workspaceId: string,
  userId: unknown,
): Promise<Role | null> {
  if (typeof userId !== "string" || !userId)
    throw new StackError(
      "FORBIDDEN",
      "A current workspace member is required.",
      403,
    );
  const row = await db
    .prepare(
      "SELECT role FROM creator_members WHERE workspace_id = ? AND user_id = ?",
    )
    .bind(workspaceId, userId)
    .first<Row>();
  if (row && !isRole(row.role)) throw unavailable();
  return row && isRole(row.role) ? row.role : null;
}

// Resolve the workspace the caller asked for. A client-supplied id is only a
// selector: without matching membership it is refused, never silently replaced.
export async function resolveWorkspace(
  db: D1Database,
  user: { id: string; name?: string | null },
  requestedId?: unknown,
): Promise<Workspace> {
  const own = await workspaceForUser(db, user);
  if (!requestedId) return own;
  return resolveExistingWorkspace(db, user, requestedId);
}

// Scoped read consumers must never provision a workspace on first access.
export async function resolveExistingWorkspace(
  db: D1Database,
  user: { id: string },
  requestedId: unknown,
): Promise<Workspace> {
  if (typeof requestedId !== "string" || !isId(requestedId))
    throw new StackError("INVALID", "Choose a valid workspace.");
  const role = await membership(db, requestedId, user.id);
  if (!role)
    throw new StackError("FORBIDDEN", "This workspace is not yours.", 403);
  const row = await db
    .prepare("SELECT id, name FROM creator_workspaces WHERE id = ?")
    .bind(requestedId)
    .first<Row>();
  if (!row)
    throw new StackError("NOT_FOUND", "That workspace no longer exists.", 404);
  return workspaceRow({ ...row, role });
}

const parse = (value: unknown): unknown => {
  if (typeof value !== "string") return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};
const lostRace = (message: string) => new StackError("CONFLICT", message, 409);
const requireRevision = (
  expected: unknown,
  current: Stack,
  message: string,
) => {
  if (!positiveInteger(expected))
    throw new StackError(
      "INVALID",
      "Choose the saved revision before changing this stack.",
    );
  if (expected !== current.revision) throw lostRace(message);
};
function workspaceRow(row: Row): Workspace {
  if (
    !isId(row.id) ||
    typeof row.name !== "string" ||
    !row.name.length ||
    row.name.length > LIMITS.workspaceName ||
    !isRole(row.role)
  )
    throw unavailable();
  return { id: row.id, name: row.name, role: row.role };
}
// Persisted JSON is external data too. Check its declared document and preserve
// validated app-owned publication references; never fall back to a private draft.
function storedDraft(value: unknown): StackDocument {
  try {
    return normaliseStack(parse(value));
  } catch {
    throw unavailable();
  }
}
function storedPublication(value: unknown): PublicationDocument {
  try {
    return publicationDocument(parse(value));
  } catch {
    throw unavailable();
  }
}
function isResource(value: unknown): value is StackResource {
  return (
    record(value) &&
    isId(value.id) &&
    positiveInteger(value.configurationRevision) &&
    typeof value.digest === "string" &&
    /^[a-f0-9]{64}$/.test(value.digest) &&
    typeof value.source === "string" &&
    /^[a-f0-9]{40}$/.test(value.source) &&
    value.path ===
      `/guestbook/r/${value.id}/c/${value.configurationRevision}/` &&
    typeof value.shared === "boolean"
  );
}
function isPublicationDocument(value: unknown): value is PublicationDocument {
  // Reuse declaration/range/relationship checks without returning the normalised
  // object. Only the native editor's decoded copy upgrades legacy defaults.
  normaliseStack(value);
  if (
    !record(value) ||
    !Array.isArray(value.instances) ||
    typeof value.theme !== "string" ||
    (value.description !== undefined && typeof value.description !== "string")
  )
    return false;
  const originals: unknown[] = value.instances;
  for (const original of originals) {
    if (
      !record(original) ||
      (original.caption !== undefined &&
        typeof original.caption !== "string") ||
      (original.config !== undefined &&
        (!record(original.config) ||
          Object.values(original.config).some(
            (item) => typeof item !== "string",
          ))) ||
      (original.binding !== undefined &&
        (!record(original.binding) ||
          (original.binding.mode !== undefined &&
            original.binding.mode !== "own" &&
            original.binding.mode !== "shared") ||
          (original.binding.shareOf !== undefined &&
            original.binding.shareOf !== null &&
            typeof original.binding.shareOf !== "string"))) ||
      (original.resource !== undefined &&
        (original.app !== "guestbook" || !isResource(original.resource)))
    )
      return false;
  }
  return true;
}
function publicationDocument(value: unknown): PublicationDocument {
  if (!isPublicationDocument(value))
    throw new StackError(
      "INVALID",
      "Check the published stack document and resource references.",
    );
  return value;
}
// RETURNING acknowledges this exact changed row, never a later competing read.
const acknowledgedStack = (
  row: Row | null | undefined,
  message: string,
): Stack => {
  if (!row) throw lostRace(message);
  return toStack(row);
};
const toStack = (row: Row): Stack => {
  if (
    !isId(row.id) ||
    typeof row.slug !== "string" ||
    !/^[a-z0-9-]{1,60}$/.test(row.slug) ||
    !isText(row.name, LIMITS.stackName) ||
    (row.status !== "draft" &&
      row.status !== "published" &&
      row.status !== "archived") ||
    !positiveInteger(row.revision) ||
    (row.published_revision != null &&
      !positiveInteger(row.published_revision)) ||
    typeof row.updated_at !== "string" ||
    (row.published_at != null && typeof row.published_at !== "string")
  )
    throw unavailable();
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    revision: row.revision,
    publishedRevision: row.published_revision ?? null,
    updatedAt: row.updated_at,
    publishedAt: row.published_at ?? null,
    draft: storedDraft(row.draft_json),
    published:
      row.published_json == null ? null : storedPublication(row.published_json),
  };
};
// A public field may only come from the immutable publication snapshot. The
// mutable columns on the stack row describe the private draft, so the published
// document itself is the single source for name, description, theme, labels,
// configuration references and sharing metadata.
const publishedView = (row: Row): PublicStack | null => {
  if (
    !isId(row.id) ||
    typeof row.slug !== "string" ||
    !/^[a-z0-9-]{1,60}$/.test(row.slug) ||
    !positiveInteger(row.revision) ||
    typeof row.published_at !== "string"
  )
    return null;
  let document: PublicationDocument;
  try {
    document = storedPublication(row.document_json);
  } catch {
    return null;
  }
  return {
    id: row.id,
    slug: row.slug,
    revision: row.revision,
    publishedAt: row.published_at,
    name: document.name,
    description: document.description ?? "",
    theme: document.theme,
    document,
  };
};

export async function listStacks(db: D1Database, workspaceId: string) {
  const { results } = await db
    .prepare(
      "SELECT id, slug, name, status, revision, published_revision, updated_at, published_at, draft_json, published_json FROM creator_stacks WHERE workspace_id = ? ORDER BY updated_at DESC LIMIT 50",
    )
    .bind(workspaceId)
    .all<Row>();
  return (results ?? []).map(toStack);
}

export async function readStack(
  db: D1Database,
  workspaceId: string,
  stackId: unknown,
) {
  if (!isId(stackId)) throw new StackError("INVALID", "Choose a valid stack.");
  const row = await db
    .prepare("SELECT * FROM creator_stacks WHERE id = ? AND workspace_id = ?")
    .bind(stackId, workspaceId)
    .first<Row>();
  if (!row)
    throw new StackError(
      "NOT_FOUND",
      "That stack is not in this workspace.",
      404,
    );
  return toStack(row);
}

export async function createStack(
  db: D1Database,
  workspaceId: string,
  name: unknown,
  actor: unknown = null,
) {
  const access = writeMembership(workspaceId, actor, "create");
  if (!isText(name, LIMITS.stackName))
    throw new StackError(
      "INVALID",
      "Name the stack in up to " + LIMITS.stackName + " characters.",
    );
  const slug = slugify(name);
  const existing = await db
    .prepare("SELECT id FROM creator_stacks WHERE slug = ?")
    .bind(slug)
    .first<Row>();
  if (existing)
    throw new StackError(
      "CONFLICT",
      "Another stack already uses that share address. Choose a different name.",
      409,
    );
  const id = crypto.randomUUID();
  const document = emptyStack(name);
  const row = await db
    .prepare(
      `INSERT INTO creator_stacks (id, workspace_id, slug, name, draft_json)
    SELECT ?,?,?,?,? WHERE 1${access.sql} RETURNING *`,
    )
    .bind(
      id,
      workspaceId,
      slug,
      document.name,
      JSON.stringify(document),
      ...access.values,
    )
    .first<Row>();
  return acknowledgedWrite(
    db,
    workspaceId,
    actor,
    "create",
    row,
    "Workspace access changed before this stack was created. Refresh its access.",
  );
}

async function unfinishedRemoval(
  db: D1Database,
  stackId: string,
  instanceIds?: string[],
) {
  const filter = instanceIds
    ? " AND b.instance_id IN (" + instanceIds.map(() => "?").join(",") + ")"
    : "";
  const row = await db
    .prepare(
      `SELECT 1 AS found FROM creator_stack_resource_bindings b
       JOIN creator_resource_operations o ON o.resource_id=b.resource_id
       WHERE b.stack_id=? AND o.state IN ('pending','unknown')${filter} LIMIT 1`,
    )
    .bind(stackId, ...(instanceIds ?? []))
    .first();
  return Boolean(row);
}

export async function saveStack(
  db: D1Database,
  workspaceId: string,
  stackId: string,
  document: unknown,
  expectedRevision: unknown,
  actor: unknown = null,
) {
  const access = writeMembership(workspaceId, actor, "save");
  const current = await readStack(db, workspaceId, stackId);
  if (current.status === "archived")
    throw new StackError(
      "CONFLICT",
      "Restore this stack before editing it.",
      409,
    );
  requireRevision(
    expectedRevision,
    current,
    "This stack changed in another window. Your work is still here; reopen the stack to compare.",
  );
  const next = normaliseStack(document);
  const previous = normaliseStack(current.draft);
  const removed = previous.instances
    .filter(
      (instance) => !next.instances.some((entry) => entry.id === instance.id),
    )
    .map((instance) => instance.id);
  if (removed.length && (await unfinishedRemoval(db, stackId, removed)))
    throw new StackError(
      "CONFLICT",
      "Reconcile or abandon the unfinished app operation before removing this instance.",
      409,
    );
  const payload = JSON.stringify(next);
  const row = await db
    .prepare(
      `UPDATE creator_stacks SET draft_json = ?, name = ?, revision = revision + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND workspace_id = ? AND revision = ? AND status = ?${access.sql} RETURNING *`,
    )
    .bind(
      payload,
      next.name,
      stackId,
      workspaceId,
      current.revision,
      current.status,
      ...access.values,
    )
    .first<Row>();
  return acknowledgedWrite(
    db,
    workspaceId,
    actor,
    "save",
    row,
    "Another window saved first. Your unsaved work is still here; reopen the stack to compare.",
  );
}

export async function publishStack(
  db: D1Database,
  workspaceId: string,
  stackId: string,
  expectedRevision: unknown,
  publishedDocument: unknown = null,
  actor: unknown = null,
) {
  const access = writeMembership(workspaceId, actor, "publish");
  const current = await readStack(db, workspaceId, stackId);
  if (current.status === "archived")
    throw new StackError(
      "CONFLICT",
      "Restore this stack before publishing it.",
      409,
    );
  requireRevision(
    expectedRevision,
    current,
    "This stack changed in another window. Reopen it before publishing.",
  );
  if (!current.draft.instances.length)
    throw new StackError(
      "INVALID",
      "Add at least one app instance before publishing.",
    );
  const selected = publishedDocument ?? current.draft;
  publicationDocument(selected); // Validate before creating an immutable release; preserve exact selected bytes.
  const payload = JSON.stringify(selected);
  // D1 batches are transactions: readers see the previous publication until
  // both history creation and activation commit, and either failure rolls back
  // both writes. Never activate a publication with different stored bytes.
  const results = await db.batch<Row>([
    db
      .prepare(
        `INSERT OR IGNORE INTO creator_stack_publications (stack_id, revision, document_json)
      SELECT id, revision, ? FROM creator_stacks
      WHERE id = ? AND workspace_id = ? AND revision = ? AND status = ?${access.sql}`,
      )
      .bind(
        payload,
        stackId,
        workspaceId,
        current.revision,
        current.status,
        ...access.values,
      ),
    db
      .prepare(
        `UPDATE creator_stacks SET status = 'published', published_json = ?,
      published_revision = revision, revision = revision + 1,
      published_at = (SELECT published_at FROM creator_stack_publications WHERE stack_id = ? AND revision = ?),
      updated_at = CURRENT_TIMESTAMP WHERE id = ? AND workspace_id = ? AND revision = ? AND status = ?
      AND EXISTS (SELECT 1 FROM creator_stack_publications WHERE stack_id = ? AND revision = ? AND document_json = ?)
      ${access.sql} RETURNING *`,
      )
      .bind(
        payload,
        stackId,
        current.revision,
        stackId,
        workspaceId,
        current.revision,
        current.status,
        stackId,
        current.revision,
        payload,
        ...access.values,
      ),
  ]);
  return acknowledgedWrite(
    db,
    workspaceId,
    actor,
    "publish",
    results[1]?.results?.[0],
    "Another window changed this stack before it published. Reopen it and publish the revision you want.",
  );
}

// Immutable publication history, newest first. The published snapshot alone is
// not a history: this list names every revision that was actually activated.
export async function listPublications(
  db: D1Database,
  workspaceId: string,
  stackId: string,
) {
  await readStack(db, workspaceId, stackId);
  const { results } = await db
    .prepare(
      "SELECT p.revision, p.published_at, p.document_json FROM creator_stack_publications p JOIN creator_stacks s ON s.id = p.stack_id WHERE p.stack_id = ? AND s.workspace_id = ? ORDER BY p.revision DESC LIMIT 50",
    )
    .bind(stackId, workspaceId)
    .all<Row>();
  return (results ?? []).map((row) => {
    if (!positiveInteger(row.revision) || typeof row.published_at !== "string")
      throw unavailable();
    return {
      revision: row.revision,
      publishedAt: row.published_at,
      document: storedPublication(row.document_json),
    };
  });
}

// Rollback, split into the two things it can actually mean. Republishing a
// stored revision swaps the public page back to that exact publication and
// leaves the current draft untouched; restoring one into the draft brings that
// configuration forward as a new editable revision. Neither restores app
// records, media or deletions, because Composer never owned them.
export async function republishRevision(
  db: D1Database,
  workspaceId: string,
  stackId: string,
  revision: unknown,
  expectedRevision: unknown,
  actor: unknown = null,
) {
  const access = writeMembership(workspaceId, actor, "rollback");
  const current = await readStack(db, workspaceId, stackId);
  if (current.status === "archived")
    throw new StackError(
      "CONFLICT",
      "Restore this stack before publishing it.",
      409,
    );
  requireRevision(
    expectedRevision,
    current,
    "This stack changed in another window. Reopen it before rolling the public page back.",
  );
  const release = await publicationRow(db, workspaceId, stackId, revision);
  if (!release)
    throw new StackError(
      "NOT_FOUND",
      "That published revision is not in this stack’s history.",
      404,
    );
  const row = await db
    .prepare(
      `UPDATE creator_stacks SET status = 'published', published_json = ?, published_revision = ?, revision = revision + 1, published_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND workspace_id = ? AND revision = ? AND status = ?${access.sql} RETURNING *`,
    )
    .bind(
      release.document_json,
      revision,
      stackId,
      workspaceId,
      current.revision,
      current.status,
      ...access.values,
    )
    .first<Row>();
  return acknowledgedWrite(
    db,
    workspaceId,
    actor,
    "rollback",
    row,
    "Another window changed this stack. Reopen it before rolling the public page back.",
  );
}
export async function restoreRevisionToDraft(
  db: D1Database,
  workspaceId: string,
  stackId: string,
  revision: unknown,
  expectedRevision: unknown,
  actor: unknown = null,
) {
  const access = writeMembership(workspaceId, actor, "rollback");
  const current = await readStack(db, workspaceId, stackId);
  if (current.status === "archived")
    throw new StackError(
      "CONFLICT",
      "Restore this stack before editing it.",
      409,
    );
  requireRevision(
    expectedRevision,
    current,
    "This stack changed in another window. Reopen it before restoring configuration.",
  );
  const release = await publicationRow(db, workspaceId, stackId, revision);
  if (!release)
    throw new StackError(
      "NOT_FOUND",
      "That published revision is not in this stack’s history.",
      404,
    );
  const document = normaliseStack(parse(release.document_json));
  const row = await db
    .prepare(
      `UPDATE creator_stacks SET draft_json = ?, name = ?, revision = revision + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND workspace_id = ? AND revision = ? AND status = ?${access.sql} RETURNING *`,
    )
    .bind(
      JSON.stringify(document),
      document.name,
      stackId,
      workspaceId,
      current.revision,
      current.status,
      ...access.values,
    )
    .first<Row>();
  return acknowledgedWrite(
    db,
    workspaceId,
    actor,
    "rollback",
    row,
    "Another window changed this stack. Reopen it before restoring configuration.",
  );
}
async function publicationRow(
  db: D1Database,
  workspaceId: string,
  stackId: string,
  revision: unknown,
) {
  if (!positiveInteger(revision))
    throw new StackError("INVALID", "Choose a published revision.");
  const row = await db
    .prepare(
      "SELECT p.revision, p.document_json FROM creator_stack_publications p JOIN creator_stacks s ON s.id = p.stack_id WHERE p.stack_id = ? AND s.workspace_id = ? AND p.revision = ?",
    )
    .bind(stackId, workspaceId, revision)
    .first<Row>();
  if (row) storedPublication(row.document_json);
  return row;
}

export async function unpublishStack(
  db: D1Database,
  workspaceId: string,
  stackId: string,
  expectedRevision: unknown,
  actor: unknown = null,
) {
  const access = writeMembership(workspaceId, actor, "unpublish");
  const current = await readStack(db, workspaceId, stackId);
  if (current.status !== "published")
    throw new StackError("CONFLICT", "This stack is not published.", 409);
  requireRevision(
    expectedRevision,
    current,
    "This stack changed in another window. Reopen it before unpublishing.",
  );
  const row = await db
    .prepare(
      `UPDATE creator_stacks SET status = 'draft', revision = revision + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND workspace_id = ? AND revision = ? AND status = 'published'${access.sql} RETURNING *`,
    )
    .bind(stackId, workspaceId, current.revision, ...access.values)
    .first<Row>();
  return acknowledgedWrite(
    db,
    workspaceId,
    actor,
    "unpublish",
    row,
    "Another window changed this stack before it unpublished. Reopen it.",
  );
}

export async function setArchived(
  db: D1Database,
  workspaceId: string,
  stackId: string,
  archived: boolean,
  expectedRevision: unknown,
  actor: unknown = null,
) {
  const access = writeMembership(
    workspaceId,
    actor,
    archived ? "archive" : "restore",
  );
  const current = await readStack(db, workspaceId, stackId);
  const status = archived ? "archived" : "draft";
  if (archived ? current.status === "archived" : current.status !== "archived")
    throw new StackError(
      "CONFLICT",
      archived
        ? "This stack is already archived."
        : "This stack is not archived.",
      409,
    );
  requireRevision(
    expectedRevision,
    current,
    "This stack changed in another window. Reopen it first.",
  );
  // Archiving keeps the publication recorded but stops serving it; restoring
  // returns the stack to draft so the owner chooses when it is public again.
  const row = await db
    .prepare(
      `UPDATE creator_stacks SET status = ?, revision = revision + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND workspace_id = ? AND revision = ? AND status = ?${access.sql} RETURNING *`,
    )
    .bind(
      status,
      stackId,
      workspaceId,
      current.revision,
      current.status,
      ...access.values,
    )
    .first<Row>();
  return acknowledgedWrite(
    db,
    workspaceId,
    actor,
    archived ? "archive" : "restore",
    row,
    "Another window changed this stack before it moved. Reopen it first.",
  );
}

export async function duplicateStack(
  db: D1Database,
  workspaceId: string,
  stackId: string,
  expectedRevision: unknown,
  actor: unknown = null,
) {
  const access = writeMembership(workspaceId, actor, "duplicate");
  const current = await readStack(db, workspaceId, stackId);
  requireRevision(
    expectedRevision,
    current,
    "This stack changed in another window. Reopen it before duplicating.",
  );
  const name = (current.name + " copy").slice(0, LIMITS.stackName);
  let slug = slugify(name);
  if (
    await db
      .prepare("SELECT id FROM creator_stacks WHERE slug = ?")
      .bind(slug)
      .first()
  )
    slug = collisionSlug(slug);
  const id = crypto.randomUUID();
  // Fresh identities, but the reuse relationships are preserved so a duplicated
  // stack keeps the same shared-versus-independent structure.
  const document = freshInstanceIdentities({ ...current.draft, name });
  normaliseStack(document);
  const row = await db
    .prepare(
      `INSERT INTO creator_stacks (id, workspace_id, slug, name, draft_json)
    SELECT ?, ?, ?, ?, ? FROM creator_stacks WHERE id = ? AND workspace_id = ? AND revision = ? AND status = ?${access.sql} RETURNING *`,
    )
    .bind(
      id,
      workspaceId,
      slug,
      document.name,
      JSON.stringify(document),
      stackId,
      workspaceId,
      current.revision,
      current.status,
      ...access.values,
    )
    .first<Row>();
  return acknowledgedWrite(
    db,
    workspaceId,
    actor,
    "duplicate",
    row,
    "Another window changed this stack before it duplicated. Reopen it first.",
  );
}

function freshInstanceIdentities(document: StackDocument): StackDocument {
  const remap = new Map(
    document.instances.map((instance) => [instance.id, crypto.randomUUID()]),
  );
  return {
    ...document,
    instances: document.instances.map((instance) => ({
      ...instance,
      id: remap.get(instance.id) ?? instance.id,
      binding: {
        mode: instance.binding?.mode ?? "own",
        shareOf: instance.binding?.shareOf
          ? (remap.get(instance.binding.shareOf) ?? null)
          : null,
      },
    })),
  };
}

export async function deleteStack(
  db: D1Database,
  workspaceId: string,
  stackId: string,
  expectedRevision: unknown,
  actor: unknown = null,
) {
  const access = writeMembership(workspaceId, actor, "delete");
  const current = await readStack(db, workspaceId, stackId);
  requireRevision(
    expectedRevision,
    current,
    "This stack changed in another window. Reopen it before deleting.",
  );
  if (await unfinishedRemoval(db, stackId))
    throw new StackError(
      "CONFLICT",
      "Reconcile or abandon the unfinished app operation before deleting this stack.",
      409,
    );
  const row = await db
    .prepare(
      `DELETE FROM creator_stacks WHERE id = ? AND workspace_id = ? AND revision = ? AND status = ?${access.sql} RETURNING *`,
    )
    .bind(
      stackId,
      workspaceId,
      current.revision,
      current.status,
      ...access.values,
    )
    .first<Row>();
  if (!row && actor !== null)
    requireCapability(
      await membership(db, workspaceId, actorId(actor)),
      "delete",
    );
  if (!row)
    throw lostRace(
      "Another window changed this stack before it was deleted. Reopen it first.",
    );
  // Removing the configuration also removes its publication history; the
  // response says so, because app records, media and app-owned configuration
  // are not part of this and were never deleted.
  return {
    id: current.id,
    name: current.name,
    slug: current.slug,
    removedPublications: true,
  };
}

// Public read: only an exact published revision of an exact slug is ever
// returned, and every field comes from that immutable publication snapshot.
// Draft, archived and missing stacks are indistinguishable.
export async function publicStack(db: D1Database, slug: unknown) {
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  const row = await db
    .prepare(
      "SELECT s.id, s.slug, p.revision, p.published_at, p.document_json FROM creator_stacks s JOIN creator_stack_publications p ON p.stack_id = s.id AND p.revision = s.published_revision WHERE s.slug = ? AND s.status = 'published' AND s.published_json IS NOT NULL",
    )
    .bind(slug)
    .first<Row>();
  if (!row) return null;
  return publishedView(row);
}

// Keep missing publications inside the inbox's 50-stack window. The same
// decoder as publicStack rejects invalid slugs and damaged documents.
export async function workspacePublications(db: D1Database, workspace: string) {
  const rows = await db
    .prepare(
      `SELECT s.id,s.slug,s.published_revision,p.revision,p.published_at,p.document_json
       FROM creator_stacks s LEFT JOIN creator_stack_publications p
         ON p.stack_id=s.id AND p.revision=s.published_revision
       WHERE s.workspace_id=? AND s.status='published' AND s.published_json IS NOT NULL
       ORDER BY s.updated_at DESC,s.id LIMIT 50`,
    )
    .bind(workspace)
    .all<Row>();
  if ("success" in rows && !rows.success)
    throw new StackError(
      "UNAVAILABLE",
      "The published stacks could not be read.",
    );
  return rows.results
    .filter((row) => row.published_revision === row.revision)
    .map(publishedView)
    .filter((stack): stack is PublicStack => stack !== null);
}

// The public wall lists the stacks a visitor can actually open. It repeats the
// active-publication join from publicStack, so a draft, an archive, an
// unpublished stack or a damaged snapshot never appears as a card. Newest
// publications come first, and the bound keeps one public request from reading
// an unbounded set.
export const PUBLIC_STACK_LIMIT = 100;

export async function publicStacks(
  db: D1Database,
  limit: number = PUBLIC_STACK_LIMIT,
) {
  if (!positiveInteger(limit) || limit > PUBLIC_STACK_LIMIT)
    throw new StackError("INVALID", "Choose a valid stack list size.");
  const { results } = await db
    .prepare(
      "SELECT s.id, s.slug, p.revision, p.published_at, p.document_json FROM creator_stacks s JOIN creator_stack_publications p ON p.stack_id = s.id AND p.revision = s.published_revision WHERE s.status = 'published' AND s.published_json IS NOT NULL ORDER BY p.published_at DESC, s.slug ASC LIMIT ?",
    )
    .bind(limit)
    .all<Row>();
  return (results ?? [])
    .map(publishedView)
    .filter((stack): stack is PublicStack => stack !== null);
}

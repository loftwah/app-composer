// Media capability contract: the one versioned operation set used by the native
// EmDash controls, the agent route and the Oyster/Prints adapter. Pure functions
// live here so they can be tested without a Worker runtime; the binding calls
// that touch D1, R2 or the host live in media-capability-runtime.mjs.

export const mediaCapabilityVersion = 1;
export const mediaCapabilityId = "images-and-video";
export const mediaCapabilityName = "Images & video";
export const mediaCapabilityPurpose =
  "Generate stills, reference variations and short image-to-video clips through an authorised Oyster installation, keep the owned result and import it into the app's media library.";

/** The full contract. Administration is a subset only the native owner route
 * may reach; the agent route is restricted to `mediaAgentActions`. */
export const mediaActions = [
  "status",
  "enable",
  "disable",
  "refresh",
  "generate",
  "reconcile",
  "import",
  "custody",
  "adopt",
  "grant-agent",
  "revoke-agent",
];

/** Integration setup, disable and credential/agent administration. These stay
 * owner-admin only and are never reachable through the agent route. */
export const mediaAdminActions = [
  "enable",
  "disable",
  "refresh",
  "adopt",
  "grant-agent",
  "revoke-agent",
];

/** What an admitted agent may ask for. The workspace still comes from the
 * server-side grant, never from the request body. */
export const mediaAgentActions = ["status", "generate", "reconcile", "import"];

/** The permissions an owner may put in an agent grant. Deliberately excludes
 * administration and publication: an agent can read and, when explicitly
 * granted, spend on generation. */
export const mediaAgentPermissions = ["read", "generate", "edit"];

/** Owner custody for media rows whose workspace cannot be proven. It is not a
 * workspace: the colon fails the workspace id pattern, so it can never be
 * supplied as one. */
export const mediaCustodyScope = "custody:owner";

/** A connection names Worker-secret *references*, never secret values. The
 * optional suffix lets one deployment hold independent Oyster connections for
 * separate workspaces. */
export const mediaCredentialRefs = /^OYSTER(?:_CONNECTION_[A-Z0-9_]{2,40})?$/;

export const mediaKinds = ["image", "video"];

export const mediaJobStates = [
  "intent",
  "pending",
  "completed",
  "failed",
  "refused",
  "unknown",
];

const promptLimit = 2000;
const referencePathLimit = 4096;

/** @typedef {"image" | "video"} MediaKind */
/** @typedef {{ id: string, label: string, kind: MediaKind, tier: string, maxPromptLength: number, maxReferences: number, defaultWidth: number, defaultHeight: number, maxDimension: number|null, sizes: string[]|null, video: null|{durations:number[],defaultSeconds:number,defaultResolution:string,defaultAspectRatio:string,formats:{resolution:string,aspectRatio:string,width:number,height:number}[],maxReferenceImages:number}, priceMilliunits: number }} CatalogueModel */
/** @typedef {{ models: CatalogueModel[], checkedAt: string }} Catalogue */
/** @typedef {{ requestId: string, kind: MediaKind, model: string, prompt: string, width: number, height: number, durationSeconds?: number, resolution?: string, aspectRatio?: string, referencePath: string|null }} GenerationRequest */

export class MediaContractError extends Error {
  /** @param {string} code @param {string} message @param {number} [status] */
  constructor(code, message, status = 400) {
    super(message);
    this.name = "MediaContractError";
    this.code = code;
    this.status = status;
  }
}

/** @param {string} code @param {string} message @param {number} [status] @returns {never} */
function fail(code, message, status = 400) {
  throw new MediaContractError(code, message, status);
}

/** An https origin with no credentials, path, query or fragment. */
/** @param {unknown} value */
export function normaliseHost(value) {
  if (typeof value !== "string" || !value.trim())
    fail(
      "INVALID_HOST",
      "Enter the Oyster host address, for example https://oyster.example.workers.dev",
    );
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    fail("INVALID_HOST", "The Oyster host address is not a valid URL");
  }
  if (url.protocol !== "https:" || url.username || url.password)
    fail("INVALID_HOST", "The Oyster host must be an https address without credentials");
  if (url.pathname !== "/" || url.search || url.hash)
    fail("INVALID_HOST", "Use the host origin only, without a path, query or fragment");
  return url.origin;
}

/** `media_request_` plus 21 lowercase letters or digits, as Prints requires. */
export function newRequestId(random = Math.random) {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let id = "";
  for (let index = 0; index < 21; index += 1) {
    const value = random();
    const bounded = Number.isFinite(value) ? Math.min(Math.max(value, 0), 0.999999) : 0;
    id += alphabet[Math.floor(bounded * alphabet.length)];
  }
  return "media_request_" + id;
}

export const requestIdPattern = /^media_request_[a-z0-9]{21}$/;

/** A caller may supply the idempotency identity so a transport retry cannot
 * buy a second generation. A malformed id fails closed; it is never replaced
 * silently with a fresh one. */
/** @param {unknown} value */
export function readRequestId(value, random = Math.random) {
  if (value === undefined || value === null || value === "") return newRequestId(random);
  if (typeof value !== "string" || !requestIdPattern.test(value))
    fail(
      "INVALID_REQUEST_ID",
      "The idempotency key must be a media request id, for example media_request_ followed by 21 letters or digits",
    );
  return value;
}

/** A credential reference, never a credential. */
/** @param {unknown} value */
export function readCredentialRef(value) {
  if (typeof value !== "string" || !mediaCredentialRefs.test(value.trim()))
    fail(
      "INVALID_CREDENTIAL_REF",
      "Name the Worker secret that holds the Oyster credentials: OYSTER, or OYSTER_CONNECTION_<NAME> for a separate workspace connection",
    );
  return value.trim();
}

/** A workspace id, or the reserved custody scope. Custody is never a workspace
 * and never accepted as one. */
/** @param {unknown} value */
export function readWorkspaceScope(value) {
  if (value === mediaCustodyScope) return mediaCustodyScope;
  if (typeof value !== "string" || !/^[a-z0-9-]{6,64}$/.test(value))
    fail("INVALID_WORKSPACE", "Choose a valid workspace.");
  return value;
}

/** @param {unknown} value */
export function readPrompt(value) {
  if (typeof value !== "string") fail("INVALID_PROMPT", "Write the prompt for this generation");
  const prompt = value.trim();
  if (prompt.length < 3) fail("INVALID_PROMPT", "The prompt needs at least three characters");
  if (prompt.length > promptLimit)
    fail("INVALID_PROMPT", "Keep the prompt within " + promptLimit + " characters");
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(prompt))
    fail("INVALID_PROMPT", "The prompt contains control characters");
  return prompt;
}

/** An absolute Computer path such as /media/prints/cover.png. */
/** @param {unknown} value */
export function readReferencePath(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") fail("INVALID_REFERENCE", "The reference path must be text");
  const path = value.trim();
  if (path.length > referencePathLimit) fail("INVALID_REFERENCE", "The reference path is too long");
  if (!path.startsWith("/") || path.includes("..") || path.includes("\u0000"))
    fail("INVALID_REFERENCE", "Use an absolute path on the authorised Computer");
  return path;
}

/** @param {unknown} value @param {string} label @param {number} min @param {number} max */
function finiteInteger(value, label, min, max) {
  const number = typeof value === "string" ? Number(value) : value;
  if (typeof number !== "number" || !Number.isInteger(number) || number < min || number > max)
    fail("INVALID_SETTINGS", label + " must be a whole number between " + min + " and " + max);
  return number;
}

/** @param {unknown} value @returns {Record<string, unknown>} */
export function fields(value) {
  return value && typeof value === "object" ? /** @type {Record<string, unknown>} */ (value) : {};
}

/** Flatten the runtime listModels reply into the shape this plugin stores. */
/** @param {unknown} raw @param {string} checkedAt @returns {Catalogue} */
export function readCatalogue(raw, checkedAt) {
  const payload = fields(raw);
  if (!payload || !Array.isArray(payload.models))
    fail("INVALID_CATALOGUE", "The host did not return a model catalogue", 502);
  /** @type {CatalogueModel[]} */
  const models = [];
  for (const entry of payload.models) {
    if (!entry || typeof entry !== "object") continue;
    const model = fields(entry);
    const kind = model.kind;
    if (kind !== "image" && kind !== "video") continue;
    if (typeof model.id !== "string" || !model.id) continue;
    const input = fields(model.input);
    const price = fields(model.priceEstimate);
    const video = model.video ? fields(model.video) : null;
    /** @type {unknown[]} */
    const formats = video && Array.isArray(video.formats) ? video.formats : [];
    models.push({
      id: model.id,
      label: typeof model.label === "string" ? model.label : model.id,
      kind,
      tier: typeof model.tier === "string" ? model.tier : "standard",
      maxPromptLength:
        typeof model.maxPromptLength === "number" ? model.maxPromptLength : promptLimit,
      maxReferences: typeof input.maxReferences === "number" ? input.maxReferences : 0,
      defaultWidth: typeof input.defaultWidth === "number" ? input.defaultWidth : 1024,
      defaultHeight: typeof input.defaultHeight === "number" ? input.defaultHeight : 1024,
      maxDimension: typeof input.maxDimension === "number" ? input.maxDimension : null,
      sizes: Array.isArray(model.sizes) ? model.sizes : null,
      video: video
        ? {
            durations: Array.isArray(video.durations) ? video.durations : [],
            defaultSeconds:
              typeof video.defaultSeconds === "number" ? video.defaultSeconds : 5,
            defaultResolution:
              typeof video.defaultResolution === "string" ? video.defaultResolution : "720p",
            defaultAspectRatio:
              typeof video.defaultAspectRatio === "string" ? video.defaultAspectRatio : "16:9",
            formats: formats
              .filter((format) => format && typeof format === "object")
              .map(fields)
              .map((format) => ({
                resolution: String(format.resolution ?? ""),
                aspectRatio: String(format.aspectRatio ?? ""),
                width: Number(format.width ?? 0),
                height: Number(format.height ?? 0),
              }))
              .filter((format) => format.width > 0 && format.height > 0),
            maxReferenceImages:
              typeof video.maxReferenceImages === "number" ? video.maxReferenceImages : 0,
          }
        : null,
      priceMilliunits: typeof price.costMilliunits === "number" ? price.costMilliunits : 0,
    });
  }
  if (!models.length)
    fail("INVALID_CATALOGUE", "The host returned no supported image or video models", 502);
  if (new Set(models.map((model) => model.id)).size !== models.length)
    fail("INVALID_CATALOGUE", "The host returned duplicate model IDs", 502);
  return { models, checkedAt };
}

/** Compare the same workspace connection only. Never chain old snapshots. */
/** @param {Catalogue | null} previous @param {Catalogue} next */
export function catalogueChanges(previous, next) {
  if (!previous) return null;
  const before = new Map(previous.models.map((model) => [model.id, model]));
  const after = new Map(next.models.map((model) => [model.id, model]));
  const changed = [];
  for (const [id, model] of after) {
    const old = before.get(id);
    if (!old) continue;
    const fields = /** @type {(keyof CatalogueModel)[]} */ (Object.keys(model)).filter(
      (key) => JSON.stringify(model[key]) !== JSON.stringify(old[key]),
    );
    if (fields.length)
      changed.push({ id, fields, previousPrice: old.priceMilliunits, price: model.priceMilliunits });
  }
  return {
    since: previous.checkedAt,
    added: [...after.keys()].filter((id) => !before.has(id)),
    removed: [...before.keys()].filter((id) => !after.has(id)),
    changed,
  };
}

/** 100,000 milliunits = US$1, matching Prints' own formatMoney. */
/** @param {number | null} milliunits */
export function formatCost(milliunits) {
  if (milliunits === null || !Number.isFinite(milliunits) || milliunits < 0) return "Unknown cost";
  if (milliunits === 0) return "US$0";
  const dollars = milliunits / 100_000;
  return "US$" + dollars.toFixed(dollars < 0.1 ? 3 : 2);
}

/** @param {unknown} input @param {Catalogue} catalogue @returns {GenerationRequest} */
export function readGeneration(input, catalogue) {
  const body = fields(input);
  const kind = body.kind;
  if (kind !== "image" && kind !== "video") fail("INVALID_KIND", "Choose an image or a video");
  const modelId = typeof body.model === "string" ? body.model.trim() : "";
  const model = catalogue.models.find((entry) => entry.id === modelId);
  if (!model) fail("UNKNOWN_MODEL", "That model is not in the host's current catalogue");
  if (model.kind !== kind) fail("WRONG_MODEL_KIND", "That model does not make " + kind);
  const prompt = readPrompt(body.prompt);
  if (prompt.length > model.maxPromptLength)
    fail("PROMPT_TOO_LONG", "This model accepts at most " + model.maxPromptLength + " characters");
  const referencePath = readReferencePath(body.referencePath);
  if (referencePath && model.maxReferences < 1)
    fail("REFERENCES_UNSUPPORTED", "This model does not accept reference images");
  const requestedWidth = body.width ?? model.defaultWidth;
  const requestedHeight = body.height ?? model.defaultHeight;
  const width = finiteInteger(requestedWidth, "Width", 256, 4096);
  const height = finiteInteger(requestedHeight, "Height", 256, 4096);
  if (model.maxDimension && (width > model.maxDimension || height > model.maxDimension))
    fail(
      "DIMENSIONS_UNSUPPORTED",
      "This model's largest dimension is " + model.maxDimension + " pixels",
    );
  /** @type {GenerationRequest} */
  const request = {
    requestId: readRequestId(body.requestId),
    kind,
    model: model.id,
    prompt,
    width,
    height,
    referencePath,
  };
  if (kind === "video") {
    const video = model.video;
    if (!video) fail("VIDEO_UNSUPPORTED", "That model does not make video");
    const duration = finiteInteger(
      body.durationSeconds ?? video.defaultSeconds,
      "Duration",
      1,
      30,
    );
    if (video.durations.length && !video.durations.includes(duration))
      fail(
        "DURATION_UNSUPPORTED",
        "This model supports " + video.durations.join(", ") + " second clips",
      );
    const resolution =
      typeof body.resolution === "string" && body.resolution
        ? body.resolution
        : video.defaultResolution;
    const format = video.formats.find((entry) => entry.resolution === resolution);
    if (!format) fail("RESOLUTION_UNSUPPORTED", "That resolution is not in this model's catalogue");
    request.durationSeconds = duration;
    request.resolution = resolution;
    request.aspectRatio = format.aspectRatio;
    request.width = format.width;
    request.height = format.height;
  }
  return request;
}

/** @param {GenerationRequest} request @param {CatalogueModel} model */
export function estimateCostMilliunits(request, model) {
  return model.priceMilliunits;
}

/** The exact JS the host's code sandbox runs. Values that reach a user are
 * embedded as JSON literals, never string-concatenated into code. */
/** @param {GenerationRequest} request */
export function generateImageCode(request) {
  return generationCode(request, "generateImage");
}

/** @param {GenerationRequest} request */
export function generateVideoCode(request) {
  return generationCode(request, "generateVideo");
}

/** @param {GenerationRequest} request @param {"generateImage" | "generateVideo"} method */
function generationCode(request, method) {
  const settings = {
    model: request.model,
    prompt: request.prompt,
    width: request.width,
    height: request.height,
    ...(method === "generateVideo" ? {
      durationSeconds: request.durationSeconds,
      resolution: request.resolution,
      aspectRatio: request.aspectRatio,
    } : {}),
    ...(request.referencePath ? { references: [{ path: request.referencePath }] } : {}),
  };
  return (
    "const request = " +
    JSON.stringify({ requestId: request.requestId, settings }) +
    ";\n" +
    "for (let attempt = 0; attempt < 3; attempt += 1) {\n" +
    "  const reply = await env.PRINTS." + method + "(request);\n" +
    "  if (reply && reply.retryAfterMs) { await new Promise((done) => setTimeout(done, Math.min(reply.retryAfterMs, 5000))); continue; }\n" +
    "  return reply;\n" +
    "}\n" +
    'return { error: "pending", stage: "budget", retryable: true };'
  );
}

/** The host returns MCP content blocks; execute returns one JSON text block. */
/** @param {unknown} result */
export function readExecuteReply(result) {
  const blocks = fields(result).content;
  if (!Array.isArray(blocks) || !blocks.length)
    fail("EMPTY_REPLY", "The host returned no result", 502);
  const texts = blocks
    .filter(
      (block) =>
        block &&
        typeof block === "object" &&
        block.type === "text" &&
        typeof block.text === "string",
    )
    .map((block) => block.text);
  if (!texts.length) fail("EMPTY_REPLY", "The host returned no text result", 502);
  const text = texts.join("\n");
  /** @type {unknown} */
  let payload = null;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = text;
  }
  return { payload, text };
}

/** A refusal is any reply that carries an `error` code from Prints or Media. */
/** @param {unknown} input */
export function readRefusal(input) {
  const payload = fields(input);
  if (typeof payload.error !== "string" || !payload.error) return null;
  const message =
    typeof payload.message === "string" && payload.message
      ? payload.message
      : "The host refused this request (" + payload.error + ")";
  return { code: payload.error, message };
}

/** Extract the JSON-RPC reply from a streamable-HTTP body (JSON or SSE). */
/** @param {string} text @param {string | number} id @returns {unknown} */
export function readJsonRpcReply(text, id) {
  const trimmed = (text ?? "").trim();
  if (!trimmed) fail("EMPTY_REPLY", "The host returned an empty MCP reply", 502);
  const candidates = [];
  if (trimmed.startsWith("{")) candidates.push(trimmed);
  for (const line of trimmed.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const value = line.slice(5).trim();
    if (value) candidates.push(value);
  }
  for (const candidate of candidates.reverse()) {
    try {
      const message = fields(JSON.parse(candidate));
      if (message.id !== id) continue;
      if (message.error) {
        const detail = fields(message.error).message;
        fail("HOST_ERROR", typeof detail === "string" ? detail : "The host refused the MCP call", 502);
      }
      if (message.result !== undefined) return message.result;
    } catch (error) {
      if (error instanceof MediaContractError) throw error;
    }
  }
  fail("UNREADABLE_REPLY", "The host's MCP reply could not be read", 502);
}

/** @param {Record<string, unknown> | null} row */
export function readStatusRow(row) {
  const record = row ?? {};
  const enabled = Number(record.enabled) === 1;
  /** @type {Catalogue | null} */
  let catalogue = null;
  if (typeof record.models_json === "string" && record.models_json) {
    try {
      const parsed = JSON.parse(record.models_json);
      if (parsed && Array.isArray(parsed.models) && parsed.models.length) catalogue = parsed;
    } catch {
      catalogue = null;
    }
  }
  return {
    enabled,
    host: typeof record.host === "string" ? record.host : "",
    installation:
      typeof record.installation === "string" && record.installation
        ? record.installation
        : "prints",
    catalogue,
    configuredAt: typeof record.updated_at === "string" ? record.updated_at : null,
    updatedBy: typeof record.updated_by === "string" ? record.updated_by : null,
  };
}

/** The wire shape of one workspace connection. A credential reference is not a
 * credential: the matching `_ORIGIN` / `_OWNER_KEY` values never leave Worker
 * secrets, D1 or a response body. */
/** @param {Record<string, unknown> | null} row */
export function connectionView(row) {
  const status = readStatusRow(row);
  return {
    ...status,
    id: typeof row?.connection_id === "string" ? row.connection_id : null,
    workspaceId: typeof row?.workspace_id === "string" ? row.workspace_id : null,
    label: typeof row?.label === "string" ? row.label : "",
    credentialRef: typeof row?.credential_ref === "string" ? row.credential_ref : "",
    credentialScope:
      row?.credential_scope === "deployment-legacy" ? "deployment-legacy" : "workspace",
    revision: typeof row?.revision === "number" && Number.isInteger(row.revision) ? row.revision : 1,
  };
}

/** A connection may be used only while the workspace owner has it switched on.
 * `disable` is the workspace's revocation: it stops new work and retained-result
 * reads without deleting jobs, imports or the independent host. */
/** @param {ReturnType<typeof connectionView> | null} connection @returns {connection is ReturnType<typeof connectionView>} */
export function connectionEligible(connection) {
  return Boolean(connection && connection.enabled);
}

/**
 * @typedef {{id:string,workspace_id:string|null,scope:string,connection_id:string|null,
 * connection_revision:number,request_id:string,kind:MediaKind,state:string,prompt:string,model:string,
 * settings_json:string,reference_path:string|null,cost_milliunits:number|null,output_json:string|null,
 * error_code:string|null,created_at:string,updated_at:string,created_by:string,
 * adopted_from:string|null,adopted_at:string|null,adopted_by:string|null,
 * imported_key:string|null,imported_sha256:string|null,imported_bytes:number|null,imported_format:string|null}} MediaJobRow
 * @param {MediaJobRow} row
 */
export function jobView(row) {
  let settings = {};
  try {
    settings = JSON.parse(row.settings_json);
  } catch {}
  let output = null;
  try {
    output = row.output_json ? JSON.parse(row.output_json) : null;
  } catch {}
  return {
    id: row.id,
    workspaceId: typeof row.workspace_id === "string" ? row.workspace_id : null,
    scope: row.scope === "custody" ? "custody" : "workspace",
    connectionId: typeof row.connection_id === "string" ? row.connection_id : null,
    requestId: row.request_id,
    kind: row.kind,
    state: row.state,
    prompt: row.prompt,
    model: row.model,
    settings,
    referencePath: row.reference_path,
    cost: { milliunits: row.cost_milliunits, label: formatCost(row.cost_milliunits) },
    output,
    errorCode: row.error_code,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.created_by,
    adoptedFrom: typeof row.adopted_from === "string" ? row.adopted_from : null,
    adoptedAt: typeof row.adopted_at === "string" ? row.adopted_at : null,
    adoptedBy: typeof row.adopted_by === "string" ? row.adopted_by : null,
    imported: row.imported_key
      ? {
          key: row.imported_key,
          sha256: row.imported_sha256,
          bytes: row.imported_bytes,
          format: row.imported_format,
        }
      : null,
  };
}

/** What the panel says about a disabled capability. Retention is the default;
 * deleting owned media is always a separate, explicit operation. */
export const disableNote =
  "New requests stop for this workspace only. Existing jobs, imported media and the Oyster host keep their data. The host is independently reachable and keeps its own access; this switch does not delete either side.";

export const enableNote =
  "Enabling stores this workspace's host address and checks its live model catalogue. It does not buy credit, start a container or generate anything. A generation spends the host owner's provider balance and is shown with its estimate before you send it.";

/** Legacy rows kept in owner custody. Nothing is guessed or discarded. */
export const custodyNote =
  "These jobs predate workspace scoping, so no workspace owns them. They are retained unchanged under owner custody. Reopen one only by adopting it into a workspace you own, which records the previous scope, you and the time. Adoption never calls the provider.";

/** The bounded owner-only transition for the pre-#599 credential path. */
export const agentNote =
  "A workspace token admits one workspace and only the actions its owner granted. The deployment-wide media agent token no longer grants workspace media access: issue a workspace grant, then replace the agent's token. Only a hash is stored and the token is shown once.";

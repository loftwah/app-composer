// MIT. Checked native administration and domain source.
import { profileConfiguration } from "./miniapp-profile-settings-fields.mjs";
import { identityFieldsFrom } from "./miniapp-profile-identity.mjs";
import {
  profileSettingsCommand,
  profileSettingsResult,
} from "./miniapp-profile-settings.mjs";
import { manageMiniappCollection } from "./miniapp-collection.ts";
import {
  achievementCommand,
  achievementCollection,
} from "./miniapp-achievements.mjs";
import { tagCommand } from "./miniapp-tags.mjs";
import { tagCollection } from "./miniapp-tag-fields.mjs";
import {
  globalAppSettings as appSettings,
  validateAppSettingValue,
} from "./app-settings.mjs";
import { shareCardCommand, shareCardSnapshot } from "./miniapp-share-card.mjs";
import { postcardCapacity } from "./postcard-capacity.ts";
import { checkPostcardJourney } from "./postcard-journey.ts";

export interface MiniappContext {
  user?: { id?: string; role: number };
  request: Request;
  input: unknown;
}
export interface ReferenceApp {
  commit: string;
  origin: string;
}
export type ReferenceApps = Record<"guestbook" | "showcase", ReferenceApp>;
export interface NativeAppItem extends Record<string, unknown> {
  id: string;
  status: string;
}
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const appService = (
  value: unknown,
): value is { fetch(request: Request): Promise<Response> } =>
  record(value) && typeof value.fetch === "function";
const appItem = (value: unknown): value is NativeAppItem =>
  record(value) &&
  typeof value.id === "string" &&
  typeof value.status === "string" &&
  [
    "caption",
    "author",
    "title",
    "description",
    "provider",
    "item_id",
    "url",
    "icon",
    "group",
    "sourceState",
    "created_at",
  ].every(
    (key) =>
      value[key] === undefined ||
      value[key] === null ||
      typeof value[key] === "string",
  );
// Saved layouts may outlive a reviewed list of choices. Validate their JSON
// types without replacing app-owned optional fields or coercing saved values.
const snapshotConfig = (
  app: "guestbook" | "showcase",
  value: unknown,
): value is Record<string, unknown> =>
  record(value) &&
  appSettings[app].fields.every(
    (field) =>
      value[field.key] === undefined || typeof value[field.key] === "string",
  ) &&
  (value.submissionsPaused === undefined ||
    typeof value.submissionsPaused === "boolean");
async function responseJSON(
  response: Response,
  limit: number,
): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw Error("Missing app response.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) {
        await reader.cancel();
        throw Error("Oversized app response.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

const origin = "https://composer.loftwah.com";
const appId = (value: unknown): value is "guestbook" | "showcase" =>
  value === "guestbook" || value === "showcase";
const siteId = (value: unknown): value is "operator" | "creator-hub" =>
  value === undefined || value === "operator" || value === "creator-hub";
const referenceApp = (value: unknown): value is ReferenceApp =>
  record(value) &&
  typeof value.commit === "string" &&
  /^[a-f0-9]{40}$/.test(value.commit) &&
  typeof value.origin === "string" &&
  (() => {
    try {
      const url = new URL(value.origin);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        url.pathname === "/" &&
        url.search === "" &&
        url.hash === ""
      );
    } catch {
      return false;
    }
  })();
const identifier = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(value);
const text = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;
const fail = (code: string, message: string) => ({ ok: false, code, message });
interface LinkFields extends Record<string, unknown> {
  title: string;
  description: string;
  url: string;
  status: string;
}
const linkFields = (value: unknown, maxURL = 2048): value is LinkFields => {
  if (
    !record(value) ||
    !text(value.title, 100) ||
    typeof value.description !== "string" ||
    value.description.length > 240 ||
    typeof value.url !== "string" ||
    value.url.length > maxURL ||
    typeof value.status !== "string" ||
    !["draft", "published", "hidden"].includes(value.status)
  )
    return false;
  try {
    const url = new URL(value.url);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.href.length <= maxURL
    );
  } catch {
    return false;
  }
};

// The host authenticates first. This second boundary refuses machine tokens,
// non-admin users, preview, arbitrary targets and imported execution instructions.
export async function manageMiniapps(
  ctx: MiniappContext,
  runtime: unknown,
  pins: Record<string, string>,
  referenceApps?: ReferenceApps,
) {
  if (!ctx.user || ctx.user.role !== 50)
    return fail("FORBIDDEN", "An invited Composer administrator is required.");
  if (!record(runtime) || runtime.PUBLIC_ORIGIN !== origin)
    return fail(
      "UNAVAILABLE",
      "Mini-app administration is disconnected in this environment.",
    );
  const request = ctx.request;
  if (request.headers.get("Origin") && request.headers.get("Origin") !== origin)
    return fail("FORBIDDEN", "Open this action from Composer administration.");
  const command = ctx.input;
  if (!record(command))
    return fail("INVALID", "Choose a supported app action.");
  const action = typeof command.action === "string" ? command.action : "";
  const collection = [
    "collection-sources",
    "collection-items",
    "collection-check",
    "collection-invitation",
    "collection-invitation-set",
    "feature-resource",
  ].includes(action);
  const reading =
    action === "postcard-journey" ||
    action === "snapshot" ||
    action === "preview" ||
    (action === "share-card" && command.operation === "snapshot") ||
    (collection &&
      !["feature-resource", "collection-invitation-set"].includes(action)) ||
    (action === "profile-settings" && command.operation === "export");
  if (request.method !== (reading ? "GET" : "POST"))
    return fail("METHOD", "This action uses a different request method.");
  if (
    !reading &&
    (request.headers.get("Origin") !== origin ||
      request.headers.get("X-EmDash-Request") !== "1")
  )
    return fail("FORBIDDEN", "Refresh Composer administration before saving.");
  const app = command.app;
  if (!appId(app)) return fail("INVALID", "Choose Guestbook or Linkarooie.");
  if (!siteId(command.site))
    return fail(
      "INVALID",
      "Choose the operator pair or the Creator Hub reference.",
    );
  const site = command.site === "creator-hub" ? "creator-hub" : "operator";
  const reference = site === "creator-hub";
  const referenceAppPin =
    reference && referenceApps ? referenceApps[app] : undefined;
  if (
    reference &&
    (!record(referenceApps) ||
      !referenceApp(referenceApps.guestbook) ||
      !referenceApp(referenceApps.showcase))
  )
    return fail(
      "UNAVAILABLE",
      "The Creator Hub reference connection is not configured for this deployment.",
    );
  if (action === "postcard-journey") {
    if (!reference || app !== "guestbook")
      return fail(
        "INVALID",
        "Choose the Creator Hub reference Guestbook for this check.",
      );
    return { ok: true, observation: await checkPostcardJourney() };
  }
  if (collection && reference)
    return fail(
      "INVALID",
      "Saved visitor-book collection controls remain on the operator pair. Manage this reference contribution in Here / there and feature it in Linkarooie.",
    );
  if (collection)
    return manageMiniappCollection(
      {
        ...ctx,
        user: ctx.user.id
          ? { id: ctx.user.id, role: ctx.user.role }
          : undefined,
      },
      runtime,
      pins,
    );
  let path: string, body: Record<string, unknown> | null | undefined;
  if (action === "restore-collection" && app === "showcase" && !reference) {
    if (
      request.headers.has("Authorization") ||
      !record(command.restore) ||
      !["apply", "review"].includes(String(command.restore.action)) ||
      new TextEncoder().encode(JSON.stringify(command.restore)).length > 1048576
    )
      return fail(
        "INVALID",
        "Choose a supported collection file from your signed-in editor.",
      );
    body = command.restore;
    path = "/api/restore-collection";
  } else if (action === "snapshot") path = "/api/export";
  else if (action === "share-card" && app === "showcase") {
    try {
      body = shareCardCommand(command);
    } catch {
      return fail(
        "INVALID",
        "Choose a supported profile image receipt and refresh its saved revision.",
      );
    }
    path = "/api/share-card";
  } else if (
    action === "profile-settings" &&
    app === "showcase" &&
    appSettings.showcase.profileSettings?.version === 1
  ) {
    const { app: _ignored, action: _outer, site: _site, ...values } = command;
    try {
      body = profileSettingsCommand(values);
    } catch {
      return fail(
        "INVALID",
        "Choose a supported profile settings file and review it before applying.",
      );
    }
    path = "/api/profile-settings";
  } else if (
    action === "tag" &&
    app === "showcase" &&
    appSettings.showcase.tagCollection?.version === 1
  ) {
    const {
      app: _ignored,
      action: _outer,
      site: _site,
      operation,
      ...values
    } = command;
    try {
      body = tagCommand({ action: operation, ...values });
    } catch {
      return fail("INVALID", "Check the tag fields and current revision.");
    }
    path = "/api/tags";
  } else if (
    action === "achievement" &&
    app === "showcase" &&
    appSettings.showcase.achievementCollection?.version === 1
  ) {
    const {
      app: _ignored,
      action: _outer,
      site: _site,
      operation,
      ...values
    } = command;
    try {
      body = achievementCommand({ action: operation, ...values });
    } catch {
      return fail(
        "INVALID",
        "Check the achievement fields and current revision.",
      );
    }
    path = "/api/achievements";
  } else if (
    action === "preview" &&
    app === "guestbook" &&
    identifier(command.id)
  )
    path = "/media/" + command.id;
  else if (
    action === "settings" &&
    text(command.title, 80) &&
    typeof command.intro === "string" &&
    command.intro.length <= 240 &&
    typeof command.theme === "string" &&
    (["daylight", "midnight"].includes(command.theme) ||
      (app === "showcase" && !reference && command.theme === "system")) &&
    typeof command.layout === "string" &&
    appSettings[app].fields
      .find((field) => field.key === "layout")
      ?.options?.includes(command.layout)
  ) {
    path = "/api/config";
    body = {};
    try {
      if (app === "showcase" && !reference) {
        Object.assign(body, identityFieldsFrom(command));
        if (command.expectedIdentity !== undefined) {
          if (
            typeof command.expectedIdentity !== "string" ||
            !/^[a-f0-9]{64}$/.test(command.expectedIdentity)
          )
            throw Error("Review current profile first.");
          body.expectedIdentity = command.expectedIdentity;
        }
        if (command.bluesky !== undefined)
          body.bluesky = profileConfiguration(command).bluesky;
      }
      if (app === "guestbook" && command.changedFields !== undefined) {
        if (
          !Array.isArray(command.changedFields) ||
          !command.changedFields.every((key) =>
            appSettings.guestbook.fields.some((field) => field.key === key),
          )
        )
          return fail("INVALID", "Check the changed settings.");
        body.changedFields = command.changedFields;
      }
      for (const field of appSettings[app].fields) {
        if (
          field.key === "theme" &&
          app === "showcase" &&
          command.theme === "system" &&
          !reference
        ) {
          body.theme = "system";
          continue;
        }
        if (Object.hasOwn(command, field.key))
          body[field.key] = validateAppSettingValue(
            field,
            command[field.key],
            appSettings[app].name,
          );
      }
    } catch {
      return fail(
        "INVALID",
        "Check the profile text and use supported HTTPS social addresses.",
      );
    }
  } else if (
    action === "moderate" &&
    app === "guestbook" &&
    identifier(command.id) &&
    typeof command.status === "string" &&
    ["approved", "hidden", "rejected"].includes(command.status)
  ) {
    const revision = command.revision;
    if (
      revision !== undefined &&
      (typeof revision !== "number" ||
        !Number.isSafeInteger(revision) ||
        revision < 1)
    )
      return fail("INVALID", "Refresh the contribution before reviewing it.");
    path = "/api/moderate";
    body = { id: command.id, status: command.status, revision };
  } else if (
    action === "upload" &&
    app === "guestbook" &&
    text(command.caption, 160) &&
    typeof command.author === "string" &&
    command.author.length <= 60 &&
    command.consent === true &&
    typeof command.png === "string" &&
    command.png.length <= 1400000 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(command.png)
  ) {
    path = "/api/upload";
    body = {
      caption: command.caption,
      author: command.author,
      consent: true,
      png: command.png,
    };
  } else if (
    action === "card" &&
    app === "showcase" &&
    identifier(command.id) &&
    typeof command.status === "string" &&
    ["draft", "published", "hidden"].includes(command.status)
  ) {
    path = "/api/cards";
    body = { id: command.id, status: command.status };
  } else if (
    action === "edit-link" &&
    app === "showcase" &&
    identifier(command.id) &&
    linkFields(command) &&
    linkFields(command.expected, 24576) &&
    Object.keys(command.expected).length === 4
  ) {
    path = "/api/cards";
    body = {
      id: command.id,
      title: command.title,
      description: command.description,
      url: command.url,
      status: command.status,
      expected: {
        title: command.expected.title,
        description: command.expected.description,
        url: command.expected.url,
        status: command.expected.status,
      },
    };
  } else if (
    action === "feature" &&
    app === "showcase" &&
    identifier(command.item)
  ) {
    path = "/api/cards";
    body = { item: command.item, status: "published" };
  } else if (
    action === "link" &&
    app === "showcase" &&
    text(command.title, 100) &&
    typeof command.description === "string" &&
    command.description.length <= 240 &&
    typeof command.url === "string" &&
    command.url.length <= 2048
  ) {
    try {
      const url = new URL(command.url);
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.href.length > 2048
      )
        throw Error();
    } catch {
      return fail(
        "INVALID",
        "Choose an HTTPS link up to 2048 characters without embedded credentials.",
      );
    }
    path = "/api/cards";
    body = {
      title: command.title,
      description: command.description,
      url: command.url,
      status: "draft",
    };
  } else if (
    action === "presentation" &&
    app === "showcase" &&
    identifier(command.id) &&
    typeof command.pinned === "boolean" &&
    typeof command.icon === "string" &&
    appSettings.showcase.cardPresentation?.icons.includes(command.icon)
  ) {
    if (
      command.group !== undefined &&
      (typeof command.group !== "string" ||
        (command.group !== "" &&
          !appSettings.showcase.cardCollection?.groups.includes(command.group)))
    )
      return fail("INVALID", "Choose a supported link group.");
    path = "/api/presentation";
    body = {
      id: command.id,
      pinned: command.pinned,
      icon: command.icon,
      ...(command.group !== undefined ? { group: command.group } : {}),
    };
  } else if (
    action === "reorder" &&
    app === "showcase" &&
    Array.isArray(command.ids) &&
    command.ids.length <= (appSettings.showcase.cardCollection?.limit ?? 8) &&
    command.ids.every(identifier) &&
    new Set(command.ids).size === command.ids.length
  ) {
    path = "/api/reorder";
    const expected = command.expectedOrder;
    const ids = new Set(command.ids);
    if (
      !Array.isArray(expected) ||
      expected.length !== ids.size ||
      !expected.every((id) => ids.has(id)) ||
      new Set(expected).size !== ids.size
    )
      return fail("INVALID", "Refresh apps before moving a card.");
    body = { ids: command.ids, expectedOrder: expected };
  } else
    return fail("INVALID", "Check the fields and choose a supported action.");
  const binding = (reference ? "CREATOR_HUB_" : "") + app.toUpperCase();
  const service = runtime[binding],
    token = runtime[binding + "_OWNER_TOKEN"];
  if (
    !appService(service) ||
    typeof token !== "string" ||
    !token ||
    token.length > 4096
  )
    return fail(
      "UNAVAILABLE",
      "This app needs its server-side owner connection. Ask your agent to check it.",
    );
  const selectedPins = reference
    ? {
        guestbook: referenceApps!.guestbook.commit,
        showcase: referenceApps!.showcase.commit,
      }
    : pins;
  const send = (route: string, init: RequestInit = {}) =>
    service.fetch(
      new Request(
        (reference ? referenceAppPin!.origin : origin) + "/" + app + route,
        {
          redirect: "manual",
          signal: AbortSignal.timeout(8000),
          ...init,
        },
      ),
    );
  try {
    const identity = await send("/build.json");
    if (!identity.ok)
      return fail(
        "UNAVAILABLE",
        "The connected app could not be verified. Refresh before retrying.",
      );
    const build = await responseJSON(identity, 16384);
    const expectedRevision = selectedPins[app];
    if (
      !record(build) ||
      build.app !== app ||
      build.dataVersion !== 1 ||
      typeof build.revision !== "string" ||
      !/^[a-f0-9]{40}$/.test(build.revision) ||
      typeof expectedRevision !== "string" ||
      !/^[a-f0-9]{40}$/.test(expectedRevision)
    )
      return fail(
        "SOURCE",
        "The connected app could not confirm its app identity and data version. Ask your agent to check the selected deployment.",
      );
    if (build.revision !== expectedRevision)
      return fail(
        "SOURCE",
        `The connected app is serving ${build.revision}. This deployment expects reviewed source ${expectedRevision}. Ask your agent to compare the two revisions before managing this app.`,
      );
    const response = await send(path, {
      method: reading ? "GET" : "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        ...(app === "guestbook" && action === "snapshot"
          ? { "X-Guestbook-Capacity": "1" }
          : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
      if (action === "restore-collection")
        return response.status === 409
          ? fail(
              "CONFLICT",
              "The saved collection or source changed. Refresh and review the file again.",
            )
          : fail(
              "INVALID",
              "Check the file, current access and saved state before another review.",
            );
      if (action === "share-card") {
        return fail(
          response.status === 409
            ? "CONFLICT"
            : reading
              ? "UNAVAILABLE"
              : "UNCONFIRMED",
          response.status === 409
            ? "The profile or its image changed. Refresh and prepare a new card; your edits are retained."
            : "The profile image result could not be confirmed. Check the saved image before retrying.",
        );
      }
      if (action === "profile-settings") {
        if (response.status === 409)
          return fail(
            "CONFLICT",
            "Profile settings changed. Review the file against the saved settings again.",
          );
        if (response.status >= 500)
          return fail(
            command.operation === "apply" ? "UNCONFIRMED" : "UNAVAILABLE",
            "The settings result could not be confirmed. Review the saved settings before continuing.",
          );
        if (response.status === 400)
          return fail(
            "INVALID",
            "Check the settings file and its supported fields.",
          );
      }
      if (action === "tag") {
        if (response.status === 409)
          return fail(
            "CONFLICT",
            "Tags changed. Compare the saved version before saving again.",
          );
        if (response.status >= 500)
          return fail(
            "UNCONFIRMED",
            "The save could not be confirmed. Refresh tags before retrying.",
          );
        if (response.status === 400)
          return fail(
            "INVALID",
            "Check the tag fields. Nothing was resubmitted.",
          );
      }
      if (action === "achievement") {
        if (response.status === 409)
          return fail(
            "CONFLICT",
            "Achievements changed. Compare the saved version before saving again.",
          );
        if (response.status >= 500)
          return fail(
            "UNCONFIRMED",
            "The save could not be confirmed. Refresh achievements before retrying.",
          );
        if (response.status === 400)
          return fail(
            "INVALID",
            "Check the achievement fields. Nothing was resubmitted.",
          );
      }
      if (action === "moderate" && response.status === 409)
        return fail(
          "CONFLICT",
          "This contribution changed. Refresh apps and review it again.",
        );
      if (action === "reorder" && response.status === 409)
        return fail(
          "CONFLICT",
          "The card order changed. Review the latest order before moving a card again.",
        );
      if (action === "edit-link" && response.status === 409)
        return fail(
          "CONFLICT",
          "This link changed. Compare the saved link before saving your edits.",
        );
      return fail(
        "APP",
        (
          {
            401: "The owner connection was refused. Ask your agent to check it.",
            403: "The app refused this action. Check its owner settings.",
            404: "This item is no longer available. Refresh the app.",
            409: "The collection changed or reached its limit. Refresh before retrying.",
            429: "The app has reached its temporary limit. Try again later.",
          } as Record<number, string>
        )[response.status] ||
          "The app could not complete this action. Refresh before retrying.",
      );
    }
    if (action === "preview") {
      if (response.headers.get("Content-Type") !== "image/png")
        return fail("MEDIA", "This preview is unavailable.");
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength > 1048576)
        return fail("MEDIA", "This preview exceeds the supported size.");
      let binary = "";
      for (const byte of new Uint8Array(bytes))
        binary += String.fromCharCode(byte);
      return { ok: true, png: btoa(binary) };
    }
    if (action === "restore-collection") {
      const reply = await responseJSON(response, 1048576);
      if (!record(reply) || reply.ok !== true)
        return fail("APP", "Check the saved collection before trying again.");
      if (body?.action === "apply" && reply.restored === true)
        return { ok: true, restored: true };
      if (body?.action === "review" && record(reply.review))
        return { ok: true, review: reply.review };
      return fail("APP", "The collection result could not be confirmed.");
    }
    if (action === "profile-settings") {
      try {
        return profileSettingsResult(
          typeof command.operation === "string" ? command.operation : "",
          await responseJSON(response, 65536),
          body,
        );
      } catch {
        return fail(
          command.operation === "apply" ? "UNCONFIRMED" : "APP",
          "The app returned an incompatible settings result. Review the saved settings before continuing.",
        );
      }
    }
    if (action === "share-card") {
      const snapshot = shareCardSnapshot(await responseJSON(response, 32768));
      return { ok: true, ...snapshot };
    }
    const result = await responseJSON(
      response,
      action === "snapshot" ? Infinity : action === "tag" ? 192 * 1024 : 65536,
    );
    if (!record(result)) throw Error("Incompatible app response.");
    if (action === "snapshot") {
      if (
        result.dataVersion !== 1 ||
        !snapshotConfig(app, result.config) ||
        (app === "guestbook"
          ? !Array.isArray(result.items) || !result.items.every(appItem)
          : !Array.isArray(result.cards) || !result.cards.every(appItem))
      )
        return fail(
          "APP",
          "The app returned an incompatible management response.",
        );
      let achievements: {
        achievementCollection?: ReturnType<typeof achievementCollection> | null;
        achievementProblem?: string;
      } = {};
      if (
        app === "showcase" &&
        appSettings.showcase.achievementCollection?.version === 1
      ) {
        try {
          achievements = {
            achievementCollection: achievementCollection(
              result.achievementCollection,
            ),
          };
        } catch {
          achievements = {
            achievementCollection: null,
            achievementProblem: "review_required",
          };
        }
      }
      let tags: {
        tagCollection?: ReturnType<typeof tagCollection> | null;
        tagProblem?: string;
      } = {};
      if (
        app === "showcase" &&
        appSettings.showcase.tagCollection?.version === 1
      ) {
        try {
          tags = { tagCollection: tagCollection(result.tagCollection) };
        } catch {
          tags = { tagCollection: null, tagProblem: "review_required" };
        }
      }
      const items = app === "guestbook" ? result.items : result.cards;
      if (!Array.isArray(items) || !items.every(appItem))
        throw Error("Incompatible app items.");
      return {
        ok: true,
        app,
        site,
        revision: selectedPins[app],
        ...(app === "guestbook" && result.capacity !== undefined
          ? {
              capacity: postcardCapacity(
                result.capacity,
                site,
                expectedRevision,
              ),
            }
          : {}),
        ...achievements,
        ...tags,
        config:
          app === "showcase" &&
          !reference &&
          record(result.coverage) &&
          typeof result.coverage.identityRevision === "string"
            ? {
                ...result.config,
                expectedIdentity: result.coverage.identityRevision,
              }
            : result.config,
        items:
          app === "guestbook"
            ? items
                .filter((item) => item.status !== "deleted")
                .sort((a, b) =>
                  String(b.created_at ?? "").localeCompare(
                    String(a.created_at ?? ""),
                  ),
                )
                .slice(0, 200)
            : items.slice(0, appSettings.showcase.cardCollection?.limit ?? 8),
      };
    }
    if (
      (result.id !== undefined &&
        result.id !== null &&
        typeof result.id !== "string") ||
      (result.ok !== true && (typeof result.id !== "string" || !result.id))
    )
      throw Error("Incompatible app receipt.");
    return { ok: true, id: result.id ?? null };
  } catch {
    return fail(
      action === "achievement" ||
        (action === "share-card" && !reading) ||
        action === "tag" ||
        (action === "profile-settings" && command.operation === "apply")
        ? "UNCONFIRMED"
        : "UNAVAILABLE",
      "The app connection was interrupted. Refresh to check the result before retrying.",
    );
  }
}

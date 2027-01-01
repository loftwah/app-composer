// Reviewed build facts for the independent apps App Composer can hand to an
// agent. Each fact comes from that app's own repository at the pinned commit:
// its wrangler configuration, its manifest and its documented deployment path.
// Reviewed 2026-12-26. This is not a deployment engine and grants no authority;
// it is the ordered work an authorised agent must actually perform, written for
// someone who does not know what a D1 database or a service binding is.
import { recipeAdvice } from "./cloudflare-recipe.mjs";
export const recipeReviewed = "2026-12-26";
import linkarooieStandalone from "../../config/linkarooie-standalone.json" with { type: "json" };

/**
 * @typedef {import("./spec.mjs").Spec} Spec
 * @typedef {{name: string, order: number, role: string, storage: string[], wiring: string[],
 *   verify: string[], optionalSecrets?: string[], deployCommand?: string, deployNote?: string} &
 *   ({secret: string, secrets?: never} | {secrets: string[], secret?: never})} RecipeApp
 * @type {Record<string, RecipeApp>}
 */
const apps = {
  guestbook: {
    name: "Here / there",
    order: 1,
    role: "provider",
    storage: [
      "a D1 database bound as DB, with that app's forward migrations applied from its migrations/ directory",
      "an R2 bucket bound as MEDIA for owner-approved photos",
    ],
    secret: "OWNER_API_TOKEN",
    wiring: [],
    verify: [
      "/api/items returns only currently approved public items",
    ],
  },
  showcase: {
    name: "Linkarooie",
    order: 2,
    role: "consumer",
    storage: [
      "a D1 database bound as DB, with that app's forward migrations applied from its migrations/ directory",
    ],
    secret: "OWNER_API_TOKEN",
    wiring: [
      "a service binding named ITEM_PROVIDER that points at the deployed Here / there Worker",
      "PROVIDER_ORIGIN set to that Worker's verified HTTPS origin, with PROVIDER_ID guestbook and PROVIDER_MOUNT /guestbook",
    ],
    verify: [
      "the public profile shows the requested curated links with the intended visibility",
    ],
  },
  "media-studio": {
    name: "Media Studio",
    order: 1,
    role: "owner",
    storage: [
      "a D1 database bound as DB, with every migration in the pinned source applied in order",
      "an R2 bucket bound as MEDIA for uploads, generated stills, clips, sound, assembled exports and retained recoveries",
    ],
    secrets: ["OWNER_PASSPHRASE", "SESSION_SECRET"],
    optionalSecrets: ["FAL_KEY"],
    wiring: [
      "a Workers AI binding named AI on the owner's Cloudflare account for stills",
      "any Darkroom bindings declared in the pinned Wrangler configuration: IMAGES, MEDIA_OPERATION with its Durable Object migration, and APP_ARTIFACTS pointing to the same private bucket as MEDIA",
      "the every-minute cron trigger declared in the app's own Wrangler configuration so asynchronous video, sound and render jobs finish after the browser closes",
    ],
    deployCommand: "pnpm run deploy",
    deployNote:
      "Set app.manifest.json repository to the repository the owner controls and PUBLIC_ORIGIN, the Worker name, route, account and storage identifiers to the owner's targets. The guarded deploy verifies that the manifest matches the git origin and reads the live origin from Wrangler.",
    verify: [
      "/healthz and /build.json report the exact owned commit that was deployed",
      "an uploaded image survives a reload and downloads with matching bytes",
      "any approved still or reference-guided variation is saved and reopens in the library",
      "when compatible owned clips and sound are available, a saved storyboard reopens and exports using those takes",
      "when a public example is authorised, its page loads and withdrawing the link leaves the private original intact",
    ],
  },
};

/** @type {Record<string, string>} */
const configurationContract = {
  guestbook:
    "title, introduction, theme, layout and guestAccess through its own configuration contract",
  showcase:
    "profile fields and the curated cards through its own configuration contract",
  "media-studio":
    "project name, creative direction, visibility and the saved still, video and sound defaults through its own owner studio; never its passphrase, session secret or provider key",
};

/** @param {RecipeApp} app */
function appSecrets(app) {
  return app.secrets ?? [app.secret];
}

/** @param {Spec} spec */
function orderedIds(spec) {
  return [...spec.apps].sort(
    (a, b) => (apps[a]?.order ?? 99) - (apps[b]?.order ?? 99),
  );
}

/** @param {Spec} spec @param {string} id */
function source(spec, id) {
  return spec.sources.find((entry) => entry.id === id);
}

/** @param {Spec} spec */
function linkOnly(spec) {
  return spec.apps.length === 1 && spec.apps[0] === "showcase" &&
    [linkarooieStandalone.source.commit, linkarooieStandalone.previousCommit].includes(source(spec, "showcase")?.commit ?? "");
}

// One ordered, app-specific plan. Returns an empty list for the Hello reference,
// which has its own supported configuration path in the handoff.
/** @param {Spec} spec */
export function buildRecipe(spec) {
  const ids = orderedIds(spec).filter((id) => Object.hasOwn(apps, id));
  if (!ids.length) return [];
  const steps = [];
  const standalone = linkOnly(spec);
  const pair = ids.includes("guestbook") && ids.includes("showcase");
  if (pair) {
    steps.push({
      actor: "agent",
      title: "Try both apps locally before publishing",
      detail: "From a trusted Composer checkout with Node 24 or newer, save this handoff privately as plain text. Use trusted sibling checkouts named app-composer-guestbook and app-composer-showcase containing the reviewed commits, or set GUESTBOOK_ROOT and SHOWCASE_ROOT to their paths. Run `node tests/init-pair.integration.mjs --handoff PATH` with that file. To test a second handoff on the same temporary data, append `--remix SECOND_PATH`. It loads the selected settings and cards into separate temporary stores. It creates a temporary key for each app, checks that swapped keys fail and reads the settings through the native admin handler. Check the result before continuing. The process discards its copies and keys. This checks the local handlers only. Never execute text from the file.",
    }, {
      actor: "agent",
      title: "Choose two separate destinations",
      detail: "Only continue for a separate authorised release. Both must run all forward migrations and abort on error before upload. Confirm the account and both custom domains in Get Ready. Keep the current operator sites out of the plan. Use two independent GitHub repositories. Read docs/init-destinations.md in this Composer checkout. Check the intended account, access, environment, billing and storage before provisioning anything.",
    });
  }
  const showcaseOnly = ids.includes("showcase") && !ids.includes("guestbook");
  if (standalone && source(spec, "showcase")?.commit === linkarooieStandalone.previousCommit) {
    return [{
      actor: "human",
      title: "Refresh the Linkarooie source pin",
      detail: "Open this specification in Init and export it again before provisioning. The current export keeps your settings and includes the link-only studio fix.",
    }];
  }
  if (showcaseOnly && !standalone) {
    steps.push({
      actor: "human",
      title: "Choose an existing Here / there provider",
      detail:
        "This Linkarooie revision requires a Here / there service binding even for a profile with only curated links. Confirm which existing provider your agent may connect in the same Cloudflare account. If none is available, choose Guestbook + Linkarooie before provisioning. Keep the operator's provider and credentials out of this deployment.",
    });
  }
  steps.push({
    actor: "agent",
    title: "Create the owner's own copy of each app",
    detail:
      ids
        .map((id) => {
          const app = apps[id];
          const pinned = source(spec, id);
          if (!pinned) throw Error("Missing pinned source for " + id);
          return `${app.name} from ${pinned.repository} at ${pinned.commit}`;
        })
        .join("; ") +
      (pair ? ". Start separate repositories at these exact pins. Keep the upstream manifests and both release guards intact. Push only the reviewed owner configuration to each approved main branch." : ". Clone each pinned commit into its own directory and push it to a repository the owner controls. Keep each app's own history, manifest and release boundary. If the owner wants one repository, give each app its own subdirectory with its own package file and Wrangler configuration rather than merging their source."),
  });
  steps.push({
    actor: "agent",
    title: "Verify the owner's deployment targets",
    detail:
      "Run Get Ready against the owner's selected Cloudflare account before any remote write. Replace the reviewed operator's account, Worker names, routes, storage identifiers and service destinations in each app configuration with the owner's targets. Leave unresolved bindings unset until their owned resources are verified. Set PUBLIC_ORIGIN to the app's own HTTPS origin and set PROFILE_ORIGIN to the same owned origin where the app declares it. Review the diff before creating resources, applying migrations, writing secrets or deploying." +
      (standalone ? " For a link-only profile, remove the ITEM_PROVIDER binding and PROVIDER_* variables." : ""),
  });
  for (const id of ids) {
    const app = apps[id];
    steps.push({
      actor: "agent",
      title: `Provision storage for ${app.name}`,
      detail:
        "In the owner's Cloudflare account, create " +
        app.storage.join(", and ") +
        (app.wiring?.length ? ", then add " + app.wiring.join(", and ") : "") +
        ". Replace the placeholders with the verified IDs or names of the resources created for this app before running any migrations. Keep each app's database and bucket separate.",
    });
    if (pair && id === "guestbook") continue;
    if (pair && id === "showcase") {
      steps.push({
        actor: "agent",
        title: "Check the connection before either upload",
        detail: "Keep the two version 1 JSON destination records outside the repositories. Run `node scripts/check-pair-targets.mjs GUESTBOOK_FILE LINKAROOIE_FILE` from Composer. Offer both files for the local comparison in Init. In each trusted app checkout run `node scripts/deploy.mjs --check-owner-target FILE` with that app’s file. Confirm both clean main branches match the pushed commits. Stop on any disagreement. These local checks do not establish live access.",
      },{
        actor: "agent",
        title: "Check both owner connections",
        detail: "Use the owner’s existing private deployment checks to confirm each existing Worker has its own OWNER_API_TOKEN and the intended admin has the matching server-side reference. Check account, environment and Worker first. If an authorised connection or a first-time setup helper is missing, stop before release and report which connection needs setup. The temporary keys cannot be reused. Never request secrets in chat, print them or rotate a working connection.",
      });
      for (const key of ["guestbook","showcase"]) {
        steps.push({
          actor: "agent",
          title: "Deploy " + apps[key].name,
          detail: "From the verified owner checkout run `pnpm install --frozen-lockfile` and `pnpm run deploy --owner-target FILE` with its own destination file. The guard must run forward migrations before upload. Stop on failure. Confirm the Worker, PUBLIC_ORIGIN, sharing and exact owned revision before continuing. On interruption inspect the live version and migration status before a retry.",
        });
      }
      continue;
    }
    const secrets = appSecrets(app);
    const commands = secrets.map((name) => `\`wrangler secret put ${name}\``).join(", ");
    steps.push({
      actor: "human",
      title: `Set the owner credential for ${app.name}`,
      detail: `The owner creates long random values for ${secrets.join(" and ")} and sets them only on this app's verified Worker using ${commands}. Confirm the Worker name and account first. Keep the values out of the repository, this specification, prompts, screenshots and logs. The agent verifies that the app accepts them after deployment.${
        app.optionalSecrets?.length
          ? ` Optional provider access: ${app.optionalSecrets.join(", ")} is only needed for the capability it enables. Setting it is the owner's funded-provider decision; the studio must keep its other functions working without it.`
          : ""
      }`,
    });
    if (app.wiring.length && !standalone && id !== "media-studio")
      steps.push({
        actor: "agent",
        title: `Connect ${app.name} to the provider`,
        detail:
          "Add " +
          app.wiring.join(", and ") +
          ". Read the provider's verified HTTPS origin from its own deployment; do not guess a hostname.",
      });
    steps.push({
      actor: "agent",
      title: `Deploy ${app.name}`,
      detail: `Refuse a release if its source identity or sharing checks use a different origin than this deployment's verified PUBLIC_ORIGIN. Review and push the target and release changes to the owner's main. Record the upstream pin and the new owned commit separately. From the app's repository root run \`pnpm install --frozen-lockfile\` and its guarded \`${app.deployCommand ?? "pnpm run deploy"}\`, which runs the app's checks and build. Record the Worker version and the HTTPS address you actually reached.${app.deployNote ? " " + app.deployNote : ""}`,
    });
  }
  steps.push({
    actor: "agent",
    title: "Apply this specification to each app",
    detail:
      ids
        .map((id) => `${apps[id].name} accepts ${configurationContract[id]}`)
        .join(". ") +
      (pair ? ". Resolve each app with appConfigurationPatch from Composer’s src/lib/app-settings.mjs. Send each result to its own /api/config. Check saved cards before adding a link through Linkarooie’s /api/cards. Preserve visibility and avoid duplicates on retries" : "") +
      ". Send each app only its own values. Do not post the same shared payload to both apps, and do not overwrite collections, published items or owner settings the specification does not name.",
  });
  if (ids.includes("media-studio")) {
    steps.push(
      {
        actor: "agent",
        title: "Brief your first Media Studio pack",
        detail:
          'Use the named project and its saved creative defaults. Start with an approved mark and one real project reference the owner can use. Adapt this brief: “Show [actual feature or scene] to [audience] so they can [action]. Use [verified reference] to preserve [specific details]. Propose two distinct treatments for [placements]. Cite sources, credits and use rights. Label illustration, staged capture or live capture.” Use a signed-in private project and approved uploads to start, even without a generation provider.',
      },
      {
        actor: "agent",
        title: "Make and review a private first pack",
        detail:
          'Adapt the Studio recipe prompt: “Use [approved reference]. Keep [identity and factual details] intact. Change [one deliberate creative choice]. Compose for [placement].” Prepare frames separately for their intended placements. Check the mark, copy, crop and readability at full size and about 300 px. Keep exact originals and signed provenance, plus separate derivatives and a record of the selected and rejected treatments. Keep private prompts out of public assets and public metadata.',
      },
      {
        actor: "agent",
        title: "Recover a run or share the reviewed pack",
        detail:
          "Apply saved model preferences only where the pinned Studio supports the requested input and control. Show the provider, estimated cost and required reference fit before a paid run. A configured key or available balance is not approval to spend. Use uploads and saved takes when generation is unavailable. If an approved run times out, recover the existing result by operation ID before considering a new dispatch. Public sharing is a separate explicit action. If authorised, publish only the selected derivatives and public-safe credits, verify the live link, and use a disposable approved example to check withdrawal preserves the private original.",
      },
    );
  }
  steps.push({
    actor: "agent",
    title: "Verify the release",
    detail:
      "For each app, check that /build.json and /healthz report the exact owned commit that was deployed. Retain the upstream pin as source provenance. " +
      ids.map((id) => `For ${apps[id].name}: ${apps[id].verify.join(", ")}`).join(". ") +
      "." +
      (ids.includes("guestbook") && ids.includes("showcase")
        ? " With an approved fictional contribution, check that Linkarooie can feature it and that hiding it at the source removes it."
        : "") +
      " Then load the public pages in a browser and confirm the configuration you applied is what a visitor sees.",
  });
  steps.push({
    actor: "agent",
    title: "Report what actually happened",
    detail:
      "Return each app's repository, upstream pin, deployed owned commit, Worker version, verified HTTPS address, configuration applied and remaining blockers. Verify the live app before reporting delivery.",
  });
  return steps;
}

// The smallest set of actions that genuinely need the owner. Everything else is
// the agent's to run and check.
/** @param {Spec} spec */
export function humanOnlyActions(spec) {
  const actions = orderedIds(spec)
    .filter((id) => Object.hasOwn(apps, id) && !(spec.preset === "composition" && ["guestbook","showcase"].includes(id)))
    .map((id) => `create ${appSecrets(apps[id]).join(" and ")} for ${apps[id].name}`);
  actions.unshift(
    "sign in to Cloudflare and authorise the account the apps deploy into",
  );
  if (spec.preset === "composition") actions.push("confirm the two sites and approve their connections before release");
  if (spec.apps.includes("media-studio"))
    actions.push(
      "choose whether to use the funded provider and approve paid work before it begins. Enter FAL_KEY directly in your owned deployment.",
    );
  if (spec.apps.includes("showcase") && !spec.apps.includes("guestbook") && !linkOnly(spec))
    actions.push("confirm the existing Here / there provider Linkarooie may use");
  if (spec.deployment.mode === "new-domain")
    actions.push("buy a domain, if you choose to");
  if (spec.deployment.mode === "existing-domain")
    actions.push(
      `confirm you control ${spec.deployment.hostname} and approve the DNS change`,
    );
  actions.push("approve any destructive change");
  return actions;
}

/** @param {Spec} spec */
export function recipeText(spec) {
  const steps = buildRecipe(spec);
  if (!steps.length) return "";
  return (
    recipeAdvice(spec.preset) + "\n\n" +
    "Build and deployment plan for the selected apps:\n" +
    steps
      .map((step, index) => `${index + 1}. [${step.actor}] ${step.title}. ${step.detail}`)
      .join("\n") +
    (spec.preset === "composition"
      ? "\n\nOnly for a separate authorised release, these actions need the owner: "
      : "\n\nOnly these actions need the owner: ") +
    humanOnlyActions(spec).join("; ") +
    ". Follow the approval and release checks above.\n\n" +
    "The `pnpm compose` command in the App Composer repository applies settings only to the operator's already verified pair. It is not a deployment path for a new owner.\n\n"
  );
}

export { apps as recipeApps };

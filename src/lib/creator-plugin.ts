import { carryTransfer } from "./carry-transfer.ts";
import { manageCabinet } from "./display-cabinet-admin.ts";
import cabinet from "../../config/display-cabinet.json" with {type:"json"};
import { managePlatform } from "./platform-admin.ts";
import { definePlugin, PluginRouteError } from "emdash";
import { questionsDesk } from "./questions-store.ts";
import { Invalid as QuestionError } from "../miniapps/questions/public/model.mjs";
import { boardDesk, PublicationError } from "./top-nine-store.ts";
import { creatorPermission } from "./creator-access.ts";
import { manageStacks } from "./stacks-admin.mjs";
import { manageWorkspaceAccess } from "./workspace-access.ts";
import { managePrivateOutcomes } from "./private-outcomes.ts";
import { manageMaintenance } from "./creator-maintenance.ts";
import { manageEnquiries } from "./private-enquiries.ts";
import { manageInboxJourney } from "./inbox-journey.ts";
import { manageWorkflows } from "./workflows.ts";
import { afterNativeWorkflowWrite } from "./workflow-events.ts";
import { manageOverview } from "./overview.ts";
import { manageOrders } from "./orders.ts";
import { manageConnections } from "./connections.ts";
import {
  connectionEncryptionReply,
  encryptionProbeSettings,
} from "./connection-encryption.ts";
import { manageShopifyCatalogue } from "./shopify-catalogue.ts";
import { manageServiceOwnership } from "./service-ownership.ts";
import { manageResourceInventory } from "./resource-inventory.ts";
import {
  manageAgentProposals,
  manageAgentTools,
  agentToolInputs,
} from "./agent-proposals.ts";
import { manageAdminBrand } from "./admin-brand.ts";
import { managePluginTrust } from "./plugin-trust.ts";
import { manageDeliveryRuns } from "./delivery-runs.ts";
import { manageCommandCentre } from "./command-centre.ts";
import { manageStackStatus } from "./stack-status-admin.ts";
import { manageProviderInventory } from "./provider-read.ts";
import {
  manageShareCalendar,
  runScheduledBluesky,
} from "./share-calendar-admin.ts";
import { manageShareArtwork } from "./share-gallery-admin.ts";
import { manageShareConnections } from "./share-connections-admin.ts";
import { blueskyPublisherSettings } from "./bluesky-publisher.ts";

type Runtime = Parameters<typeof manageWorkspaceAccess>[1];

// Keep the descriptor callable with its server-owned environment so tests can
// exercise these exact route declarations through EmDash's policy dispatcher.
export function creatorPlugin(adminEntry: string, runtime: Runtime) {
  async function questions(ctx: Parameters<typeof questionsDesk>[0]) {
    try { return await questionsDesk(ctx, runtime); }
    catch (error) {
      if (error instanceof QuestionError) throw new PluginRouteError("QUESTIONS", error.message, error.status);
      throw new PluginRouteError("QUESTIONS", "Questions is unavailable. Reload your room before trying again.", 503);
    }
  }
  async function topNine(ctx: Parameters<typeof boardDesk>[0]) {
    try { return await boardDesk(ctx, runtime); }
    catch (error) {
      if (error instanceof PublicationError) throw new PluginRouteError("BOARD", error.message, error.status);
      throw new PluginRouteError("UNAVAILABLE", "Could not confirm this publication. Reload and check your current revision.", 503);
    }
  }
  return definePlugin({
    id: "composer-stacks",
    version: "1.0.0",
    hooks: {
      cron: {
        // The bounded send may verify a catalogue original, upload it and
        // refresh the provider session before the final response.
        timeout: 120_000,
        handler: (event, ctx) => runScheduledBluesky(event, ctx, runtime),
      },
    },
    admin: {
      settingsSchema: {
        ...encryptionProbeSettings,
        ...blueskyPublisherSettings,
      },
      entry: adminEntry,
      widgets: [{ id: "activity-journal", title: "Composer activity", size: "full" }],
      pages: [
        { path: "/stacks", label: "Creator stacks", icon: "stack", group: "Projects" },
        { path: "/platform", label: "Internal platform", icon: "buildings", group: "Workspace" },
        { path: "/workspaces", label: "Workspace access", icon: "users", group: "Workspace" },
        { path: "/outcomes", label: "Analytics & outcomes", icon: "chart", group: "Projects" },
        {
          path: "/maintenance",
          label: "Workspace maintenance",
          icon: "wrench",
          group: "Workspace",
        },
        { path: "/enquiries", label: "Inbox", icon: "inbox", group: "Review" },
        { path: "/workflows", label: "Workflows", icon: "arrows-clockwise", group: "Workspace" },
        { path: "/overview", label: "Workspace home", icon: "house", group: "Workspace" },
        { path: "/important-links", label: "Important links", icon: "link", group: "Workspace" },
        { path: "/orders", label: "Orders", icon: "receipt", group: "Workspace" },
        { path: "/connections", label: "Connections", icon: "plugs", group: "Workspace" },
        { path: "/resources", label: "App resources", icon: "cloud", group: "Projects" },
        { path: "/proposals", label: "Agent proposals", icon: "robot", group: "Review" },
        {
          path: "/plugin-trust",
          label: "Plugin Trust Centre",
          icon: "shield-check",
          group: "Workspace",
        },
        { path: "/stack-status", label: "Stack status", icon: "stack", group: "Workspace" },
        { path: "/delivery", label: "Delivery runs", icon: "rocket", group: "Projects" },
        {
          path: "/command-centre",
          label: "Command centre",
          icon: "chart",
          group: "Projects",
        },
        { path: "/brand-studio", label: "Brand Studio", icon: "palette", group: "Publishing" },
        {
          path: "/share-calendar",
          label: "Share calendar",
          icon: "calendar",
          group: "Publishing",
        },
        {
          path: "/share-connections",
          label: "Share connections",
          icon: "plugs",
          group: "Publishing",
        },
        { path: "/questions", label: "Questions", icon: "chat-circle", group: "Publishing" },
        { path: "/top-nine", label: "Top Nine", icon: "palette", group: "Publishing" },
        ...(cabinet.enabled ? [{path:"/cabinet",label:cabinet.name,icon:"palette" as const,group:"Publishing"}] : []),
        { path: "/share-artwork", label: "Share artwork", icon: "palette", group: "Publishing" },
        { path: "/incidents", label: "Incident Desk", icon: "first-aid-kit", group: "Review" },
      ],
    },
    routes: {
      carryTransfer: {
        methods: ["POST"], permission: "plugins:manage", request: { body: "json", maxBytes: 140000 },
        handler: (ctx) => carryTransfer(ctx, runtime),
      },
      questionsRead: {
        methods: ["GET"], permission: creatorPermission, handler: (ctx) => questions(ctx),
      },
      questionsWrite: {
        methods: ["POST"], permission: creatorPermission,
        request: { body: "json", maxBytes: 8192 },
        handler: (ctx) => questions(ctx),
      },
      topNineRead: {
        methods: ["GET"], permission: creatorPermission, handler: (ctx) => topNine(ctx),
      },
      topNineWrite: {
        methods: ["POST"], permission: creatorPermission,
        request: { body: "json", maxBytes: 8000 },
        handler: (ctx) => topNine(ctx),
      },
      cabinetRead: {
        methods: ["GET"], permission: "plugins:manage", handler: (ctx) => manageCabinet(ctx, runtime),
      },
      cabinetWrite: {
        methods: ["POST"], permission: "plugins:manage", request: {body:"json",maxBytes:4096},
        handler: (ctx) => manageCabinet(ctx, runtime),
      },
      shareArtworkRead: {
        methods: ["GET"],
        permission: "plugins:manage",
        handler: (ctx) => manageShareArtwork(ctx, runtime.DB),
      },
      shareArtworkWrite: {
        methods: ["POST"],
        permission: "plugins:manage",
        request: { body: "json", maxBytes: 4000 },
        handler: (ctx) => manageShareArtwork(ctx, runtime.DB),
      },
      brandRead: {
        methods: ["GET"],
        permission: "plugins:manage",
        handler: (ctx) => manageAdminBrand(ctx, runtime),
      },
      brandWrite: {
        methods: ["POST"],
        permission: "plugins:manage",
        request: { body: "json", maxBytes: 8000 },
        handler: (ctx) => manageAdminBrand(ctx, runtime),
      },
      pluginTrustRead: {
        methods: ["GET"],
        permission: "plugins:manage",
        handler: (ctx) => managePluginTrust(ctx, runtime),
      },
      pluginTrustWatch: {
        methods: ["POST"],
        permission: "plugins:manage",
        request: { body: "json", maxBytes: 2000 },
        handler: (ctx) => managePluginTrust(ctx, runtime),
      },
      stackStatusRead: {
        methods: ["GET"],
        permission: "plugins:manage",
        handler: (ctx) => manageStackStatus(ctx),
      },
      deliveryRead: {
        methods: ["GET"],
        permission: "plugins:manage",
        handler: (ctx) => manageDeliveryRuns(ctx, runtime),
      },
      deliveryWrite: {
        methods: ["POST"],
        permission: "plugins:manage",
        request: { body: "json", maxBytes: 26000 },
        handler: (ctx) => manageDeliveryRuns(ctx, runtime),
      },
      commandCentreRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageCommandCentre(ctx, runtime),
      },
      shareCalendarRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageShareCalendar(ctx, runtime),
      },
      shareCalendarWrite: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 8000 },
        handler: (ctx) => manageShareCalendar(ctx, runtime),
      },
      shareConnectionsRead: {
        methods: ["GET"],
        permission: "plugins:manage",
        handler: (ctx) => manageShareConnections(ctx, runtime),
      },
      shareConnectionsWrite: {
        methods: ["POST"],
        permission: "plugins:manage",
        request: { body: "json", maxBytes: 4000 },
        handler: (ctx) => manageShareConnections(ctx, runtime),
      },
      proposalsRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageAgentProposals(ctx, runtime),
      },
      proposalsWrite: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 8000 },
        handler: (ctx) => manageAgentProposals(ctx, runtime),
      },
      // EmDash MCP tools for an owner-owned agent connection. Only the three
      // proposal-only operations are exposed; review and handoff stay on the
      // browser-session routes above.
      agentScope: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 8000 },
        handler: (ctx) => manageAgentTools(ctx, runtime, "scope"),
      },
      agentBrief: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 40000 },
        handler: (ctx) => manageAgentTools(ctx, runtime, "brief"),
      },
      agentSubmit: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 120000 },
        handler: (ctx) => manageAgentTools(ctx, runtime, "submit"),
      },
      connectionsEncryptionCheck: {
        methods: ["POST"],
        permission: "plugins:manage",
        response: "raw",
        request: { body: "json", maxBytes: 1000 },
        handler: (ctx) => connectionEncryptionReply(ctx, runtime),
      },
      connectionsRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageConnections(ctx, runtime),
      },
      resourcesRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageResourceInventory(ctx, runtime),
      },
      serviceOwnershipRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageServiceOwnership(ctx, runtime),
      },
      serviceOwnershipChange: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 16384 },
        handler: (ctx) => manageServiceOwnership(ctx, runtime),
      },
      providerRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageProviderInventory(ctx, runtime),
      },
      overviewRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageOverview(ctx, runtime),
      },
      shopifyCatalogueRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageShopifyCatalogue(ctx, runtime),
      },
      shopifyCatalogueCheck: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 1000 },
        handler: (ctx) => manageShopifyCatalogue(ctx, runtime),
      },
      ordersRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageOrders(ctx, runtime),
      },
      ordersWrite: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 4000 },
        handler: (ctx) => manageOrders(ctx, runtime),
      },
      workflowsRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageWorkflows(ctx, runtime),
      },
      workflowsWrite: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 4000 },
        handler: (ctx) => manageWorkflows(ctx, runtime),
      },
      platformRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => managePlatform(ctx, runtime),
      },
      platformWrite: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 8000 },
        handler: async (ctx) =>
          afterNativeWorkflowWrite(
            "platform",
            ctx,
            runtime,
            await managePlatform(ctx, runtime),
          ),
      },
      read: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageStacks(ctx, runtime),
      },
      write: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 120000 },
        handler: async (ctx) =>
          afterNativeWorkflowWrite(
            "stacks",
            ctx,
            runtime,
            await manageStacks(ctx, runtime),
          ),
      },
      maintenanceRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageMaintenance(ctx, runtime),
      },
      accessRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageWorkspaceAccess(ctx, runtime),
      },
      accessWrite: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 8000 },
        handler: (ctx) => manageWorkspaceAccess(ctx, runtime),
      },
      enquiriesRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageEnquiries(ctx, runtime),
      },
      enquiriesWrite: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 4000 },
        handler: (ctx) => manageEnquiries(ctx, runtime),
      },
      journeyRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => manageInboxJourney(ctx, runtime),
      },
      journeyWrite: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 16000 },
        handler: (ctx) => manageInboxJourney(ctx, runtime),
      },
      outcomesRead: {
        methods: ["GET"],
        permission: creatorPermission,
        handler: (ctx) => managePrivateOutcomes(ctx, runtime),
      },
      outcomesWrite: {
        methods: ["POST"],
        permission: creatorPermission,
        request: { body: "json", maxBytes: 1000 },
        handler: (ctx) => managePrivateOutcomes(ctx, runtime),
      },
    },
    // Exposed through EmDash's MCP endpoint. An EmDash API token scoped
    // `mcp:tools:composer-stacks` can call these three tools and nothing else;
    // direct plugin routes still need the `admin` token scope.
    mcp: {
      tools: {
        agent_scope: {
          description:
            "Read the owner-issued, proposal-only agent grant: workspace, app, environment, role pack, agent identity, owner, fallback, expiry and the exact permitted capabilities. Pass maintenance: true to read the pending public release check assigned to this connection. No approval, deployment or access change.",
          route: "agentScope",
          input: agentToolInputs.scope,
        },
        agent_brief: {
          description:
            "Store and return the deterministic read-only briefing for an owner-issued grant: role-pack inputs, permitted evidence, output schema, stop rules and prohibitions. Briefing is not approval.",
          route: "agentBrief",
          input: agentToolInputs.brief,
        },
        agent_submit: {
          description:
            "Submit one reviewable proposal version pinned to a repository commit. The proposal appears in the Composer review queue and performs no execution. A human reviews it separately.",
          route: "agentSubmit",
          input: agentToolInputs.submit,
          destructive: false,
        },
      },
    },
  });
}

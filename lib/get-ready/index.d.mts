import type { DomainReport } from "./domain-report.mjs";
import type { SiteSkillId } from "./site-skills.mjs";
export {
  readinessReport,
  validateReadinessReport,
  inspectReadinessReport,
  progressWorkspace,
} from "./report.mjs";
export { validateDomainReport, inspectDomainReport } from "./domain-report.mjs";
export { inspectProject } from "./project.mjs";
export {
  validateProjectReport,
  inspectProjectReport,
  projectInstallation,
  projectInstallationText,
} from "./project-report.mjs";
export { prepareSiteSkills } from "./site-skills.mjs";
export {
  platformObservation,
  validatePlatformReport,
  inspectPlatformReport,
  platformReportLimit,
} from "./platform.mjs";

type HostFetch = typeof globalThis extends { fetch: infer F } ? F : never;
type Environment = Record<string, string | undefined>;
type CheckId = "agent" | "github" | "cloudflare" | "https";
type Operation =
  | "prepare-site-skills"
  | "install-workspace-tools"
  | "configure-owned-reference"
  | "update-owned-reference"
  | "deploy-owned-reference"
  | "prepare-reference-target"
  | "own-reference"
  | "clone-reference"
  | "install-reference-tools"
  | "deploy-reference";
export const recipe: Readonly<{
  id: "codex-github-cloudflare-hello-v2";
  version: 2;
  checks: readonly CheckId[];
  operations: Record<
    Operation,
    {
      before: CheckId;
      requires: readonly CheckId[];
      adapter: string;
      label: string;
      source: string;
    }
  >;
}>;
export function referenceTarget(
  origin: string,
  repo: string,
): { origin: string; repo: string };
export function discoverWorkspace(
  path: string,
  env?: Environment,
): {
  workspace: string;
  repo: string | null;
  source: string | null;
  dirty: boolean | null;
};
type Context = ReturnType<typeof discoverWorkspace> & {
  target: ReturnType<typeof referenceTarget> | null;
  account: string | null;
  worker: string | null;
};
type SessionInput = Pick<Context, "workspace"> & Partial<Context>;
type Check = {
  label: string;
  state: string;
  action?: string | null;
  verifiedAt?: string;
  evidence?: unknown;
  issue?: { code: string; recovery: string; retryable: boolean };
};
export interface ReadinessSession {
  version: 2;
  recipe: typeof recipe.id;
  context: Context;
  state: "verifying" | "verified" | "action_required" | "failed" | "cancelled";
  checks: Partial<Record<CheckId, Check>>;
  startedAt: string;
  attempt: number;
}
interface Options {
  cancel?: boolean;
  operation?: Operation | null;
  destination?: string | null;
  repository?: string | null;
  resumeOwnership?: boolean;
  configuration?: {
    title: string;
    intro: string;
    theme: "midnight" | "daylight";
  } | null;
  previousDeployment?: { source: string; version: string } | null;
  useSavedRelease?: boolean;
  resolveInterruptedUpload?: boolean;
  availableSkills?: SiteSkillId[] | null;
  skillPurpose?: "emdash-site" | "emdash-plugin" | null;
}
interface Adapter {
  checks: ReadonlyArray<{
    id: CheckId;
    label: string;
    verify: () => unknown;
    action?: string;
    authenticationAction?: string;
    permissionAction?: string;
    setupAction?: string;
  }>;
  [operation: string]: unknown;
}
export function createReadinessSession(
  input: SessionInput,
  previous?: ReadinessSession | null,
): ReadinessSession;
export function runReadinessSession(
  session: ReadinessSession,
  adapter: Adapter,
  save?: (session: ReadinessSession) => void | Promise<void>,
  options?: Options,
): Promise<ReadinessSession>;
export function createLocalAdapter(
  context: Context,
  env?: Environment,
): Adapter;
export function runLocalReadiness(
  options: Options &
    Omit<SessionInput, "repo" | "source" | "dirty"> & {
      useWorkspaceTools?: boolean;
      toolsWorkspace?: string;
    },
  env?: Environment,
): Promise<ReadinessSession>;
export function inspectReadiness(
  session: ReadinessSession,
  now?: number,
): {
  version: 2;
  recipe: typeof recipe.id;
  state: string;
  ready: boolean;
  attempt: number;
  capabilities: Record<CheckId, boolean>;
  next: {
    check?: string;
    operation?: string;
    state: string;
    recovery: string;
    action: string;
  }[];
};
type FailureCode =
  | "authentication"
  | "permission"
  | "configuration"
  | "unavailable"
  | "response"
  | "source"
  | "unexpected";
export class ReadinessFailure extends Error {
  constructor(code: FailureCode);
  code: FailureCode;
}
type Diagnostic =
  | { tool: "agent"; state: "inactive" }
  | { tool: "gh" | "pnpm" | "git"; state: "missing" | "broken" };
export class ReadinessToolFailure extends ReadinessFailure {
  constructor(tools: Diagnostic[]);
  tools: Diagnostic[];
}
export function workspaceToolEnvironment(
  workspace: string,
  env?: Environment,
): Environment;
export function prepareWorkspaceTools(
  workspace: string,
  env?: Environment,
  request?: HostFetch,
): Promise<{
  changed: boolean;
  gh: string;
  pnpm: string;
  scope: "workspace" | "existing";
}>;
export function diagnoseDomain(
  input: { account: string; domain: string; workspace?: string },
  env?: Environment,
  options?: { request?: HostFetch; now?: () => number },
): Promise<DomainReport>;
export function checkModelAccess(
  provider: "openai" | "anthropic" | "huggingface" | "fal",
  model: string,
  env?: Environment,
  request?: HostFetch,
): Promise<
  Check & {
    provider: string;
    recipeVersion: 1;
    source: string;
    inferenceTested: false;
    billingChecked: false;
  }
>;

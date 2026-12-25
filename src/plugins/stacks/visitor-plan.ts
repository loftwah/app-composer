import type {
  AgentGrantSnapshot,
  AgentProposalView,
} from "../../lib/agent-proposal-contract";
import type { Stack, StackInstance } from "./api";
import { canBrief } from "../proposals/goal.ts";

// Preserve hidden slots and the relative order of every other visible app.
// Instance identity, shared bindings and configuration are untouched.
export function startWith(instances: StackInstance[], id: string) {
  const visible = instances.filter((item) => item.visible);
  const index = visible.findIndex((item) => item.id === id);
  if (index <= 0) return instances;
  visible.unshift(...visible.splice(index, 1));
  let next = 0;
  return instances.map((item) => (item.visible ? visible[next++] : item));
}

export function reviewTarget(stack: Stack, instance: StackInstance) {
  return `visitor/v1/${stack.id}/${stack.revision}/${instance.id}`;
}

// No profile text, links, captions, configuration, customer data or other
// apps enter the brief. The marker correlates advice. It confers no authority.
export function visitObjective(stack: Stack, instance: StackInstance) {
  const visible = stack.draft.instances.filter((item) => item.visible);
  const place = visible.findIndex((item) => item.id === instance.id);
  if (place < 0 || visible[place].app !== instance.app)
    throw Error("Choose a visible app on the saved page.");
  return `Should this app come first for a new visitor? It is ${place + 1} of ${visible.length} visible apps. Explain one trade-off based on the observed app. Return an actions proposal with a single investigate action. Set its target to ${reviewTarget(stack, instance)}`;
}

export function visitAdvice(
  proposal: AgentProposalView,
  grants: AgentGrantSnapshot,
  stack: Stack,
  instance: StackInstance,
) {
  const grant = grants.grants.find((item) => item.id === proposal.grant.id);
  if (
    !grant ||
    !canBrief(grants, grant) ||
    proposal.workspace !== grants.workspace.id ||
    proposal.app !== instance.app ||
    grant.app !== instance.app ||
    proposal.proposer.id !== grant.agent.id ||
    proposal.environment.id !== grant.environment.id ||
    proposal.environment.account !== grant.environment.account ||
    proposal.environment.kind !== grant.environment.kind ||
    proposal.rolePack !== grant.rolePack ||
    proposal.change.kind !== "actions" ||
    proposal.change.actions.length !== 1 ||
    !stack.draft.instances.some(
      (item) =>
        item.visible && item.id === instance.id && item.app === instance.app,
    )
  )
    return;
  const [action] = proposal.change.actions;
  if (
    action.op === "investigate" &&
    action.target === reviewTarget(stack, instance)
  )
    return action.detail;
}

export const id = "email-comms-01";
export const name = "Delivery replies in a fictional Inbox";
export async function run() {
  const tasks = await import("../email/replay.mjs");
  const checks = [];
  for (const [id, name] of [
    ["routing", "Match the delivery"],
    ["transport", "Stop after an unknown result"],
    ["recovery", "Simulate a bounce and provider switch"],
    ["handoff", "Keep the incident open"],
  ]) {
    try {
      checks.push({ id, name, status: "pass", detail: await tasks[id]() });
    } catch (error) {
      checks.push({ id, name, status: "fail", detail: error.message });
    }
  }
  return checks;
}

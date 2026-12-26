import { audit as receipts } from "../port/receipts/index.mjs";
import { audit as queue } from "../port/queue/index.mjs";
import { audit as execution } from "../port/exec/index.mjs";

export const id = "port-fleet-01";
export const name = "Port receipts, simulated queues and local workspace recovery";
export async function run() {
  return [...await receipts(), ...await queue(), ...await execution()];
}

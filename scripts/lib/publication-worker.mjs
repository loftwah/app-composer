import { parentPort, workerData } from "node:worker_threads";
import { scanPublication } from "./publication-secrets.mjs";

parentPort.postMessage(scanPublication(workerData));

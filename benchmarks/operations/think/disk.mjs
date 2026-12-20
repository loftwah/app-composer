import {
  readFileSync,
  writeFileSync,
  renameSync,
  appendFileSync,
} from "node:fs";
import { step, classify } from "./task.mjs";
const store = {
  get(id) {
    try {
      return JSON.parse(readFileSync(id + ".json", "utf8"));
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
  },
  put(id, data) {
    writeFileSync(id + ".tmp", JSON.stringify(data), { flag: "wx" });
    renameSync(id + ".tmp", id + ".json");
  },
};
const req = JSON.parse(readFileSync(0, "utf8"));
if (!/^[a-f0-9-]{36}-(normal|disconnect|restart|lost-ack|cancel)$/.test(req.id))
  throw Error("Invalid id");
const result = await step(store, req, async (evidence, slow) => {
  appendFileSync(req.id + ".calls", "1");
  if (slow) await new Promise((r) => setTimeout(r, 450));
  return classify(evidence);
});
if (
  result.state === "finished" &&
  readFileSync(req.id + ".calls", "utf8") !== "1"
)
  throw Error("Repeated call");
console.log(JSON.stringify(result));

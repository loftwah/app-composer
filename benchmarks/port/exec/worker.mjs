import { seed, check } from "./task.mjs";
export default {
  test() {
    seed("/tmp");
    console.log("HANDOFF:" + JSON.stringify(check("/tmp")));
  },
};

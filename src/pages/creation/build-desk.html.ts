import desk from "../../../examples/build-desk/Build-Desk.html?raw";
import { offlineDesk } from "../../lib/offline-desk.mjs";

export function GET() {
  return offlineDesk(desk);
}

import type { APIRoute } from "astro";
import { hipHopNine } from "../../../lib/tekz-nine.mjs";

export const GET: APIRoute = ({ redirect }) => redirect(hipHopNine, 302);

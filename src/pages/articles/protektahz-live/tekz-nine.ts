import type { APIRoute } from "astro";
import { tekzNine } from "../../../lib/tekz-nine.mjs";

export const GET: APIRoute = ({ redirect }) => redirect(tekzNine, 302);

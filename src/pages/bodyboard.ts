import type { APIRoute } from "astro";
import { bodyboarding } from "../lib/bodyboarding.mjs";

export const prerender = false;
export const GET: APIRoute = ({ redirect }) => redirect(bodyboarding.play, 302);

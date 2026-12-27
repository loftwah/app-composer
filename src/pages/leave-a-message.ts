import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { invitationResponse, type InvitationRuntime } from "../lib/guestbook-invitation";
export const prerender=false;
export const ALL:APIRoute=({request})=>invitationResponse(request,env as unknown as InvitationRuntime);

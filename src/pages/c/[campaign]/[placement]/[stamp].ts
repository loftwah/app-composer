import type { APIRoute } from "astro";
import { campaignResponse } from "../../../../lib/campaign-resolution.ts";

export const GET: APIRoute = ({ url, params }) =>
  campaignResponse(url, params.campaign, params.placement, params.stamp ?? "");

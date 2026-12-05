import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import { writingDeskRoute } from "../lib/writing-desk";

export async function callDesk<T>(action: string, input: object, signal?: AbortSignal) {
  const response = await apiFetch(`${writingDeskRoute}/${action}`, {
    method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input), signal,
  });
  return parseApiResponse<T>(response, "Writing Desk is unavailable. Sign in and try again.");
}

import { publicHttpsUrl } from "./public-https-url.ts";

// A card may print only a legible address. Never print a truncated domain,
// secret query parameters or a different destination under a custom label.
export function cardWebsite(value: string) {
  const href = publicHttpsUrl(value, 300);
  if (!href || /[?#]/.test(href)) return null;
  const url = new URL(href);
  if (url.host.length > 42) return null;
  const path = url.pathname === "/" ? "" : url.pathname;
  const label = url.host + path;
  return { href, label: label.length > 42 || path.includes("%") ? url.host : label };
}

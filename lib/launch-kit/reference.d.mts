// Generated from checked TypeScript; edit the corresponding .mts source. MIT.
import type { Adoption } from "./adoption.mjs";
import { type Settings } from "./contract.mjs";
export declare function referenceFiles(settings: Settings, options: Adoption["fields"] & {
    base: string;
    origin: string;
}): {
    "index.html": string;
    "app.css": string;
    "app.js": string;
    "site.webmanifest": string;
};

import { contentPattern } from "../../lib/content-model/patterns.mjs";
import { validateModelValues } from "../../lib/content-model/index.mjs";

// Version 1 belongs to the unmodified Event programmes pattern. A changed
// schema needs a separate review before it can use this file format.
const model = contentPattern("programmes");
/** @param {unknown} candidate */
export const isProgramme = (candidate) =>
  JSON.stringify(candidate) === JSON.stringify(model);

/** @param {Record<string, unknown>} entries */
export function programmeFile(entries) {
  return {
    format: "composer-programme/v1",
    values: validateModelValues(model, entries),
  };
}

/** @param {string} text */
export function readProgramme(text) {
  if (new TextEncoder().encode(text).length > 131072)
    throw Error("Choose a programme file up to 128 KiB.");
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error("The programme file is incomplete or unreadable.");
  }
  if (data?.format !== "composer-programme/v1" ||
      !Object.hasOwn(data, "values") || Object.keys(data).length !== 2)
    throw Error("Choose an editable programme JSON file from Init.");
  return programmeFile(data.values).values;
}

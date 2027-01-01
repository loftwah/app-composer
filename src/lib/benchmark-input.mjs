/** @param {unknown} value */
export function asRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? /** @type {Record<string, unknown>} */ (value)
    : {};
}

/** @param {unknown} input */
export function rows(input) {
  return Array.isArray(input) ? input.map(asRecord) : [];
}

/** @param {unknown} value @returns {value is string} */
export function nonEmpty(value, minimum = 1) {
  return typeof value === "string" && value.trim().length >= minimum;
}

/** @param {unknown} value @returns {value is string} */
export function slug(value) {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
}

// Generated from checked TypeScript; edit the corresponding .mts source. MIT.
// MIT. Portable readers accept only the fields declared for their own version.
export function exact(value, keys) {
    return (value !== null &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        Object.keys(value).length === keys.length &&
        keys.every((key) => Object.hasOwn(value, key)));
}
// Date.parse accepts calendar overflow. Reports must round-trip through UTC unchanged.
export function reportTime(value) {
    if (typeof value !== "string" || value.length !== 24)
        return false;
    const time = Date.parse(value);
    return Number.isFinite(time) && new Date(time).toISOString() === value;
}

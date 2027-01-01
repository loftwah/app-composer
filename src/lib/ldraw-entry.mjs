// Public workshop scenes are named explicitly. Private drawing and account
// parameters stay with the original site.
/** @param {URL | string} input */
export function ldrawDestination(input) {
  const incoming = input instanceof URL ? input : new URL(input);
  const target = new URL("https://ldraw.loftwah.com/");
  const scenes = incoming.searchParams.getAll("scene");
  if (scenes.length === 1 && scenes[0] === "linkarooie-trays-v1")
    target.searchParams.set("scene", scenes[0]);
  if (incoming.searchParams.get("analytics") === "off")
    target.searchParams.set("analytics", "off");
  const qa = incoming.searchParams.get("qa");
  if (qa && /^[a-zA-Z0-9_-]{1,64}$/.test(qa)) target.searchParams.set("qa", qa);
  return target;
}

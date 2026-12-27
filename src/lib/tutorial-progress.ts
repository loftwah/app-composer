export const tutorialKey = "composer-tutorial-v1";

// Learning notes are self-reported. They never enter the readiness engine.
export function readTutorialProgress(
  raw: string,
  checkIds: readonly string[],
  lessonIds: readonly string[],
) {
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !value ||
      typeof value !== "object" ||
      !("version" in value) ||
      value.version !== 1 ||
      !("checked" in value) ||
      !Array.isArray(value.checked) ||
      !("lesson" in value) ||
      typeof value.lesson !== "string" ||
      !lessonIds.includes(value.lesson) ||
      Object.keys(value).some(
        (key) => !["version", "checked", "lesson"].includes(key),
      )
    )
      return null;
    const checked: unknown[] = value.checked;
    if (
      checked.length > checkIds.length ||
      !checked.every(
        (id): id is string => typeof id === "string" && checkIds.includes(id),
      ) ||
      new Set(checked).size !== checked.length
    )
      return null;
    return { version: 1, checked, lesson: value.lesson };
  } catch {
    return null;
  }
}

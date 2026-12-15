// This boundary returns counts and fixed labels only. Never send collection
// records, publisher references or additional configuration to settings review.
import {
  profileFileFormat,
  profileSettingKeys,
  profileSettingsFile,
} from "./miniapp-profile-settings-fields.mjs";

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

function countItems(section: unknown, limit: number) {
  return record(section) &&
    section.version === 1 &&
    Array.isArray(section.items) &&
    section.items.length <= limit &&
    section.items.every(record)
    ? section.items.length
    : null;
}

export function collectionInventory(value: unknown) {
  if (!record(value)) return null;
  const member =
    value.format === "linkarooie.profile-collection" &&
    value.version === 1 &&
    typeof value.resource === "string" &&
    !!value.resource;
  const standalone =
    !("format" in value) &&
    value.dataVersion === 1 &&
    value.presentationVersion === 1;
  if (
    (!member && !standalone) ||
    !record(value.config) ||
    !Array.isArray(value.cards) ||
    value.cards.length > 64
  )
    return null;
  const statuses = { published: 0, draft: 0, hidden: 0 };
  const ids = new Set<string>();
  let references = 0;
  let unavailable = 0;
  for (const card of value.cards) {
    if (
      !record(card) ||
      typeof card.id !== "string" ||
      !card.id ||
      ids.has(card.id)
    )
      return null;
    ids.add(card.id);
    const status = card.status;
    if (status !== "published" && status !== "draft" && status !== "hidden")
      return null;
    statuses[status]++;
    if (card.provider || card.source) {
      references++;
      if (card.sourceState === "unavailable") unavailable++;
    }
  }
  const config = value.config;
  let compatible = false;
  try {
    profileSettingsFile({
      format: profileFileFormat,
      version: 1,
      config: Object.fromEntries(
        profileSettingKeys.map((key) => [
          key,
          Object.hasOwn(config, key) ? config[key] : "",
        ]),
      ),
    });
    compatible = true;
  } catch {
    // Invalid profile settings do not prevent reading the collection counts.
  }
  return {
    member,
    compatible,
    statuses,
    references,
    unavailable,
    cards: value.cards.length,
    tags: countItems(value.tagCollection, 12),
    milestones: countItems(value.achievementCollection, 8),
  };
}

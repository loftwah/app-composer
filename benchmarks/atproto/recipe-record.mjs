import { Lexicons } from "@atproto/lexicon";
import schemaDocument from "./recipe.lexicon.json" with { type: "json" };

export const collection = schemaDocument.id;
export const lexiconVersion = schemaDocument.lexicon;
const lexicons = new Lexicons([schemaDocument]);

export const recipe = Object.freeze({
  $type: collection,
  revision: 1,
  title: "Group a series of events",
  technique: "Show labelled groups before the result.",
  source: "https://composer.loftwah.com/diagrams/event-trays/recipe.json",
});

export function validateRecipe(record) {
  lexicons.assertValidRecord(collection, record);
}

export function exportPublic({ revision, title, technique, source, parent }) {
  const record = { $type: collection, revision, title, technique, source };
  if (parent) record.parent = { uri: parent.uri, cid: parent.cid };
  validateRecipe(record);
  return record;
}

export function remixRecipe(parent) {
  return exportPublic({
    ...recipe,
    title: "Show waiting and running",
    technique: "Scale the width of each labelled group by its duration.",
    parent,
  });
}

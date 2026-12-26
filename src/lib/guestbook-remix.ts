import { appSettings } from "./app-settings.mjs";
import { describeImport, exportStack, normaliseStack } from "./stacks.mjs";

export const bookSource = appSettings.guestbook.source;
export const bookFields = appSettings.guestbook.fields.filter((field) =>
  ["title", "intro", "theme", "layout"].includes(field.key),
);

export function readBooks(payload: unknown) {
  if (describeImport(payload).sourceStatus !== "matched")
    throw Error(
      "Export a fresh stack with reviewed app versions before making a copy.",
    );
  const input = payload as ReturnType<typeof exportStack>;
  const books = normaliseStack(input.document).instances.filter(
    (item) => item.app === "guestbook" && item.binding.mode === "own",
  );
  if (!books.length) throw Error("Choose a stack with its own visitor book.");
  return books.map(({ id, label, config }) => ({
    id,
    label,
    settings: Object.fromEntries(
      bookFields.map((field) => [
        field.key,
        config[field.key] ?? field.default,
      ]),
    ),
  }));
}

// Rebuild a single configuration through the normal stack contract. Never
// forward the uploaded document, other instances, sharing or access settings.
export function bookEdition(settings: Record<string, string>) {
  const document = normaliseStack({
    version: 1,
    name: "Visitor book",
    theme: "midnight",
    description: "",
    instances: [
      {
        id: "visitor-book-edition",
        label: "Visitor book",
        caption: "",
        visible: true,
        app: "guestbook",
        binding: { mode: "own", shareOf: null },
        config: { ...settings, guestAccess: "closed" },
      },
    ],
  });
  return exportStack({ slug: "visitor-book", revision: 1, draft: document });
}

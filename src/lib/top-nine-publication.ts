import { z } from "zod";
import { pageLink } from "./top-nine-pages.ts";
import type { NineDraft } from "./share-experience-draft.ts";

const label = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine(
      (text) =>
        text === text.trim() &&
        !/[<>@\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(
          text,
        ) &&
        !/(?:https?:\/\/|www\.|data:|javascript:)/i.test(text) &&
        text.isWellFormed(),
    );
export function publishablePage(value: unknown) {
  const page = pageLink(value);
  if (!page || /[?#@]/.test(page)) return null;
  const url = new URL(page);
  if (url.port || /%(?:00|0a|0d|23|3f|40)/i.test(url.pathname)) return null;
  return page;
}
export const publicationBoard = z.strictObject({
  title: label(72),
  items: z.array(label(54)).length(9),
  skin: z.number().int().min(0).max(2),
  ranked: z.boolean(),
  pages: z
    .array(
      z
        .string()
        .max(300)
        .refine((value) => value === publishablePage(value))
        .nullable(),
    )
    .length(9),
});
export type PublicationBoard = z.infer<typeof publicationBoard>;
export function projectBoard(input: NineDraft) {
  return publicationBoard.safeParse({
    title: input.title,
    items: input.items,
    skin: input.skin ?? 0,
    ranked: input.ranked === true,
    pages: Array.from({ length: 9 }, (_, index) =>
      publishablePage(input.pages?.[index] ?? input.hrefs?.[index]),
    ),
  });
}
export const boardThemes = ["Gallery", "Record sleeve", "Night exhibition"];
export type OwnerSlot = {
  unreadable: boolean;
  revision: number;
  state: "empty" | "published" | "unlisted" | "deleted";
  publicPath: string | null;
  board: PublicationBoard | null;
  previous: PublicationBoard | null;
  changed: string | null;
};
export interface BoardDesk {
  actor: string;
  review: string | null;
  workspaces: { id: string; name: string }[];
  workspace: string | null;
  slot: OwnerSlot | null;
}
export const publicBoardPath = (key: string, revision: number) =>
  "/share/top-nine/" + key + "/" + revision;

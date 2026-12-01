// Generated from checked TypeScript; edit the corresponding .mts source. MIT.
import type { ContentField, ContentModel } from "./content-model.mjs";
export declare function entryPath(id: unknown): string | null;
export declare function titleField(model: ContentModel): string | undefined;
export declare function entryTitle(model: ContentModel, values: Record<string, unknown>): string;
export declare function entryDescription(model: ContentModel, values: Record<string, unknown>): string;
export declare function hasPublicValue(value: unknown): boolean;
export declare function publicRepeaterRows(field: ContentField, value: unknown): {
    field: ContentField;
    value: unknown;
}[][];

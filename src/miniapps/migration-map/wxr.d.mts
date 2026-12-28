// Runtime supplied by the local WXR reader in the static distribution.
export declare function readWxr(xml: string): string[];
export declare function inspectWxr(
  xml: string,
  custom?: string,
): { entries: { link: string; type: string }[]; summary: string };

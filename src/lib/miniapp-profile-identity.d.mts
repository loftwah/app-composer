// Generated from checked TypeScript; edit the corresponding .mts source. MIT.
export declare const socials: {
    readonly website: "Website";
    readonly github: "GitHub";
    readonly x: "X";
    readonly linkedin: "LinkedIn";
    readonly bluesky: "Bluesky";
    readonly mastodon: "Mastodon";
    readonly instagram: "Instagram";
    readonly youtube: "YouTube";
    readonly customLink: "Personal link";
};
export declare const identityFields: {
    readonly bio: readonly ["Longer bio", 1000];
    readonly shareTitle: readonly ["Sharing title", 100];
    readonly shareDescription: readonly ["Sharing description", 240];
    readonly shareAlt: readonly ["Preview image description", 240];
    readonly avatarAlt: readonly ["Portrait description", 240];
    readonly bannerAlt: readonly ["Banner description", 240];
    readonly mastodon: readonly ["Mastodon", 2048];
    readonly instagram: readonly ["Instagram", 2048];
    readonly youtube: readonly ["YouTube", 2048];
    readonly customLink: readonly ["Personal link", 2048];
    readonly customLabel: readonly ["Personal link label", 48];
    readonly socialOrder: readonly ["Visible links in order", 150];
    readonly accent: readonly ["Accent", 12];
};
export declare function identityFieldsFrom(value: Record<string, unknown>): Record<string, string>;
export declare function visibleSocials(c: Record<string, unknown>): {
    key: string;
    label: string;
    href: string;
}[];
export declare function publicIdentity(c: Record<string, unknown>): {
    [x: string]: unknown;
};

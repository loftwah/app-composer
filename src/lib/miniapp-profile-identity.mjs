// Generated from checked TypeScript; edit the corresponding .mts source. MIT.
// App-owned profile data. These are optional additions to a collection, not
// installation settings or a grant to list a profile.
export const socials = {
    website: "Website",
    github: "GitHub",
    x: "X",
    linkedin: "LinkedIn",
    bluesky: "Bluesky",
    mastodon: "Mastodon",
    instagram: "Instagram",
    youtube: "YouTube",
    customLink: "Personal link",
};
export const identityFields = {
    bio: ["Longer bio", 1000],
    shareTitle: ["Sharing title", 100],
    shareDescription: ["Sharing description", 240],
    shareAlt: ["Preview image description", 240],
    avatarAlt: ["Portrait description", 240],
    bannerAlt: ["Banner description", 240],
    mastodon: ["Mastodon", 2048],
    instagram: ["Instagram", 2048],
    youtube: ["YouTube", 2048],
    customLink: ["Personal link", 2048],
    customLabel: ["Personal link label", 48],
    socialOrder: ["Visible links in order", 150],
    accent: ["Accent", 12],
};
const hosts = {
    instagram: ["instagram.com", "www.instagram.com"],
    youtube: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
};
export function identityFieldsFrom(value) {
    const out = {};
    for (const [key, [label, max]] of Object.entries(identityFields)) {
        if (!Object.hasOwn(value, key))
            continue;
        const raw = value[key];
        if (typeof raw !== "string" ||
            raw.length > max ||
            /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(raw) ||
            (key !== "bio" && /[\r\n\t]/.test(raw)))
            throw Error("Check " + label + ".");
        let text = raw.trim();
        if (text && max === 2048) {
            let url;
            try {
                url = new URL(text);
            }
            catch {
                throw Error("Use a full HTTPS address for " + label + ".");
            }
            if (url.protocol !== "https:" ||
                url.username ||
                url.password ||
                url.href.length > max ||
                (hosts[key] && !hosts[key].includes(url.hostname)))
                throw Error("Use a public HTTPS " + label + " address without credentials.");
            text = url.href;
        }
        if (key === "accent" && !["", "lagoon", "orchid", "sunset"].includes(text))
            throw Error("Choose a supported accent.");
        if (key === "socialOrder" && text && text !== "none") {
            const order = text.split(",").map((s) => s.trim());
            if (order.some((k) => !Object.hasOwn(socials, k)) ||
                new Set(order).size !== order.length)
                throw Error("List each visible link once, separated by commas.");
            text = order.join(",");
        }
        out[key] = text;
    }
    return out;
}
export function visibleSocials(c) {
    const all = Object.keys(socials);
    // Bluesky was historically stored but not rendered. Showing it is opt-in.
    const ordered = c.socialOrder
        ? String(c.socialOrder).split(",")
        : all.filter((k) => k !== "bluesky");
    return ordered.flatMap((k) => {
        if (!Object.hasOwn(socials, k) || !c[k])
            return [];
        try {
            const url = new URL(String(c[k]));
            if (url.protocol !== "https:" || url.username || url.password)
                return [];
            return [
                {
                    key: k,
                    label: k === "customLink" && c.customLabel
                        ? String(c.customLabel)
                        : socials[k],
                    href: url.href,
                },
            ];
        }
        catch {
            return [];
        }
    });
}
export function publicIdentity(c) {
    const visible = visibleSocials(c).map((s) => s.key);
    const out = { ...c };
    for (const k of Object.keys(socials))
        if (out[k] && !visible.includes(k))
            delete out[k];
    if (!visible.includes("customLink"))
        delete out.customLabel;
    return out;
}

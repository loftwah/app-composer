// Generated from checked TypeScript; edit the corresponding .mts source. MIT.
import { achievementCollection } from "./miniapp-achievements.mjs";
import { tagCollection } from "./miniapp-tag-fields.mjs";
export interface MiniappContext {
    user?: {
        id?: string;
        role: number;
    };
    request: Request;
    input: unknown;
}
export interface ReferenceApp {
    commit: string;
    origin: string;
}
export type ReferenceApps = Record<"guestbook" | "showcase", ReferenceApp>;
export interface NativeAppItem extends Record<string, unknown> {
    id: string;
    status: string;
}
export declare function manageMiniapps(ctx: MiniappContext, runtime: unknown, pins: Record<string, string>, referenceApps?: ReferenceApps): Promise<import("./miniapp-profile-settings.mjs").ProfileReview | {
    ok: true;
    file: import("./miniapp-profile-settings-fields.mts").ProfileSettingsFile;
} | {
    ok: true;
    saved: true;
    config: import("./miniapp-profile-settings-fields.mts").ProfileValues;
    changedFields: import("./miniapp-profile-settings-fields.mts").ProfileSettingKey[];
} | {
    ok: boolean;
    supported: boolean;
    message: string;
    workspace: string | null;
    workspaces: {
        id: string;
        name: string;
        role: "owner" | "editor";
    }[];
    sources: {
        workspace: string;
        stack: string;
        instance: string;
        expectedRevision: number;
        stackName: string;
        label: string;
        shared: boolean;
        source: {
            kind: string;
            version: number;
            resource: string;
            configuration: number;
        };
    }[];
    code?: undefined;
    selection?: undefined;
    source?: undefined;
    linked?: undefined;
    configured?: undefined;
    invitation?: undefined;
    outcome?: undefined;
} | {
    message: string;
    card?: {
        id: string;
        status: "draft" | "published" | "hidden";
    } | undefined;
    ok: boolean;
    workspace: string;
    source: {
        kind: string;
        version: number;
        resource: string;
        configuration: number;
    };
    item: string;
    outcome: string;
    code?: undefined;
    supported?: undefined;
    workspaces?: undefined;
    sources?: undefined;
    selection?: undefined;
    linked?: undefined;
    configured?: undefined;
    invitation?: undefined;
} | {
    ok: boolean;
    selection: {
        workspace: string;
        stack: string;
        instance: string;
        expectedRevision: number;
    };
    source: {
        kind: "guestbook.resource";
        version: 1;
        resource: string;
        configuration: number;
    };
    linked: {
        kind: "guestbook.resource";
        version: 1;
        resource: string;
        configuration: number;
    } | null;
    configured: boolean;
    invitation: {
        state: "none" | "closed" | "open" | "paused" | "full" | "unavailable";
        configuration?: number | undefined;
        contribute?: string | undefined;
        collection?: string | undefined;
    };
    outcome: string;
    message: string;
    code?: undefined;
    supported?: undefined;
    workspace?: undefined;
    workspaces?: undefined;
    sources?: undefined;
} | {
    unresolved?: {
        ok: boolean;
        workspace: string;
        source: {
            kind: "guestbook.resource";
            version: 1;
            resource: string;
            configuration: number;
        };
        item: string;
        outcome: "unknown";
        message: string;
    } | undefined;
    ok: boolean;
    selection: {
        workspace: string;
        stack: string;
        instance: string;
        expectedRevision: number;
    };
    source: {
        kind: "guestbook.resource";
        version: 1;
        resource: string;
        configuration: number;
    };
    title: string;
    visible: boolean;
    pending: boolean;
    items: {
        id: string;
        caption: string;
        author: string;
    }[];
    code?: undefined;
    message?: undefined;
    supported?: undefined;
    workspace?: undefined;
    workspaces?: undefined;
    sources?: undefined;
    linked?: undefined;
    configured?: undefined;
    invitation?: undefined;
    outcome?: undefined;
} | {
    ok: boolean;
    code: string;
    message: string;
} | {
    ok: boolean;
    observation: import("./postcard-observation.ts").PostcardObservation;
    png?: undefined;
    restored?: undefined;
    review?: undefined;
    id?: undefined;
} | {
    ok: boolean;
    png: string;
    observation?: undefined;
    restored?: undefined;
    review?: undefined;
    id?: undefined;
} | {
    ok: boolean;
    restored: boolean;
    observation?: undefined;
    png?: undefined;
    review?: undefined;
    id?: undefined;
} | {
    ok: boolean;
    review: Record<string, unknown>;
    observation?: undefined;
    png?: undefined;
    restored?: undefined;
    id?: undefined;
} | {
    version: 1;
    profile: {
        id: string;
        revision: string;
        name: string;
        handle: string;
        description: string;
        shareImage: string;
    };
    approved: import("./miniapp-share-card.mjs").ShareImage | null;
    previous: {
        shareImage: string;
        approved: import("./miniapp-share-card.mjs").ShareImage | null;
    } | null;
    ok: boolean;
    observation?: undefined;
    png?: undefined;
    restored?: undefined;
    review?: undefined;
    id?: undefined;
} | {
    config: Record<string, unknown>;
    items: NativeAppItem[];
    tagCollection?: ReturnType<typeof tagCollection> | null;
    tagProblem?: string;
    achievementCollection?: ReturnType<typeof achievementCollection> | null;
    achievementProblem?: string;
    capacity?: {
        version: number;
        app: string;
        site: string;
        revision: string;
        capture: string;
        observedAt: string;
        enabled: boolean;
        paused: boolean;
        pending: number;
        stored: number;
        daily: number;
        limits: {
            pending: number;
            stored: number;
            daily: number;
        };
        reasons: string[];
    } | null | undefined;
    ok: boolean;
    app: "guestbook" | "showcase";
    site: string;
    revision: string;
    observation?: undefined;
    png?: undefined;
    restored?: undefined;
    review?: undefined;
    id?: undefined;
} | {
    ok: boolean;
    id: string | null;
    observation?: undefined;
    png?: undefined;
    restored?: undefined;
    review?: undefined;
}>;

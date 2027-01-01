// Generated from checked TypeScript; edit the corresponding .mts source. MIT.
export interface SetupPreferences {
    version: 1;
    destination: "preview" | "existing-domain" | "new-domain";
    hostname: string;
}
export interface AssistancePreference {
    version: 1;
    level: "easy" | "guided" | "advanced";
}
export declare const setupPreferenceKey = "composer:ready:preferences:v1";
export declare const defaultSetupPreferences: Readonly<SetupPreferences>;
export declare function validateSetupPreferences(input: unknown): SetupPreferences;
export declare function setupPreferenceHandoff(input: unknown): string;
export declare const assistancePreferenceKey = "composer:assistance:v1";
export declare const defaultAssistancePreference: Readonly<AssistancePreference>;
export declare const assistanceLevels: Readonly<{
    easy: {
        label: string;
        help: string;
    };
    guided: {
        label: string;
        help: string;
    };
    advanced: {
        label: string;
        help: string;
    };
}>;
export declare function validateAssistancePreference(input: unknown): AssistancePreference;
export declare function assistanceHandoff(input: unknown): string;

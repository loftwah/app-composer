export function validText(value: unknown, max: number, label: string): string;

export interface Spec {
  projectDirection?: import("./project-direction.mjs").ProjectDirection;
  deviceTarget?: import("./device-support.mjs").DeviceTarget;
  maintenance?: {
    task: "health" | "verify" | "updates" | "accessibility" | "costs";
    scope: "assess" | "prepare";
    revision: 1;
    journey?: "postcard-form/v1" | "enquiry/v1";
  };
  mediaStudio?: {
    version: 3;
    focus: "image" | "video" | "sound" | "both";
    imageModel: "studio-print" | "studio-film" | "studio-craft" | "studio-quick";
    videoModel: "hailuo-standard" | "kling-standard";
    audioModel: "studio-score" | "studio-voice";
    audioSeconds: 10 | 15 | 20 | 25 | 30;
    aspect: "portrait" | "square" | "landscape" | "wide";
    durationSeconds: number;
    projectName: string;
  };
  version: 2;
  preset: string;
  apps: string[];
  sources: import("./app-settings.mjs").AppSource[];
  appSettings: Record<string, Record<string, string>>;
  config: { title: string; intro: string; theme: string; layout: string };
  privacy: string;
  cards: { title: string; url: string }[];
  deployment: { mode: string; hostname: string; approval: string };
  delivery: { profile: DeliveryProfile; runner: string };
  updates: string;
  decisions: Record<string, string>;
}
export interface Question {
  id: string;
  title: string;
  help: string;
  recommend: string;
  when?: Record<string, string[]>;
  options: string[][];
}
export const presets: Record<
  string,
  {
    apps: string[];
    sources: import("./app-settings.mjs").AppSource[];
    appSettings: Record<string, Record<string, string>>;
    title: string;
    intro: string;
  }
>;
export const questions: Question[];
export function validateSpec(input: unknown): Spec;
export function handoff(spec: Spec): string;
export function pruneAnswers(
  answers: Record<string, string>,
): Record<string, string>;
export function visibleQuestions(answers: Record<string, string>): Question[];
export function explorerSpec(answers: Record<string, string>): Spec;

export const specVersion: 2;
export const mediaStudioRevision: 3;
export const mediaImageModels: string[];
export const mediaVideoModels: string[];
export const mediaAudioModels: string[];
export const mediaAspects: string[];
export const mediaVideoDurations: Record<string, number[]>;
export const mediaDurations: number[];
export const mediaAudioSeconds: number[];
export function mediaStudioRecovery(value: unknown): string;
export function defaultMediaStudio(config?: { title?: string }): NonNullable<Spec["mediaStudio"]>;
export function validateMediaStudio(value: unknown): Spec["mediaStudio"];
export function journeyInstructions(id: string): string;
export const maintenanceRevision: 1;
export const maintenanceTasks: Record<
  "health" | "verify" | "updates" | "accessibility" | "costs",
  string
>;
export const maintenanceScopes: ("assess" | "prepare")[];
export function validateMaintenance(
  value: unknown,
): Spec["maintenance"];
export type DeliveryProfile = "local" | "github-actions" | "depot" | "off" | "existing-runner";
export const deliveryModes: Record<DeliveryProfile, { label: string; help: string }>;
export const deliveryProfiles: DeliveryProfile[];
export function deliveryWorkflow(profile: string): { path: string; yaml: string } | undefined;
export const deliveryRunners: ("jenkins" | "gitlab" | "buildkite" | "other")[];
export const deliveryCommands: string[];
export function validateDelivery(value: unknown): Spec["delivery"];

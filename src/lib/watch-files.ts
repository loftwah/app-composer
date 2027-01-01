import videoExports from "../data/video-exports.json" with { type: "json" };
import { appComposerTourHistoricalMedia, appComposerTourMedia } from "./app-composer-tour.mjs";
import { doomEdgePlayback } from "./doom-edge.mjs";

import { samples } from "./tekz-samples.mjs";
import { films } from "./tekz.mjs";

export const files: Record<string, { type: string; key: string }> = {
  ...Object.fromEntries(videoExports.map(({name, hash}) => [
    name, {type:"video/mp4", key:"share/video/" + hash + "/" + name},
  ])),
  ...Object.fromEntries([...Object.values(appComposerTourMedia), ...appComposerTourHistoricalMedia, ...Object.values(doomEdgePlayback)].map(
    ({ publicName, type, key }) => [publicName, { type, key }],
  )),
  "tool-call-race-feature-f7be2613.mp4": { type: "video/mp4", key: "articles/tool-call-race/20261201/feature-f7be2613.mp4" },
  "tool-call-race-portrait-874c588d.mp4": { type: "video/mp4", key: "articles/tool-call-race/20261201/portrait-874c588d.mp4" },
  "bodyboarding-a3f5034b.mp4": { type: "video/mp4", key: "articles/loftwah-pro-bodyboarding/20261220/film-a3f5034b.mp4" },
  "bodyboarding-6ab6d883.mp4": { type: "video/mp4", key: "articles/loftwah-pro-bodyboarding/20261220/film-6ab6d883.mp4" },
  "bodyboarding-aebfcd46.mp4": { type: "video/mp4", key: "articles/loftwah-pro-bodyboarding/20261220/film-aebfcd46.mp4" },
  "bodyboarding-e1330fc1.mp4": { type: "video/mp4", key: "articles/loftwah-pro-bodyboarding/20261220/film-e1330fc1.mp4" },
  "bodyboarding-1d9e0e79.mp4": { type: "video/mp4", key: "articles/loftwah-pro-bodyboarding/20261220/film-1d9e0e79.mp4" },
  "bodyboarding-1e557cb2.mp4": { type: "video/mp4", key: "articles/loftwah-pro-bodyboarding/20261220/film-1e557cb2.mp4" },
  "bodyboarding-b0bfe0d9.mp4": { type: "video/mp4", key: "articles/loftwah-pro-bodyboarding/20261220/film-b0bfe0d9.mp4" },
  "bodyboarding-40364a84.mp4": { type: "video/mp4", key: "articles/loftwah-pro-bodyboarding/20261220/film-40364a84.mp4" },
  "bodyboarding-cd82cc42.mp4": { type: "video/mp4", key: "articles/loftwah-pro-bodyboarding/20261220/film-cd82cc42.mp4" },
  ...Object.fromEntries(samples.map(name => [
    name, { type: "audio/mpeg", key: "articles/protektahz-live/20261220/" + name },
  ])),
  ...Object.fromEntries(Object.values(films).map(name => [
    name, { type: "video/mp4", key: "articles/protektahz-live/20261220/" + name },
  ])),
  "bodyboarding-e5304a3c.mp4": { type: "video/mp4", key: "articles/loftwah-pro-bodyboarding/20261215/film-e5304a3c.mp4" },
  "bodyboarding-e4e9b501.mp4": { type: "video/mp4", key: "articles/loftwah-pro-bodyboarding/20261215/film-e4e9b501.mp4" },
  "house-robot-master-e4d9137e.mp4": {
    type: "video/mp4",
    key: "articles/house-is-the-robot/20261225/film-master-e4d9137e.mp4",
  },
  "house-robot-vertical-4083e896.mp4": {
    type: "video/mp4",
    key: "articles/house-is-the-robot/20261225/film-vertical-4083e896.mp4",
  },
  "house-robot-master-840cc974.mp4": {
    type: "video/mp4",
    key: "articles/house-is-the-robot/20261225/film-master-840cc974.mp4",
  },
  "house-robot-vertical-67b917ff.mp4": {
    type: "video/mp4",
    key: "articles/house-is-the-robot/20261225/film-vertical-67b917ff.mp4",
  },
  "developer-advocate-52bff8e1.mp4": {
    type: "video/mp4",
    key: "articles/developer-advocate-2027/20261213/film-52bff8e1.mp4",
  },
  "developer-advocate-67307c1b.mp4": {
    type: "video/mp4",
    key: "articles/developer-advocate-2027/20261213/film-67307c1b.mp4",
  },
  "developer-advocate-53cdfff7.mp4": {
    type: "video/mp4",
    key: "articles/developer-advocate-2027/20261213/film-53cdfff7.mp4",
  },
  "developer-advocate-a692dd6b.mp4": {
    type: "video/mp4",
    key: "articles/developer-advocate-2027/20261213/film-a692dd6b.mp4",
  },
  "maestro-authorship-f7a513bd.mp4": {
    type: "video/mp4",
    key: "articles/maestro-authorship/20261203/film-f7a513bd.mp4",
  },
  "maestro-authorship-share-pack-20261203-v2.zip": {
    type: "application/zip",
    key: "articles/maestro-authorship/20261203/share-pack-20261203-v2.zip",
  },
  "tinnitus-lab-care-beyond-the-appointment-20261202.mp4": {
    type: "video/mp4",
    key: "articles/tinnitus-lab/20261202/care-beyond-the-appointment-1080p25-v2.mp4",
  },
  "tinnitus-lab-care-beyond-the-appointment-eee130ea.mp4": {
    type: "video/mp4",
    key: "articles/tinnitus-lab/20261202/care-beyond-the-appointment-eee130ea.mp4",
  },
  "depot-built-for-the-way-we-build-now-20261129.mp4": {
    type: "video/mp4",
    key: "articles/depot-agent-feedback-loop/20261129/depot-1080p25-v1.mp4",
  },
  "depot-part-two-20261129.mp4": {
    type: "video/mp4",
    key: "articles/depot-agent-feedback-loop/20261129/depot-part-two-clean-v2.mp4",
  },
  "depot-part-two-captioned-20261129.mp4": {
    type: "video/mp4",
    key: "articles/depot-agent-feedback-loop/20261129/depot-part-two-captioned-v2.mp4",
  },
  "depot-part-two-vertical-20261129.mp4": {
    type: "video/mp4",
    key: "articles/depot-agent-feedback-loop/20261129/depot-part-two-promo-vertical-v2.mp4",
  },
  // NotebookLM originals stay outside Git. The briefing exposes these exact four objects.
  "notebooklm-idea-to-operation-20261120.mp4": { type: "video/mp4", key: "notebooklm/20261120/From_Idea_to_Operation.mp4" },
  "notebooklm-prompts-to-production-20261120.m4a": { type: "audio/mp4", key: "notebooklm/20261120/From_AI_Prompts_to_Production_Software.m4a" },
  "notebooklm-replacing-wordpress-20261120.m4a": { type: "audio/mp4", key: "notebooklm/20261120/Replacing_WordPress_with_App_Composer.m4a" },
  "notebooklm-overview-20261120.pdf": { type: "application/pdf", key: "notebooklm/20261120/App_Composer_Overview.pdf" },
  "overview.mp4": { type: "video/mp4", key: "media-studio/films/overview.mp4" },
  "walkthrough.mp4": { type: "video/mp4", key: "media-studio/films/walkthrough.mp4" },
  "overview.vtt": { type: "text/vtt; charset=utf-8", key: "media-studio/films/overview.vtt" },
  "walkthrough.vtt": { type: "text/vtt; charset=utf-8", key: "media-studio/films/walkthrough.vtt" },
  "overview.srt": { type: "text/plain; charset=utf-8", key: "media-studio/films/overview.srt" },
  "walkthrough.srt": { type: "text/plain; charset=utf-8", key: "media-studio/films/walkthrough.srt" },
  "overview.txt": { type: "text/plain; charset=utf-8", key: "media-studio/films/overview.txt" },
  "walkthrough.txt": { type: "text/plain; charset=utf-8", key: "media-studio/films/walkthrough.txt" },
  "overview-poster.jpg": { type: "image/jpeg", key: "media-studio/films/overview-poster.jpg" },
  "walkthrough-poster.jpg": { type: "image/jpeg", key: "media-studio/films/walkthrough-poster.jpg" },
  // The 15 November showcase and teaser are Remotion edits served from R2 so
  // playback keeps byte ranges and an immutable cache like the two guides.
  "media-studio-showcase.mp4": { type: "video/mp4", key: "media-studio/films/media-studio-showcase-1080p.mp4" },
  "media-studio-showcase.vtt": { type: "text/vtt; charset=utf-8", key: "media-studio/films/media-studio-showcase.vtt" },
  "media-studio-showcase.srt": { type: "text/plain; charset=utf-8", key: "media-studio/films/media-studio-showcase.srt" },
  "media-studio-showcase.txt": { type: "text/plain; charset=utf-8", key: "media-studio/films/media-studio-showcase.txt" },
  "media-studio-showcase-poster.jpg": { type: "image/jpeg", key: "media-studio/films/showcase-poster.jpg" },
  "media-studio-teaser.mp4": { type: "video/mp4", key: "media-studio/films/media-studio-teaser-1080x1920.mp4" },
  "media-studio-teaser.vtt": { type: "text/vtt; charset=utf-8", key: "media-studio/films/media-studio-teaser.vtt" },
  "media-studio-teaser.srt": { type: "text/plain; charset=utf-8", key: "media-studio/films/media-studio-teaser.srt" },
  "media-studio-teaser.txt": { type: "text/plain; charset=utf-8", key: "media-studio/films/media-studio-teaser.txt" },
  "media-studio-teaser-poster.jpg": { type: "image/jpeg", key: "media-studio/films/teaser-poster.jpg" },
  "media-studio-teaser-recut.mp4": { type: "video/mp4", key: "media-studio/films/media-studio-teaser-recut-20261117.mp4" },
  "media-studio-teaser-recut.vtt": { type: "text/vtt; charset=utf-8", key: "media-studio/films/media-studio-teaser-recut-20261117.vtt" },
  "media-studio-teaser-recut.srt": { type: "text/plain; charset=utf-8", key: "media-studio/films/media-studio-teaser-recut-20261117.srt" },
  "media-studio-teaser-recut.txt": { type: "text/plain; charset=utf-8", key: "media-studio/films/media-studio-teaser-recut-20261117.txt" },
  "studio-social-kit.mp4": { type: "video/mp4", key: "media-studio/films/studio-social-kit-20261117.mp4" },
  "studio-social-kit.jpg": { type: "image/jpeg", key: "media-studio/films/studio-social-kit-20261117.jpg" },
  "studio-social-kit.vtt": { type: "text/vtt; charset=utf-8", key: "media-studio/films/studio-social-kit-20261117.vtt" },
  "brand-916-motion.mp4": {
    type: "video/mp4",
    key: "media-studio/brand/brand-916-motion-20261114.mp4",
  },
};

export const watchReleasePaths = Object.keys(files).map(name => "/media-studio/watch/" + encodeURIComponent(name));

export const watchMediaPaths = Object.entries(files)
  .filter(([, file]) => /^(audio|video|image)\//.test(file.type))
  .map(([name]) => "/media-studio/watch/" + encodeURIComponent(name));

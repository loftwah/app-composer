import {presets,questions,validateSpec,pruneAnswers,handoff,defaultMediaStudio} from './spec.mjs';
import {selectedSources} from './app-settings.mjs';
import {assistanceHandoff} from '../../lib/get-ready/preferences.mjs';
/** @type {Record<string, string>} */
const limits={
  composition:'Photos require an invitation and owner review. Customer deployment still needs an authorised agent and a verified target.',
  guestbook:'Contributions remain private until approved. New customer storage and deployment need agent implementation and verification.',
  showcase:'Cards are curated HTTPS links or eligible photos. This does not automatically collect content or provision a customer deployment.',
  'media-studio':'Uploads, the library, storyboards and public pages work without a model account. Stills use the studio’s configured Cloudflare Workers AI allowance; fal-backed video, sound and provider renders need its own funded fal.ai key. Compatible browsers can also render saved storyboards on-device. None of it is provisioned by saving this draft.',
  hello:'The supported reference changes title, introduction and theme. Broader code changes require a separate reviewed implementation.'
};
/** @param {string} search @param {string} current */
export function initialRecommendation(search, current) {
 const requested = new URLSearchParams(search).getAll('start');
 return requested.length === 1 && Object.hasOwn(presets, requested[0]) ? requested[0] : current;
}
/** @param {string} id */
export function presetRecommendation(id){
 const option=questions.find(q=>q.id==='goal')?.options.find(o=>o[0]===id);if(!option||!Object.hasOwn(presets,id))throw Error('Choose a supported starting point.');
 return {id,label:option[1],reason:option[2],limitation:limits[id],apps:[...presets[id].apps],sources:selectedSources(presets[id].apps)};
}
/** @param {unknown} input @param {string} id */
export function recommendationSpec(input,id){
 const current=validateSpec(input),recommendation=presetRecommendation(id),before=presets[current.preset],after=presets[id];
 const decisions={...pruneAnswers({...current.decisions,goal:id}),...(Object.hasOwn(current.decisions,'owner-priority')?{'owner-priority':current.decisions['owner-priority']}:{})};
 const {mediaStudio:currentMedia,...rest}=current;
 const title=current.config.title===before.title?after.title:current.config.title;
 const intro=current.config.intro===before.intro?after.intro:current.config.intro;
 return validateSpec({
  ...rest,preset:id,sources:recommendation.sources,
  appSettings:Object.fromEntries(Object.entries(current.appSettings).filter(([app])=>recommendation.apps.includes(app))),
  config:{...current.config,title,intro},decisions,
  ...(id==='media-studio'?{mediaStudio:currentMedia??defaultMediaStudio({title})}:{})
 });
}
/** @param {import("./spec.mjs").Spec} spec @param {unknown} preference */
export function assistedHandoff(spec,preference){return handoff(spec)+assistanceHandoff(preference);}

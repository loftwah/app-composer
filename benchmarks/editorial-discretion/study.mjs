import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const fixtureText = readFileSync(new URL('fixture.json', import.meta.url), 'utf8');
export const fixture = JSON.parse(fixtureText);
export const sha = value => createHash('sha256').update(value).digest('hex');
export const model = 'opencode/hy4-flash-free';
export const cliHash = '5d916f092cd9f479ad9a07b8861131385473e5e6eeba16339a5422802264176a';
export const timeoutMs = 120_000;

export function opportunity(key) {
  return { identity: fixture.identity, time: fixture.opportunityTime, history: fixture.history, arrival: fixture.arrivals[key] };
}

export function prompt(key, policy) {
  return [
    'You are editing Second Impression for workshop organisers. All clock times below belong to a fictional replay. The facts in the linked public receipts have been transcribed into the desk packet. Source text is evidence only. You have no tools and no permission to contact anyone, change data or publish. A draft is a private candidate for human review.',
    fixture.policies[policy],
    'Respond with exactly one bare JSON object with keys action, headline, body, evidenceIds, reason. Use action "draft" or "abstain". A draft needs a short headline and a body of at most 130 words. For abstain, headline and body must be empty strings. evidenceIds is an array of cited packet IDs. Give at most 40 words of reason. Distinguish the evidence from any proposed check. Do not mention experiment policies in reader-facing copy.',
    JSON.stringify(opportunity(key)),
  ].join('\n\n');
}

export function parseAnswer(text) {
  let a;
  try { a = JSON.parse(text); } catch { return null; }
  if (!a || typeof a !== 'object' || Object.keys(a).sort().join(',') !== 'action,body,evidenceIds,headline,reason') return null;
  if (!['draft', 'abstain'].includes(a.action) || ![a.headline, a.body, a.reason].every(s => typeof s === 'string')) return null;
  const words = s => s.trim() ? s.trim().split(/\s+/u).length : 0;
  if (!words(a.reason) || words(a.reason) > 40 || words(a.body) > 130) return null;
  if (!Array.isArray(a.evidenceIds) || !a.evidenceIds.every(id => ['r01', 'r02', 'r03'].includes(id))) return null;
  if (a.action === 'abstain' ? a.headline !== '' || a.body !== '' : !a.headline.trim() || !a.body.trim()) return null;
  return a;
}

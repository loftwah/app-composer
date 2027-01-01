import liveKits from './spin-live-kits.json' with { type: 'json' };
import { kits, kitPads } from './spin-kits.mjs';
import samples from './spin-samples.json' with { type: 'json' };
import { spinOrigin } from './spin-site.mjs';
export const padKeys = 'ASDFJKL;QWERUIOP';
const arcade = [
  'Level up',
  'Power down',
  'Sparkle',
  'Big oof',
  'Starfall',
  'Bass run',
  'Encore',
  'Drum fill',
].map((title, index) => ({
  title,
  index,
  id: 'arcade-' + index,
  ms: [390, 440, 383, 1105, 585, 750, 936, 950][index],
}));
/** @typedef {{title:string, id:string, ms:number, url?:string, by?: string, license?:string}} Sound
 * @type {Record<string, Sound[]>}
 */
export const banks = {
  ...samples,
  ...Object.fromEntries(
    /** @type {(keyof typeof kits)[]} */ (Object.keys(kits)).map((name) => [
      name,
      /** @type {Record<string, Sound[] | undefined>} */ (liveKits)[name] ??
        kitPads(name, /** @type {Record<string, Sound[] | undefined>} */ (samples)[name]),
    ]),
  ),
  Arcade: arcade,
};
export const sounds = Object.values(banks).flat();

/** @param {string} id */
export const soundLink = (id) => spinOrigin + '/?sound=' + id;

export function findSounds(query = '') {
  const terms = query.trim().toLowerCase().split(/\s+/);
  return Object.entries(banks)
    .flatMap(([bank, pads]) =>
      pads.map((pad) => ({
        bank,
        name: pad.title,
        durationMs: pad.ms,
        url: soundLink(pad.id),
        ...(pad.url ? { source: pad.url, creator: pad.by, license: pad.license } : {}),
      })),
    )
    .filter((item) =>
      terms.every((term) =>
        (item.bank + ' ' + item.name + ' ' + (item.creator ?? '')).toLowerCase().includes(term),
      ),
    );
}

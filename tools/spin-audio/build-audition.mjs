#!/usr/bin/env node
// Build the static local audition page at tools/spin-audition/index.html.
// Usage: node tools/spin-audio/build-audition.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { banks, sounds } from '../../src/lib/spin-sounds.mjs';
import { grooveNames, kits } from '../../src/lib/spin-kits.mjs';
import { allVoices } from '../../src/lib/spin-voice.mjs';

const afterReport = existsSync('tools/spin-audio/report.json')
  ? JSON.parse(readFileSync('tools/spin-audio/report.json', 'utf8'))
  : { sounds: [], variants: [], kits: {} };
const beforeReport = existsSync('tools/spin-audio/baseline.json')
  ? JSON.parse(readFileSync('tools/spin-audio/baseline.json', 'utf8'))
  : { sounds: [], kits: {} };
const afterById = new Map([...afterReport.sounds, ...afterReport.variants].map((s) => [s.id, s]));
const beforeById = new Map(beforeReport.sounds.map((s) => [s.id, s]));

const note = `All audio here is local. After audio reads public/spin-brand/sounds; Before audio is the
baseline capture in tools/spin-audition/before (old synthesised kits rendered through the old engine).
Measurements are automated FFmpeg readings, not listening tests.`;
writeFileSync('tools/spin-audition/README.txt', note + '\n');

const data = {
  generatedAt: new Date().toISOString(),
  kits: Object.keys(banks).map((name) => ({
    name,
    isKit: name in kits,
    grooveName: grooveNames[name] ?? null,
    bpm: kits[name]?.[4] ?? 92,
    swing: kits[name]?.[5] ?? 0.16,
    pads: banks[name].map((pad) => ({
      id: pad.id,
      title: pad.title,
      category: pad.category ?? null,
      choke: pad.choke ?? null,
      synth: 'kit' in pad,
      ms: pad.ms ?? null,
      name: pad.name ?? null,
      by: pad.by ?? null,
      url: pad.url ?? null,
      license: pad.license ?? null,
      source: pad.source ?? null,
      credits: pad.credits ?? null,
      voices: allVoices(pad)
        .filter((v) => v !== pad)
        .map((v) => ({ id: v.id, kind: v.max !== undefined ? `soft ≤${Math.round(v.max * 100)}%` : 'round robin', name: v.name ?? null, by: v.by ?? null, url: v.url ?? null })),
      hasBeforeFile: existsSync('tools/spin-audition/before/' + pad.id + '.mp3'),
      beforeMetrics: beforeById.get(pad.id) ?? null,
      afterMetrics: afterById.get(pad.id) ?? null,
      hasGrooveBefore: name in beforeReport.kits,
      grooveAfter: afterReport.kits[name] ?? null,
      grooveBefore: beforeReport.kits[name] ?? null,
    })),
  })),
  allSounds: sounds
    .filter((s) => !('index' in s))
    .map((s) => ({ id: s.id, title: s.title, bank: Object.keys(banks).find((b) => banks[b].includes(s)), by: s.by ?? 'Original', hasBefore: existsSync('tools/spin-audition/before/' + s.id + '.mp3') })),
};

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Spin Drum Machine · Audio Audition</title>
<style>
  :root { color-scheme: dark; --bg:#0b0c10; --panel:#16181e; --panel2:#1e2129; --line:#343a46; --ink:#f3f5fa; --dim:#9aa4b2; --mint:#8affdc; --amber:#ffd079; --pink:#ff8ab1; --blue:#8cc8ff; --radius:12px; }
  * { box-sizing:border-box; }
  body { margin:0; font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif; background:radial-gradient(circle at top left,#1a1c2a,#090a0e 55%); color:var(--ink); }
  header { padding:22px clamp(14px,3vw,34px) 10px; display:flex; flex-wrap:wrap; gap:14px 24px; align-items:end; justify-content:space-between; }
  h1 { font-size:clamp(20px,3vw,30px); letter-spacing:-.03em; margin:0; }
  h1 small { display:block; font-size:12px; color:var(--dim); font-weight:500; letter-spacing:0; margin-top:4px; }
  .controls { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
  select, input[type=search], button { font:inherit; color:var(--ink); background:var(--panel2); border:1px solid var(--line); border-radius:9px; padding:7px 10px; min-height:36px; }
  button { cursor:pointer; font-weight:700; }
  button:hover { border-color:var(--mint); }
  button.on, button[aria-pressed=true] { background:var(--mint); color:#0a1713; border-color:var(--mint); }
  main { padding:0 clamp(14px,3vw,34px) 40px; display:grid; grid-template-columns:minmax(0,1fr) 310px; gap:18px; align-items:start; }
  @media (max-width:880px) { main { grid-template-columns:1fr; } aside { order:-1; } }
  .stage { background:var(--panel); border:1px solid var(--line); border-radius:var(--radius); padding:14px; }
  .meta { display:flex; flex-wrap:wrap; gap:6px 14px; align-items:center; color:var(--dim); font-size:12px; margin-bottom:10px; }
  .meta strong { color:var(--ink); font-size:15px; }
  .badge { display:inline-block; padding:2px 7px; border-radius:99px; border:1px solid var(--line); font-size:11px; color:var(--amber); }
  .grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:9px; }
  @media (max-width:520px) { .grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
  .pad { background:linear-gradient(145deg,#30343d,#1c1e25); border:2px solid #4c525f; border-radius:10px; padding:9px; display:flex; flex-direction:column; gap:5px; cursor:pointer; min-height:96px; position:relative; }
  .pad[data-selected] { outline:2px solid var(--amber); outline-offset:2px; }
  .pad .top { display:flex; justify-content:space-between; color:var(--mint); font:700 11px monospace; }
  .pad strong { font-size:clamp(12px,1.1vw,15px); line-height:1.15; }
  .pad small { color:var(--dim); font-size:10px; overflow-wrap:anywhere; }
  .pad .play { align-self:flex-start; min-height:28px; padding:3px 8px; font-size:12px; background:#0d1015; }
  .pad .voices { display:flex; flex-wrap:wrap; gap:3px; }
  .pad .voices button { min-height:24px; padding:1px 5px; font-size:10px; font-weight:600; }
  .pad[data-playing] { background:var(--amber); color:#16120a; border-color:var(--amber); }
  .pad[data-playing] strong, .pad[data-playing] small { color:#16120a; }
  aside { background:var(--panel); border:1px solid var(--line); border-radius:var(--radius); padding:14px; display:grid; gap:12px; }
  aside h2 { margin:0; font-size:15px; }
  aside section { border-top:1px solid var(--line); padding-top:10px; display:grid; gap:7px; }
  aside label { display:grid; gap:4px; font-size:12px; color:var(--dim); }
  aside code { font:11px monospace; color:var(--mint); overflow-wrap:anywhere; }
  .metrics { display:grid; grid-template-columns:1fr 1fr; gap:4px 10px; font:11px monospace; color:var(--dim); }
  .metrics b { color:var(--ink); }
  .note { color:var(--dim); font-size:11px; }
  .beforeTag { color:var(--pink); }
  footer { padding:0 clamp(14px,3vw,34px) 28px; color:var(--dim); font-size:12px; }
  a { color:var(--mint); }
  .hidden { display:none !important; }
</style>
</head>
<body>
<header>
  <h1>Spin Drum Machine · Audio Audition <small>One local page for every pad, groove, velocity layer and round robin · automated checks, no listening claim</small></h1>
  <div class="controls">
    <label>Mode <button id="modeAfter" aria-pressed="true">After</button> <button id="modeBefore" aria-pressed="false">Before</button></label>
    <select id="bank" aria-label="Kit or bank"></select>
    <button id="playGroove">Play groove</button>
    <button id="stopAll">Stop</button>
    <input id="filter" type="search" placeholder="Filter pads or category" aria-label="Filter pads">
  </div>
</header>
<main>
  <div>
    <div class="stage">
      <div class="meta" id="bankMeta"></div>
      <div class="grid" id="grid"></div>
    </div>
    <p class="note" id="status" role="status"></p>
  </div>
  <aside>
    <h2>Selected pad</h2>
    <section id="padInfo"><span class="note">Click a pad to select it. Click a pad's ▶ to audition. Click a layer or RR chip to hear that variant.</span></section>
    <section>
      <h2>Swap this pad's sound</h2>
      <label>Library sample <select id="swapSelect"></select></label>
      <button id="swapApply">Use library sample on selected pad</button>
      <label>Or local audio file <input id="swapFile" type="file" accept="audio/*"></label>
      <button id="swapReset">Reset pad</button>
      <p class="note">Swap edits only this audition page. Export the mapping to take it into a studio session.</p>
      <button id="exportMap">Download custom map JSON</button>
    </section>
    <section>
      <h2>Listening notes</h2>
      <p class="note">After = new generated MP3s and rendered synthesis copies. Before = captured old engine/MP3s. Use headphones for low-end and layer checks; compare groove buttons for headroom and loudness.</p>
      <p class="note" id="kitStats"></p>
    </section>
  </aside>
</main>
<footer>Sources and licences are in tools/spin-audio/sources.json and tools/spin-audio/library.json. CC0 recordings: PhaseForge CC0 collection, Versilian Studios Virtuosity Drums and percussion, SFZ Instruments Body Percussion, Clipabay legacy Boom Bap/Trap pads. Original synthesis: Bit Crush, Found Rhythm and hybrid synth pads.</footer>
<script id="audition-data" type="application/json">${JSON.stringify(data).replaceAll('</', '<\\/')}</script>
<script>
const DATA = JSON.parse(document.getElementById('audition-data').textContent);
const $ = (id) => document.getElementById(id);
const afterBase = '../../public/spin-brand/sounds/';
const beforeBase = './before/';
const beatAfter = './beats-after/';
const beatBefore = './beats-before/';
const state = { bank: 'Jazz Club', before: false, filter: '', selected: null, overrides: new Map(), audio: null, playing: new Set(), beat: null };
const bankSelect = $('bank');
for (const kit of DATA.kits) {
  const o = document.createElement('option');
  o.value = kit.name;
  o.textContent = kit.isKit ? kit.name + (kit.grooveName ? ' · ' + kit.grooveName : '') : kit.name + ' (effects)';
  bankSelect.append(o);
}
for (const s of DATA.allSounds) {
  const o = document.createElement('option');
  o.value = s.id;
  o.textContent = (s.bank === 'Arcade' ? '' : s.bank + ' · ') + s.title + (s.by ? ' — ' + s.by : '');
  $('swapSelect').append(o);
}
bankSelect.value = state.bank;
const currentKit = () => DATA.kits.find((k) => k.name === state.bank);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function stopAll() {
  if (state.audio) { try { state.audio.pause(); } catch {} }
  for (const a of state.playing) { try { a.pause(); a.currentTime = 0; } catch {} }
  state.playing.clear();
  if (state.beat) { state.beat.pause(); state.beat.currentTime = 0; state.beat = null; }
  $('playGroove').textContent = 'Play groove';
  for (const el of document.querySelectorAll('.pad[data-playing]')) el.removeAttribute('data-playing');
}
function playFile(url, { onEnd, tag } = {}) {
  stopAll();
  const a = new Audio(url);
  state.audio = a;
  state.playing.add(a);
  if (tag) for (const el of document.querySelectorAll('.pad')) if (el.dataset.id === tag) el.setAttribute('data-playing','');
  a.onended = () => { state.playing.delete(a); if (tag) for (const el of document.querySelectorAll('.pad')) if (el.dataset.id === tag) el.removeAttribute('data-playing'); onEnd?.(); };
  a.onerror = () => $('status').textContent = 'Could not load ' + url;
  a.play().catch(() => $('status').textContent = 'Tap ▶ again to allow local audio playback.');
}

function sourceFor(pad, voiceId = null) {
  const override = state.overrides.get(pad.id);
  if (override) return override.url;
  if (voiceId) {
    if (state.before) return beforeBase + pad.id + '.mp3';
    return afterBase + voiceId + '.mp3';
  }
  if (state.before) return pad.hasBeforeFile ? beforeBase + pad.id + '.mp3' : null;
  return pad.synth ? './after/' + pad.id + '.mp3' : afterBase + pad.id + '.mp3';
}

function metricRow(pad) {
  const m = pad.afterMetrics; const b = pad.beforeMetrics;
  if (!m && !b) return '';
  const fmt = (x) => x == null ? '—' : (x > 0 ? '+' : '') + Number(x).toFixed(2);
  return '<div class="metrics">' +
    '<span>After peak</span><b>' + (m ? m.peakDb + ' dBFS' : '—') + '</b>' +
    '<span>Before peak</span><b>' + (b ? b.peakDb + ' dBFS' : '—') + '</b>' +
    '<span>After active RMS</span><b>' + (m ? m.activeRmsDb + ' dBFS' : '—') + '</b>' +
    '<span>Before active RMS</span><b>' + (b ? b.activeRmsDb + ' dBFS' : '—') + '</b>' +
    '<span>After length</span><b>' + (m ? m.ms + ' ms' : '—') + '</b>' +
    '<span>Before length</span><b>' + (b ? b.ms + ' ms' : '—') + '</b>' +
    '<span>Clipped after</span><b>' + (m ? m.clipped : '—') + '</b>' +
    '<span>Clipped before</span><b>' + (b ? b.clipped : '—') + '</b>' +
    '</div>';
}

function render() {
  const kit = currentKit();
  const pads = kit.pads.filter((p) => {
    const q = state.filter.toLowerCase();
    return !q || (p.title + ' ' + (p.category || '') + ' ' + (p.by || '')).toLowerCase().includes(q);
  });
  $('bankMeta').innerHTML = '<strong>' + kit.name + '</strong>' +
    (kit.isKit ? '<span class="badge">' + kit.grooveName + ' · ' + kit.bpm + ' BPM · swing ' + Math.round(kit.swing * 100) + '%</span>' : '<span class="badge">8-pad effects board</span>') +
    '<span>' + pads.length + ' pads · ' + (state.before ? '<b class="beforeTag">Before</b>' : 'After') + '</span>';
  const grid = $('grid');
  grid.replaceChildren();
  for (const [index, pad] of pads.entries()) {
    const card = document.createElement('div');
    card.className = 'pad';
    card.dataset.id = pad.id;
    card.tabIndex = 0;
    if (state.selected === pad.id) card.setAttribute('data-selected','');
    const override = state.overrides.get(pad.id);
    const head = document.createElement('div');
    head.className = 'top';
    head.innerHTML = '<span>' + String((kit.pads.indexOf(pad)) + 1).padStart(2,'0') + '</span><span>' + (pad.category || (pad.synth ? 'synth' : 'sample')) + (pad.choke ? ' · choke ' + pad.choke : '') + '</span>';
    const title = document.createElement('strong'); title.textContent = pad.title;
    const sub = document.createElement('small');
    sub.textContent = (override ? 'Custom: ' + override.label : (pad.by || (pad.synth ? 'Original synthesis' : ''))) + (pad.ms ? ' · ' + pad.ms + ' ms' : '');
    const play = document.createElement('button');
    play.className = 'play'; play.textContent = '▶'; play.title = 'Audition ' + pad.title;
    play.onclick = (event) => {
      event.stopPropagation();
      const url = sourceFor(pad);
      if (!url) { $('status').textContent = state.before ? 'No before recording for ' + pad.title + '.' : 'No audio file.'; return; }
      $('status').textContent = (state.before ? 'Before · ' : 'After · ') + pad.title + ' · ' + (override ? override.label : (pad.name || ''));
      playFile(url, { tag: pad.id });
    };
    card.append(head, title, sub, play);
    if (!state.before && !pad.synth && pad.voices?.length) {
      const row = document.createElement('div'); row.className = 'voices';
      for (const v of pad.voices) {
        const b = document.createElement('button');
        b.textContent = v.kind;
        b.title = v.name || v.id;
        b.onclick = (event) => {
          event.stopPropagation();
          $('status').textContent = 'After · ' + pad.title + ' · ' + v.kind + ' · ' + (v.name || '');
          playFile(afterBase + v.id + '.mp3', { tag: pad.id });
        };
        row.append(b);
      }
      card.append(row);
    }
    card.onclick = () => selectPad(pad.id);
    card.onkeydown = (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); play.click(); } };
    grid.append(card);
  }
  updateSide();
}

function selectPad(id) {
  state.selected = id;
  for (const el of document.querySelectorAll('.pad')) el.toggleAttribute('data-selected', el.dataset.id === id);
  updateSide();
}

function updateSide() {
  const kit = currentKit();
  const pad = kit.pads.find((p) => p.id === state.selected);
  const info = $('padInfo');
  if (!pad) { info.innerHTML = '<span class="note">Click a pad to select it.</span>'; }
  else {
    const override = state.overrides.get(pad.id);
    const links = [pad.by, pad.name, pad.license, pad.url].filter(Boolean);
    const creditHtml = pad.credits?.length
      ? '<span class="note">' + pad.credits.map((c) => '<a href="' + c.url + '" target="_blank" rel="noreferrer">' + c.by + ' · ' + c.name + ' ↗</a>').join('<br>') + ' · ' + pad.license + '</span>'
      : (links.length ? '<span class="note">' + links.map((x, i) => i === 3 ? '<a href="' + x + '" target="_blank" rel="noreferrer">source ↗</a>' : x).join(' · ') + '</span>' : '<span class="note">Original synthesis (no sample licence needed)</span>');
    info.innerHTML = '<strong>' + pad.title + '</strong> <code>' + pad.id + '</code><br>' +
      creditHtml +
      (pad.voices?.length ? '<br><span class="note">Voices: ' + pad.voices.map((v) => v.id).join(', ') + '</span>' : '') +
      (override ? '<br><span class="note">Custom override: ' + override.label + '</span>' : '') +
      metricRow(pad);
    $('swapSelect').value = pad.id;
  }
  const stats = kit.pads.map((p) => p.afterMetrics).filter(Boolean);
  $('kitStats').textContent = stats.length
    ? 'After peaks ' + Math.min(...stats.map((x) => x.peakDb)).toFixed(2) + ' to ' + Math.max(...stats.map((x) => x.peakDb)).toFixed(2) + ' dBFS · ' +
      stats.filter((x) => x.clipped > 0).length + ' pads with clipped samples.'
    : 'Synthesis pads are measured in tools/spin-audio/report.json.';
}

$('modeAfter').onclick = () => { state.before = false; $('modeAfter').setAttribute('aria-pressed','true'); $('modeBefore').setAttribute('aria-pressed','false'); render(); };
$('modeBefore').onclick = () => { state.before = true; $('modeBefore').setAttribute('aria-pressed','true'); $('modeAfter').setAttribute('aria-pressed','false'); render(); };
bankSelect.onchange = () => { state.bank = bankSelect.value; state.selected = null; stopAll(); render(); };
$('filter').oninput = () => { state.filter = $('filter').value; render(); };
$('stopAll').onclick = stopAll;
$('playGroove').onclick = () => {
  const kit = currentKit();
  if (!kit.isKit) { $('status').textContent = 'Effects boards use the Boom Bap groove; pick a drum kit for a groove loop.'; return; }
  if (state.beat) { stopAll(); return; }
  const prefix = state.before ? beatBefore : beatAfter;
  const url = prefix + slug(kit.name) + '.mp3';
  stopAll();
  const a = new Audio(url);
  state.beat = a;
  a.onended = () => { if (state.beat === a) { state.beat = null; $('playGroove').textContent = 'Play groove'; } };
  a.onerror = () => { $('status').textContent = 'No ' + (state.before ? 'before' : 'after') + ' groove render for ' + kit.name + '.'; state.beat = null; $('playGroove').textContent = 'Play groove'; };
  a.play().then(() => $('playGroove').textContent = 'Stop groove').catch(() => $('status').textContent = 'Tap again to allow playback.');
  $('status').textContent = (state.before ? 'Before' : 'After') + ' groove · ' + kit.name + ' · automated render.';
};
$('swapApply').onclick = () => {
  if (!state.selected) { $('status').textContent = 'Select a pad first.'; return; }
  const sound = DATA.allSounds.find((s) => s.id === $('swapSelect').value);
  if (!sound) return;
  state.overrides.set(state.selected, { label: sound.bank + ' · ' + sound.title, url: afterBase + sound.id + '.mp3' });
  $('status').textContent = 'Mapped ' + sound.title + ' onto ' + state.selected + ' for this audition.';
  render();
};
$('swapFile').onchange = (event) => {
  if (!state.selected) { $('status').textContent = 'Select a pad first.'; return; }
  const file = event.target.files?.[0]; if (!file) return;
  const url = URL.createObjectURL(file);
  state.overrides.set(state.selected, { label: file.name, url });
  $('status').textContent = 'Local file assigned to ' + state.selected + '.';
  render();
};
$('swapReset').onclick = () => { if (state.selected) { state.overrides.delete(state.selected); $('status').textContent = 'Reset ' + state.selected + '.'; render(); } };
$('exportMap').onclick = () => {
  const map = Object.fromEntries([...state.overrides.entries()].map(([id, v]) => [id, { label: v.label, url: v.url.startsWith('blob:') ? 'local-file' : v.url.split('/').pop().replace('.mp3','') }]));
  const blob = new Blob([JSON.stringify({ kit: state.bank, overrides: map }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'spin-audition-pad-map.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
render();
</script>
</body>
</html>
`;
writeFileSync('tools/spin-audition/index.html', html);
console.log('Wrote tools/spin-audition/index.html with', data.kits.length, 'banks and', data.allSounds.length, 'sounds.');

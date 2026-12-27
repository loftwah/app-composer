// MIT. Trusted static reference app renderer. Imported package markup is never executed.
import type { Adoption } from "./adoption.mjs";
import { escapeHTML, manifest, type Settings } from "./contract.mjs";
export function referenceFiles(
  settings: Settings,
  options: Adoption["fields"] & { base: string; origin: string },
) {
  const s = settings,
    base = options.base;
  if (
    !/^\/(?:[a-z0-9-]+\/)*$/.test(base) ||
    !/^https:\/\/[a-z0-9.-]+$/.test(options.origin)
  )
    throw Error("Choose a reviewed public app base and HTTPS origin.");
  const head = options.icons
    ? `<link rel="icon" type="image/png" href="${base}favicon-32.png"><link rel="apple-touch-icon" href="${base}apple-touch-icon.png"><link rel="manifest" href="${base}site.webmanifest"><meta name="theme-color" content="${s.accent}">`
    : "";
  const social = options.social
    ? `<meta property="og:image" content="${options.origin}${base}social-1200x630.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/png"><meta property="og:image:alt" content="${escapeHTML(s.alt)}"><meta name="twitter:card" content="summary_large_image">`
    : "";
  const branding = [
    options.title && "Title",
    options.subtitle && "Subtitle",
    options.icons && "App icons and web manifest",
    options.social && "Social image",
  ].filter(Boolean).join(", ");
  return {
    "index.html": `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(s.title)}</title><meta name="description" content="${escapeHTML(s.subtitle)}"><meta property="og:title" content="${escapeHTML(s.title)}"><meta property="og:description" content="${escapeHTML(s.subtitle)}"><meta property="og:type" content="website"><meta property="og:url" content="${options.origin}${base}"><link rel="canonical" href="${options.origin}${base}">${head}${social}<link rel="stylesheet" href="${base}app.css"><script type="module" src="${base}app.js"></script></head><body><header><a href="https://composer.loftwah.com/">App Composer</a></header><main>${options.icons ? `<img class="icon" src="${base}icon-192.png" width="96" height="96" alt="">` : ""}<h1>${escapeHTML(s.title)}</h1><p class="intro">${escapeHTML(s.subtitle)}</p><section aria-labelledby="session-title"><h2 id="session-title">Make room for a listening session.</h2><p>Put on something you love. Give it your attention.</p><label>Session length<select id="minutes" disabled><option value="5">5 minutes</option><option value="20" selected>20 minutes</option><option value="40">40 minutes</option><option value="custom">Custom length</option></select></label><label id="custom-length" hidden>Minutes (1–180)<input id="custom" type="number" inputmode="numeric" min="1" max="180" step="1" value="20" required aria-describedby="state"></label><p id="clock" role="timer" aria-label="Time remaining">20:00</p><progress id="progress" max="1200000" value="0" aria-label="Session progress"></progress><div class="actions"><button id="start" disabled>Start session</button><button id="reset" disabled class="secondary">Reset</button></div><p id="state" role="status" aria-live="polite">Loading timer…</p><noscript>Turn on JavaScript to use the timer.</noscript></section><p class="note">This timer runs on your device. No audio, listening activity or personal data is collected.</p><details><summary>How this app was made</summary><p>Local artwork → Launch Kit package → deliberate Composer adoption → static app.</p><dl><dt>Launch Kit fields</dt><dd>${branding || "None"}</dd></dl><a href="https://composer.loftwah.com/init/launch-kit">Prepare your own app</a> · <a href="https://share.loftwah.com/">Inspect the served page</a></details></main></body></html>`,
    "app.css": `*{box-sizing:border-box}body{margin:0;background:${s.background};color:${s.ink};font:16px/1.6 system-ui,sans-serif}header,main{max-width:900px;margin:auto;padding:24px}header{display:flex;justify-content:space-between;gap:20px;border-bottom:1px solid currentColor;font-size:13px}a{color:inherit;text-decoration:none;font-weight:600}main{padding-top:48px}h1{font-size:clamp(38px,8vw,70px);letter-spacing:-.035em;line-height:1.08;margin:20px 0;overflow-wrap:anywhere}.intro{font-size:21px;max-width:50ch}section{margin-top:40px;padding-top:24px;border-top:1px solid currentColor}h2{font-size:22px}label{display:flex;gap:16px;align-items:center;flex-wrap:wrap}[hidden]{display:none}#custom-length{margin-top:12px}progress{display:block;width:100%;margin:0 0 24px;accent-color:currentColor}select,input,button{font:inherit;min-height:44px;border-radius:6px;padding:10px 16px;border:1px solid currentColor}button{background:${s.ink};color:${s.background};cursor:pointer}select,input{height:3em;padding-block:0}button:disabled{cursor:default}.secondary,select,input{background:${s.background};color:${s.ink}}.actions{display:flex;gap:12px;flex-wrap:wrap}#clock{font-size:clamp(60px,14vw,112px);font-variant-numeric:tabular-nums;line-height:1;margin:32px 0}.note,details{font-size:13px;margin-top:36px;max-width:70ch}summary{cursor:pointer;min-height:44px}:focus-visible{outline:3px solid currentColor;outline-offset:4px}.icon{object-fit:contain}@media(max-width:480px){header,main{padding-inline:20px}header span{max-width:16ch;text-align:right}}
@media screen and (forced-colors:none) and (prefers-contrast:no-preference){
body{--glass:color-mix(in srgb,${s.background} 78%,transparent);min-height:100svh;background-image:radial-gradient(ellipse at 100% 0,#7a38ff67,transparent 60%),radial-gradient(ellipse at 0 15%,#ff0e724a,transparent 44%)}
header{border:0}
section{padding:clamp(16px,4vw,36px);border:0;border-radius:26px;background:${s.background};box-shadow:inset 0 3px #fb4683,inset 0 -2px #26d6ff,inset 0 0 0 1px #6482b32b,0 16px 38px -18px #101d393d}
h2{margin-top:0}
button,select,input{border-radius:14px;box-shadow:inset 0 1px #fff6,0 5px 14px -6px #18254440;max-width:100%}
#clock{font-size:clamp(48px,13vw,98px)}
@media(prefers-reduced-transparency:no-preference){section{background:var(--glass);backdrop-filter:saturate(145%) blur(24px)}}
}`,
    "app.js": `const $ = id => document.getElementById(id);
const title = document.title;
const minutes = $('minutes');
const custom = $('custom');
const start = $('start');
const progress = $('progress');
let remaining = 0;
let deadline = 0;
let interval;

function stop() {
  clearInterval(interval);
  deadline = 0;
  minutes.disabled = custom.disabled = false;
}

function show() {
  const seconds = Math.ceil(remaining / 1000);
  const time = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  $('clock').textContent = start.disabled ? '–:––' : time;
  progress.value = start.disabled ? 0 : progress.max - remaining;
  document.title = deadline ? time + ' · ' + title : title;
}

function tick() {
  if (!deadline) return;
  remaining = Math.max(0, deadline - Date.now());
  if (!remaining) {
    stop();
    start.textContent = 'Start again';
    $('state').textContent = 'Session complete. Take a breath.';
  }
  show();
}

function reset() {
  stop();
  const manual = minutes.value === 'custom';
  $('custom-length').hidden = !manual;
  start.disabled = manual && !custom.validity.valid;
  remaining = start.disabled ? 0 : Number(manual ? custom.value : minutes.value) * 60000;
  progress.max = remaining || 1;
  start.textContent = 'Start session';
  $('state').textContent = start.disabled ? 'Enter a whole number from 1 to 180.' : 'Ready when you are.';
  show();
}

start.onclick = () => {
  if (deadline) {
    tick();
    if (!remaining) return;
    stop();
    start.textContent = 'Resume session';
    $('state').textContent = 'Paused.';
  } else {
    if (!remaining) remaining = progress.max;
    deadline = Date.now() + remaining;
    minutes.disabled = custom.disabled = true;
    start.textContent = 'Pause session';
    $('state').textContent = 'Session in progress.';
    interval = setInterval(tick, 250);
  }
  show();
};
minutes.onchange = custom.oninput = $('reset').onclick = reset;
document.addEventListener('visibilitychange', tick);
$('reset').disabled = false;
reset();`,
    "site.webmanifest":
      JSON.stringify(
        { ...manifest(s), id: base, start_url: base, scope: base },
        null,
        2,
      ) + "\n",
  };
}

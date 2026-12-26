// The form validates the programme. Only these visitor fields belong in the file.
function escapeText(value: unknown): string {
  return typeof value === 'string' ? value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;') : '';
}

function ticketLink(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return escapeText(url.href);
  } catch {
    // A malformed link must never become a relative URL in the downloaded file.
  }
  return '';
}

const grooves = Array.from({ length: 14 }, (_, i) =>
  `<circle cx="240" cy="190" r="${94 + i * 9}"/>`).join('');
const reflections = Array.from({ length: 8 }, (_, i) =>
  `<rect x="${145 + i * 10 + (i % 2) * 12}" y="${201 + i * 13}" width="${190 - i * 22}" height="${10 - i}"/>`).join('');

const artwork = `<svg viewBox="0 0 480 320" aria-hidden="true" focusable="false">
  <rect width="480" height="320" fill="#101434"/>
  <clipPath id="sky"><rect width="480" height="190"/></clipPath>
  <g clip-path="url(#sky)" fill="none" stroke="#99adff" stroke-width="3">${grooves}</g>
  <g fill="#ff557c"><path d="M146 190a94 94 0 0 1 188 0Z"/>${reflections}</g>
  <path fill="#edf3ff" d="M79 78Q79 118 119 118Q79 118 79 158Q79 118 39 118Q79 118 79 78
    M374 29Q374 53 398 53Q374 53 374 77Q374 53 350 53Q374 53 374 29
    M393 225Q393 256 424 256Q393 256 393 287Q393 256 362 256Q393 256 393 225"/>
</svg>`;

const styles = `
*{box-sizing:border-box}
body{margin:0;background:#edf3ff;color:#101434;font:1.1rem/1.35 "Helvetica Neue",Arial,sans-serif;overflow-wrap:anywhere}
main{width:min(92%,72rem);margin:auto;padding:clamp(1rem,4vw,3rem) 0}
header,footer,.bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.6rem 1rem}
header,.bar{border-bottom:3px solid;padding-bottom:.65rem}
header,.bar,h2,.number,.access{font:bold .92rem/1.35 "Courier New",monospace;text-transform:uppercase;letter-spacing:.055em}
header time{font:bold clamp(1rem,2vw,1.4rem)/1.2 Arial,sans-serif;letter-spacing:-.02em}
.hero{display:grid;grid-template-columns:1.3fr 1fr;align-items:center;gap:4%;margin:2rem 0}
svg{display:block;width:100%}
h1,h2,p,ol{margin:0}
h1{font-size:clamp(3.2rem,7vw,6.3rem);line-height:.93;letter-spacing:-.048em;text-wrap:balance;padding-right:.07em}
.venue{font-size:clamp(1.4rem,3vw,2.3rem);letter-spacing:-.04em;margin-top:1rem}
ol{padding:0;list-style:none}
li{display:grid;grid-template-columns:5% 20% 1fr;align-items:baseline;column-gap:2%;padding:1rem 0;border-bottom:1px solid}
.act{font-size:clamp(1.75rem,3.6vw,3rem);letter-spacing:-.035em;line-height:1.1}
.start{font-size:clamp(1.25rem,2.4vw,2rem);font-variant-numeric:tabular-nums;letter-spacing:-.035em}
.stage{display:block;margin-top:.3rem}
footer{margin-top:1.5rem}
footer p{flex:1 1 16rem}
.access{display:block;margin-bottom:.2rem}
a{background:#ff557c;color:#101434;text-underline-offset:.18em;padding:.8rem 1.3rem;font-weight:bold}
a:focus-visible{outline:4px solid #101434;outline-offset:4px}
@media screen and (max-width:43rem){
  main{width:89%}
  header,.bar,h2,.access{font-size:.8rem}
  .hero{display:flex;flex-direction:column;align-items:stretch;gap:1rem;margin:1.3rem 0}
  h1{font-size:clamp(2.6rem,12vw,4.6rem)}
  .venue{margin-top:.5rem}
  svg{max-height:14rem;background:#101434}
  .number{display:none}
  li{grid-template-columns:31% 1fr;gap:4%}
  .act{font-size:1.5rem}
  .start{font-size:1.15rem}
  footer{gap:1.2rem}
}
@page{margin:14mm}
@media print{
  body{color:black;background:white;font-size:11pt}
  main{width:100%;padding:0}
  h1{font-size:38pt}
  .hero{margin:1rem 0}
  .bar{break-after:avoid}
  main:has(li:last-child:nth-child(-n+3)) .hero{grid-template-columns:1fr;margin:1.3rem 0;gap:1rem}
  main:has(li:last-child:nth-child(-n+3)) svg{height:80mm;background:#101434;print-color-adjust:exact}
  main:has(li:last-child:nth-child(-n+3)) li{padding:1rem 0}
  li,footer{break-inside:avoid}
  li{padding:.45rem 0}
  .start,.venue{font-size:15pt}
  .act{font-size:19pt}
  a{background:none;color:black;padding:0}
  a::after{content:" " attr(href);font-weight:normal}
}`;

export function programmePage(values: Record<string, unknown>): string {
  const title = escapeText(values.title);
  const date = escapeText(values.gig_date);
  const day = new Intl.DateTimeFormat('en-AU', {dateStyle:'full', timeZone:'UTC'})
    .format(new Date(date + 'T00:00:00Z'));
  const access = escapeText(values.access_notes);
  const tickets = values.ticketed === true ? ticketLink(values.tickets) : '';
  const sets = Array.isArray(values.sets) ? values.sets : [];
  const items = sets.map((row, index) => {
    const stage = escapeText(row.stage);
    return `<li><span class="number" aria-hidden="true">${String(index+1).padStart(2,'0')}</span>
      <strong class="start">${escapeText(row.starts)}</strong>
      <div><strong class="act">${escapeText(row.act)}</strong>${stage ? `<span class="stage">${stage}</span>` : ''}</div></li>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${title} · ${day}</title>
<style>${styles}</style>
</head>
<body>
<main>
<header><span>Programme</span><time datetime="${date}">${day}</time></header>
<div class="hero"><div><h1>${title}</h1><p class="venue">${escapeText(values.venue)}</p></div>${artwork}</div>
<div class="bar"><h2>Running order</h2><span>Local times</span></div>
<ol role="list">${items}</ol>
<footer>
${access ? `<p><strong class="access">Access</strong>${access}</p>` : ''}
${tickets ? `<a href="${tickets}" rel="noreferrer">Tickets <span aria-hidden="true">↗</span></a>` : values.ticketed === true ? '<strong>Ticketed show</strong>' : ''}
</footer>
</main>
</body>
</html>`;
}

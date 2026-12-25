// Deliberately accepts only visitor-facing fields. Never serialise a project spec here.
type Card = {title:string, url:string};
type Page = {title:string, intro:string, theme:string} | Record<string,string>;
const escape = (text:string) => text.replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');

export function pocketPage({title,intro,theme}:Page, cards:Card[], picture?: {png:string,alt:string}, trail = "") {
  if (picture && (!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(picture.png) ||
      picture.png.length > 4800000 || picture.alt.length > 180)) throw Error('Check the image and its description.');
  const stops = trail.trim() ? trail.trim().split(/\r?\n/) : [];
  if (stops.length > 12) throw Error('Use up to 12 clues.');
  const clues = stops.map((line,i) => {
    const split = line.indexOf('|');
    const question = line.slice(0,split).trim(), answer = line.slice(split+1).trim();
    if (split<1 || !question || !answer || line.length>400)
      throw Error(`Clue ${i+1} needs a question, | and an answer on one line (up to 400 characters).`);
    return `<details><summary>${escape(question)}</summary><div>${escape(answer)}</div></details>`;
  }).join('');
  const links = cards.map(card => {
    const url = new URL(card.url);
    if (url.protocol !== 'https:' || url.username || url.password)
      throw Error('Use HTTPS links without account details.');
    return `<a rel="noopener noreferrer" href="${escape(url.href)}">${escape(card.title)}<small>${escape(url.host)} ↗</small></a>`;
  });
  return `<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';${picture ? ' img-src data:;' : ''} style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${escape(title)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;display:grid;place-items:center;min-height:100svh;padding:5vw;font:110%/1.55 system-ui;overflow-wrap:anywhere;
${theme==='midnight'?'background:#0c1020;color:#fafaff;--paper:#191f38;--ink:#9afbd8':'background:#e6efff;color:#101834;--paper:white;--ink:#2843cb'}}
main{background:var(--paper);width:min(100%,38rem);padding:clamp(1.4rem,6vw,4rem);border-radius:1rem;box-shadow:0 2rem 5rem #0c17351c}
header{height:4rem;background:repeating-radial-gradient(circle at 50% 100%,var(--ink) 0 3px,transparent 4px 10px);mask:linear-gradient(110deg,black 40%,transparent)}
h1{font:600 clamp(2rem,8vw,4rem)/1.02 system-ui;letter-spacing:-.05em;text-wrap:balance;margin:.65em 0 .45em}
p{white-space:pre-wrap;margin:0}
nav{margin-top:2rem}
a{display:block;padding:.85em 0;color:inherit;border-top:1px solid;text-decoration:none;font-weight:600}
small{display:block;color:var(--ink);font-weight:500}
a:hover,a:focus-visible{text-decoration:underline}
@media print{body,main{background:white;color:black;box-shadow:none;padding:0}header{display:none}small{color:black}a{break-inside:avoid}}
${clues ? `section{counter-reset:clue;margin-top:2rem}
details{counter-increment:clue;border-top:2px dotted var(--ink)}
summary{display:flex;gap:.8rem;align-items:center;cursor:pointer;padding:1em .2em;font-weight:700;line-height:1.3}
summary::-webkit-details-marker{display:none}
summary:before{flex:none;content:counter(clue,decimal-leading-zero);font:700 1rem monospace;color:var(--ink)}
summary:after{content:'+';font-size:1.4rem;margin-left:auto}
details[open] summary:after{content:'−'}
details div{background:var(--ink);color:var(--paper);padding:1rem;border-radius:.6rem;margin-bottom:1rem}
section footer{font-weight:bold;text-align:center;padding:1rem;color:var(--ink)}
section footer{display:none}section:not(:has(details:not([open]))) footer{display:block}
@media print{details{break-inside:avoid}summary:after,section footer{display:none}details div{color:black}}`+'\n' : ''}</style>
<main>${picture ? `<img style="display:block;width:100%;border-radius:.5rem" src="${picture.png}" alt="${escape(picture.alt)}">` : '<header aria-hidden="true"></header>'}<h1>${escape(title)}</h1><p>${escape(intro)}</p>${clues ? '<section aria-label="Clues"><small>Open each clue to reveal the answer.</small>'+clues+'<footer>★ All clues open ★</footer></section>' : ''}${links.length ? '<nav>'+links.join('')+'</nav>' : ''}</main></html>`;
}

// Treat the upload as plain text. Never create a document from a visitor's file.
// Require the exact original template, including every displayed destination.
export function recoverPocketPage(text:string) {
  const decode = (s:string) => s.replaceAll('&lt;','<').replaceAll('&gt;','>')
    .replaceAll('&quot;','"').replaceAll('&amp;','&');
  const heading = /<h1>([^<]*)<\/h1><p>([^<]*)<\/p>/.exec(text);
  const invalid = 'Choose an unchanged HTML page downloaded from Init, or import its saved spec.';
  if (!heading || text.length > 4900000) throw Error(invalid);
  const image = /<img [^<>]*?src="([^"]*)" alt="([^"]*)">/.exec(text);
  if (text.length - (image?.[1].length ?? 0) > 65536) throw Error(invalid);
  const picture = image ? {png:image[1],alt:decode(image[2])} : undefined;
  const cards = Array.from(text.matchAll(/<a rel="noopener noreferrer" href="([^"]*)">([^<]*)<small>/g),
    m => ({title:decode(m[2]),url:decode(m[1])}));
  const trail = Array.from(text.matchAll(/<details><summary>([^<]*)<\/summary><div>([^<]*)<\/div><\/details>/g),
    m => decode(m[1])+'|'+decode(m[2])).join('\n');
  for (const theme of ['midnight','daylight']) {
    const config = {title:decode(heading[1]),intro:decode(heading[2]),theme};
    if (pocketPage(config,cards,picture,trail) === text) return {config,cards,...(picture && {picture}),...(trail && {trail})};
  }
  throw Error(invalid);
}

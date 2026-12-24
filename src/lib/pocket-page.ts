// Deliberately accepts only visitor-facing fields. Never serialise a project spec here.
type Card = {title:string, url:string};
type Page = {title:string, intro:string, theme:string} | Record<string,string>;
const escape = (text:string) => text.replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');

export function pocketPage({title,intro,theme}:Page, cards:Card[], picture?: {png:string,alt:string}) {
  if (picture && (!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(picture.png) ||
      picture.png.length > 4800000 || picture.alt.length > 180)) throw Error('Check the image and its description.');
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
</style>
<main>${picture ? `<img style="display:block;width:100%;border-radius:.5rem" src="${picture.png}" alt="${escape(picture.alt)}">` : '<header aria-hidden="true"></header>'}<h1>${escape(title)}</h1><p>${escape(intro)}</p>${links.length ? '<nav>'+links.join('')+'</nav>' : ''}</main></html>`;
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
  for (const theme of ['midnight','daylight']) {
    const config = {title:decode(heading[1]),intro:decode(heading[2]),theme};
    if (pocketPage(config,cards,picture) === text) return picture ? {config,cards,picture} : {config,cards};
  }
  throw Error(invalid);
}

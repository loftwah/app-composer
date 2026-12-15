import { adoptedSettings, type Adoption } from "../../lib/launch-kit/adoption.mjs";
import { zip } from "../../lib/launch-kit/archive.mjs";
import type { Kit } from "../../lib/launch-kit/package.mjs";
import { referenceFiles } from "../../lib/launch-kit/reference.mjs";

export function siteLocation(input:string) {
  // Keep the exact deployment path. Do not normalise dot segments or discard
  // credentials, search parameters or fragments on behalf of the user.
  if(!/^https:\/\/[a-z0-9.-]+(?:\/[a-z0-9-]+)*\/?$/.test(input))
    throw Error("Use an HTTPS address with lowercase letters, numbers and hyphens. Leave out extra parameters.");
  const location=new URL(input);
  if(!location.hostname.includes(".") || location.hostname.split(".").some(part=>!part||part.startsWith("-")||part.endsWith("-")||part.length>63) ||
    location.href!==input && location.href!==input+"/")throw Error("Check the full site address and folder.");
  return {origin:location.origin,base:location.pathname.replace(/\/?$/,"/")};
}

function render(kit:Kit,selection:Adoption,location:{origin:string;base:string}){
  if(kit.digest!==selection.packageSha256)throw Error("Choose the matching Launch Kit package.");
  return referenceFiles(adoptedSettings(kit.settings,selection),{...selection.fields,...location});
}

export function siteArchive(kit:Kit,selection:Adoption,url:string){
  const location=siteLocation(url);
  const files=new Map<string,Uint8Array>();
  for(const [name,text] of Object.entries(render(kit,selection,location))){
    if(name!=="site.webmanifest"||selection.fields.icons)files.set(name,new TextEncoder().encode(text));
  }
  for(const [name,bytes] of kit.files){
    if(name.endsWith(".png") && (name.startsWith("social-")?selection.fields.social:selection.fields.icons))
      files.set(name,bytes);
  }
  return {bytes:zip(files),address:location.origin+location.base};
}

// Stable bytes let the route authorise only this renderer in its CSP.
// Keep user-selected colours in validated data attributes.
import { DEFAULTS } from "../../lib/launch-kit/contract.mjs";
const template=referenceFiles(DEFAULTS,{
  base:"/",origin:"https://example.invalid",icons:false,social:false,title:false,subtitle:false
});
export const previewStyle=template["app.css"].replaceAll(DEFAULTS.background,"var(--paper)").replaceAll(DEFAULTS.ink,"var(--ink)");
export const previewScript=`const root=document.documentElement;
root.style.setProperty('--paper',root.dataset.paper);
root.style.setProperty('--ink',root.dataset.ink);
`+template["app.js"];

// Use the same trusted renderer as the static export. Never mount imported
// HTML, scripts, manifests or styles. No network access in the sandbox.
export function timerPreview(kit:Kit,selection:Adoption){
  const files=render(kit,selection,{base:"/",origin:"https://example.invalid"});
  const {background,ink}=adoptedSettings(kit.settings,selection);
  let html=files["index.html"]
    .replace("<html ",()=>`<html data-paper="${background}" data-ink="${ink}" `)
    .replace(/<link [^>]+>/g,"")
    .replace(/<script type="module"[^>]*><\/script>/,"")
    .replace(/<a [^>]*>([^<]*)<\/a>/g,"$1")
    .replace("<head>",()=>`<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'"><style>${previewStyle}</style>`)
    .replace("</body>",()=>`<script type="module">${previewScript}</script></body>`);
  if(selection.fields.icons){
    let binary="";
    for(const byte of kit.files.get("icon-192.png")!)binary+=String.fromCharCode(byte);
    html=html.replace('src="/icon-192.png"',()=>`src="data:image/png;base64,${btoa(binary)}"`);
  }
  return html;
}

import { MAX_PACKAGE, unzip } from '../../lib/launch-kit/archive.mjs';

// Studio sets the ZIP UTF-8 flag. Its four permitted filenames are ASCII.
// Adapt only that flag in a private copy before the shared STORE reader
// checks directory order, lengths, paths, matching headers and CRCs.
function studioFiles(input: Uint8Array) {
  if (input.length < 22 || input.length > MAX_PACKAGE) throw Error();
  const bytes = new Uint8Array(input);
  const view = new DataView(bytes.buffer);
  const end = bytes.length - 22;
  let pos = view.getUint32(end + 16, true);
  const count = view.getUint16(end + 10, true);
  if (count !== 3 && count !== 4) throw Error();
  for (let i = 0; i < count; i++) {
    const local = view.getUint32(pos + 42, true);
    if (view.getUint32(pos,true) !== 0x02014b50 ||
        view.getUint32(local,true) !== 0x04034b50 ||
        view.getUint16(pos+8,true) !== 2048 || view.getUint16(local+6,true) !== 2048) throw Error();
    view.setUint16(pos+8,0,true);
    view.setUint16(local+6,0,true);
    pos += 46 + view.getUint16(pos+28,true);
  }
  return unzip(bytes);
}

export async function readStudioPackage(input: Uint8Array) {
  const files = studioFiles(input);
  const text = (name: string) => {
    const bytes = files.get(name);
    if (!bytes || bytes.length > 16384) throw Error();
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  };
  const manifest = JSON.parse(text('handoff.json'));
  const { format, cutSha256, sourceImageSha256, title, alt, revision, preferredPair, thumbnail } = manifest;
  const png = files.get('thumbnail.png');
  const hash = (s: unknown) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
  if (format !== 'media-studio-thumbnail-handoff/v1' || !hash(cutSha256) || !hash(sourceImageSha256) ||
      !Number.isSafeInteger(revision) || revision < 1 || !['a','b','c'].includes(preferredPair) ||
      typeof title !== 'string' || !title.trim() || title !== text('title.txt') ||
      typeof alt !== 'string' || (alt && alt !== text('alt.txt')) || files.size !== (alt ? 4 : 3) ||
      !png || thumbnail.file !== 'thumbnail.png' || thumbnail.bytes !== png.length ||
      thumbnail.width !== 1280 || thumbnail.height !== 720) throw Error();
  const header = new DataView(png.buffer,png.byteOffset,png.length);
  if (header.getUint32(0)!==0x89504e47 || header.getUint32(4)!==0x0d0a1a0a ||
      header.getUint32(12)!==0x49484452 || header.getUint32(16)!==1280 || header.getUint32(20)!==720) throw Error();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(png)));
  if (Array.from(digest, b=>b.toString(16).padStart(2,'0')).join('') !== thumbnail.sha256) throw Error();
  return {title,alt,revision,preferredPair,cutSha256,png:new Blob([new Uint8Array(png)],{type:'image/png'})};
}

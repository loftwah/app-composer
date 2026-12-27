// Private project-brand experiment for #602. No persistence, session or publication authority.
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const requireMatch = condition => {
  if (!condition) throw new Error('Project mark does not match the selected Studio version.');
};

// Accept only the bounded, path-only master used in this pilot. No generic SVG loader.
export function checkedMaster(text) {
  requireMatch(typeof text === 'string' && text.length <= 1024);
  const shell = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 128 128" width="1024" height="1024">\s*((?:<path fill="#[\da-fA-F]{6}"(?: fill-rule="evenodd")? d="M[MLHVQCZA0-9 ]+"\/>\s*){1,2})<\/svg>\s*$/;
  requireMatch(shell.test(text));
  return sha(text);
}

// The caller has already obtained the subject through a project-scoped read.
// The pin is an independently selected local reference, never read from the imported kit.
export function projectMark(pin, subject, master, png) {
  requireMatch(typeof pin.projectId === 'string' && /^prj_[a-z0-9_]{1,76}$/.test(pin.projectId) && subject.projectId === pin.projectId);
  requireMatch(typeof pin.subjectId === 'string' && /^sub_[a-z0-9_]{1,76}$/.test(pin.subjectId) && subject.id === pin.subjectId);
  requireMatch(Number.isSafeInteger(pin.revision) && pin.revision > 0 && subject.revision === pin.revision);
  requireMatch(subject.type === 'product' && subject.referenceRole === 'style' &&
    subject.referenceAvailable === true && subject.rightsConfirmed === true);
  requireMatch(typeof subject.name === 'string' && subject.name.trim() &&
    subject.name.length <= 80 && !/[<>\x00-\x1f]/.test(subject.name));
  const masterSha256 = checkedMaster(master);
  requireMatch(pin.masterSha256 === masterSha256);
  // Signature and digest bind the source. Launch Kit performs the actual image decode.
  requireMatch(Buffer.isBuffer(png) && png.length >= 33 && png.length <= 4 * 1024 ** 2 &&
    png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a');
  const sha256 = sha(png);
  requireMatch(subject.referenceSha256 === sha256 && pin.pngSha256 === sha256);
  return {
    format: 'identity-kit/v1', type: 'project', visibility: 'private',
    projectId: pin.projectId, title: subject.name,
    mark: { subjectId: subject.id, revision: subject.revision, masterSha256, sha256, mime: 'image/png' },
  };
}

export function forLaunchKit(kit, pin, subject, master, png) {
  const expected = projectMark(pin, subject, master, png);
  requireMatch(isDeepStrictEqual(kit, expected));
  return { name: 'project-mark.png', mimeType: expected.mark.mime, buffer: Buffer.from(png) };
}

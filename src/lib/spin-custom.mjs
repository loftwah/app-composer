export const CUSTOM_KIT_FORMAT = 'spin-kit';
export const CUSTOM_KIT_VERSION = 1;
export const MAX_CUSTOM_KITS = 20;
export const MAX_SAMPLE_BYTES = 16 * 1024 * 1024;
export const MAX_KIT_BYTES = 48 * 1024 * 1024;
export const MAX_SAMPLE_MS = 30000;
export const MAX_KIT_PADS = 16;

export const CUSTOM_CATEGORIES = [
  'kick', 'snare', 'clap', 'hat', 'open-hat', 'perc', 'rim', 'shaker',
  'clave', 'tom', 'bass', 'crash', 'ride', 'bell', 'fx', 'texture',
];

export const PAD_ROLES = [
  { index: 0, title: 'Kick', category: 'kick', match: /kick|\bbd\d*\b|bass ?drum/i },
  { index: 1, title: 'Snare', category: 'snare', match: /snare|\bsd\d*\b/i },
  { index: 3, title: 'Open hat', category: 'open-hat', choke: 'hat', match: /open[^a-z0-9]*hat|\boh\b|o\.?h\.?|open/i },
  { index: 2, title: 'Hi-hat', category: 'hat', choke: 'hat', match: /hi[^a-z0-9]*hat|\bhat\b|\bchh\b|closed/i },
  { index: 4, title: 'Clap', category: 'clap', match: /clap|\bclp\b|snap|finger/i },
  { index: 5, title: 'Rim', category: 'rim', match: /rim|stick|crossstick|sidestick|wood/i },
  { index: 6, title: 'Sub', category: 'bass', match: /sub|808|\bbass\b|bassline/i },
  { index: 7, title: 'Crash', category: 'crash', match: /crash|china|swell/i },
  { index: 10, title: 'Floor tom', category: 'tom', match: /floor|low[^a-z0-9]*tom|\bltom\b|\btom[^a-z0-9]*3\b/i },
  { index: 8, title: 'High tom', category: 'tom', match: /high[^a-z0-9]*tom|hi[^a-z0-9]*tom|\bhtom\b|rack/i },
  { index: 9, title: 'Mid tom', category: 'tom', match: /mid[^a-z0-9]*tom|\btom[^a-z0-9]*2\b|\btom\b/i },
  { index: 11, title: 'Shaker', category: 'shaker', match: /shaker|tamb|tambourine|maraca|cabasa/i },
  { index: 12, title: 'Clave', category: 'clave', match: /clave|block|cowbell/i },
  { index: 13, title: 'Bell', category: 'bell', match: /bell|agogo|triangle|chime/i },
  { index: 14, title: 'Ride', category: 'ride', match: /ride/i },
  { index: 15, title: 'Zap', category: 'fx', match: /zap|sfx|\bfx\b|laser|impact|drop|noise|vinyl|scratch|riser|sweep/i },
];

export const roleForPad = (index) =>
  PAD_ROLES.find((role) => role.index === index) ?? PAD_ROLES[PAD_ROLES.length - 1];

export const AUDIO_EXTENSION = /\.(wav|wave|mp3|flac|ogg|oga|opus|m4a|aac|aiff?|caf|webm)$/i;

export function isAudioFile(file) {
  const name = String(file?.name ?? '');
  if (!name || name.startsWith('.') || /(^|\/)\._/.test(String(file?.webkitRelativePath ?? '') + '/' + name)) return false;
  return /^audio\//i.test(String(file?.type ?? '')) || AUDIO_EXTENSION.test(name);
}

export function titleFromFilename(name) {
  const base = String(name ?? '').replace(/\.[^.]+$/, '').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base) return 'Sound';
  return base.replace(/\b[a-z]/g, (c) => c.toUpperCase()).slice(0, 22);
}

export function pickImportFiles(files) {
  const source = Array.from(files ?? []).filter(isAudioFile);
  if (!source.length) throw Error('Choose WAV, MP3, FLAC, OGG, M4A or AIFF audio files.');
  const sorted = [...source].sort((a, b) =>
    String(a.webkitRelativePath || a.name).localeCompare(String(b.webkitRelativePath || b.name)),
  );
  if (sorted.length <= MAX_KIT_PADS) return { files: sorted, total: sorted.length };
  const chosen = [];
  const used = new Set();
  for (const role of PAD_ROLES) {
    if (chosen.length >= MAX_KIT_PADS) break;
    const hit = sorted.find((file) => !used.has(file) && role.match.test(file.name));
    if (hit) {
      used.add(hit);
      chosen.push(hit);
    }
  }
  for (const file of sorted) {
    if (chosen.length >= MAX_KIT_PADS) break;
    if (!used.has(file)) {
      used.add(file);
      chosen.push(file);
    }
  }
  return { files: chosen, total: sorted.length };
}

export function cleanKitName(value) {
  const name = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28);
  if (!name) throw Error('Give the kit a name.');
  return name;
}

export function cleanFilename(value) {
  return String(value ?? 'Local sample').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 64) || 'Local sample';
}

export function uniqueKitName(base, existingNames = []) {
  const used = new Set([...existingNames].map((name) => String(name).toLowerCase()));
  const raw = (String(base ?? 'My kit').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() || 'My kit').slice(0, 28);
  if (!used.has(raw.toLowerCase())) return raw;
  const numbered = /^(.*) (\d+)$/.exec(raw);
  const root = numbered ? numbered[1] : raw;
  const start = numbered ? Number(numbered[2]) + 1 : 2;
  for (let n = start; n < start + 1000; n++) {
    const suffix = ' ' + n;
    const candidate = root.slice(0, 28 - suffix.length) + suffix;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  throw Error('Choose a different kit name.');
}

export function assignCustomFiles(fileNames) {
  const names = Array.from(fileNames, (name) => String(name ?? ''));
  if (!names.length) throw Error('Choose audio files.');
  if (names.length > MAX_KIT_PADS) throw Error('Choose up to 16 sounds at a time.');
  const used = new Set();
  const assigned = [];
  const pending = [];
  names.forEach((name, fileIndex) => {
    const role = PAD_ROLES.find((entry) => entry.match.test(name));
    if (role && !used.has(role.index)) {
      used.add(role.index);
      assigned.push([fileIndex, role.index]);
    } else pending.push(fileIndex);
  });
  for (const fileIndex of pending) {
    const slot = Array.from({ length: MAX_KIT_PADS }, (_, i) => i).find((i) => !used.has(i));
    if (slot === undefined) throw Error('Choose up to 16 sounds at a time.');
    used.add(slot);
    assigned.push([fileIndex, slot]);
  }
  return assigned.sort((a, b) => a[0] - b[0]);
}

export function peaksHex(samples) {
  if (!samples?.length) return '0'.repeat(24);
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  if (!(peak > 1e-12)) return '0'.repeat(24);
  let out = '';
  for (let b = 0; b < 24; b++) {
    const lo = Math.round((b * samples.length) / 24);
    const hi = Math.max(lo + 1, Math.round(((b + 1) * samples.length) / 24));
    let m = 0;
    for (let i = lo; i < Math.min(hi, samples.length); i++) m = Math.max(m, Math.abs(samples[i]));
    out += Math.min(15, Math.max(0, Math.round((m / peak) * 15))).toString(16);
  }
  return out;
}

export function toBase64(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) {
    binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function localPadEntry(pad) {
  return {
    local: true,
    id: pad.id,
    title: String(pad.title ?? 'Pad').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 40) || 'Pad',
    category: CUSTOM_CATEGORIES.includes(pad.category) ? pad.category : 'perc',
    ...(pad.choke && /^[a-z0-9-]{1,16}$/.test(String(pad.choke)) ? { choke: String(pad.choke) } : {}),
    name: cleanFilename(pad.name || pad.title),
    mime: typeof pad.mime === 'string' ? pad.mime.slice(0, 80) : 'audio/wav',
    ms: Number.isFinite(Number(pad.ms)) ? Math.max(0, Math.round(Number(pad.ms))) : 0,
    peaks: typeof pad.peaks === 'string' && /^[0-9a-f]{24}$/.test(pad.peaks) ? pad.peaks : '0'.repeat(24),
  };
}

export function serialiseKitFile({ name, pattern = 'Boom Bap', pads, samples = new Map() }) {
  const kitName = cleanKitName(name);
  if (!Array.isArray(pads) || pads.length !== MAX_KIT_PADS) throw Error('A kit needs 16 pads.');
  const outPads = [];
  let total = 0;
  for (const pad of pads) {
    if (!pad?.id) throw Error('A pad is missing.');
    if (pad.local || String(pad.id).startsWith('user-')) {
      const raw = samples instanceof Map ? samples.get(pad.id) : samples[pad.id];
      if (!raw) throw Error('Local sample missing for ' + (pad.title || pad.id) + '. Re-import it first.');
      const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
      if (!bytes.length || bytes.length > MAX_SAMPLE_BYTES) throw Error('A local sample is too large.');
      total += bytes.length;
      if (total > MAX_KIT_BYTES) throw Error('The kit is over 48 MB. Export fewer local sounds.');
      outPads.push({
        type: 'local',
        id: pad.id,
        title: String(pad.title ?? 'Pad').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 40) || 'Pad',
        category: CUSTOM_CATEGORIES.includes(pad.category) ? pad.category : 'perc',
        ...(pad.choke ? { choke: String(pad.choke).slice(0, 16) } : {}),
        name: cleanFilename(pad.name || pad.title),
        mime: typeof pad.mime === 'string' ? pad.mime.slice(0, 80) : 'audio/wav',
        ...(Number.isFinite(Number(pad.ms)) ? { ms: Math.round(Number(pad.ms)) } : {}),
        ...(typeof pad.peaks === 'string' && /^[0-9a-f]{24}$/.test(pad.peaks) ? { peaks: pad.peaks } : {}),
        audio: toBase64(bytes),
      });
    } else {
      outPads.push({ type: 'factory', id: String(pad.id) });
    }
  }
  return {
    format: CUSTOM_KIT_FORMAT,
    version: CUSTOM_KIT_VERSION,
    name: kitName,
    pattern: String(pattern || 'Boom Bap').slice(0, 40),
    exportedAt: new Date().toISOString(),
    pads: outPads,
  };
}

export function parseKitFile(text) {
  if (typeof text !== 'string' || !text.trim()) throw Error('Choose a Spin kit file.');
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error('That kit file is not valid JSON.');
  }
  if (!data || data.format !== CUSTOM_KIT_FORMAT || data.version !== CUSTOM_KIT_VERSION)
    throw Error('That is not a Spin kit file.');
  let name;
  try {
    name = cleanKitName(data.name);
  } catch {
    throw Error('The kit file needs a kit name.');
  }
  if (!Array.isArray(data.pads) || data.pads.length !== MAX_KIT_PADS)
    throw Error('A Spin kit file needs 16 pads.');
  const pads = [];
  const samples = new Map();
  let total = 0;
  data.pads.forEach((pad, index) => {
    if (!pad || typeof pad !== 'object') throw Error('Pad ' + (index + 1) + ' is invalid.');
    if (pad.type === 'factory') {
      if (typeof pad.id !== 'string' || !/^[a-z0-9-]{1,80}$/.test(pad.id))
        throw Error('Pad ' + (index + 1) + ' has an invalid factory sound.');
      pads.push({ type: 'factory', id: pad.id });
      return;
    }
    if (pad.type !== 'local') throw Error('Pad ' + (index + 1) + ' has an unknown type.');
    if (typeof pad.id !== 'string' || !/^user-[a-z0-9-]{4,80}$/.test(pad.id))
      throw Error('Pad ' + (index + 1) + ' has an invalid local sample id.');
    if (samples.has(pad.id)) throw Error('Duplicate local sample in kit file.');
    if (typeof pad.audio !== 'string' || !pad.audio) throw Error('Pad ' + (index + 1) + ' is missing audio.');
    if (pad.audio.length > Math.ceil(MAX_SAMPLE_BYTES / 3) * 4 + 4)
      throw Error('A local sample is too large. Keep each under 16 MB.');
    let bytes;
    try {
      bytes = fromBase64(pad.audio);
    } catch {
      throw Error('Pad ' + (index + 1) + ' audio is damaged.');
    }
    if (!bytes.length || bytes.length > MAX_SAMPLE_BYTES)
      throw Error('A local sample is too large. Keep each under 16 MB.');
    total += bytes.length;
    if (total > MAX_KIT_BYTES) throw Error('The kit is over 48 MB.');
    samples.set(pad.id, bytes);
    const title = String(pad.title ?? 'Pad').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Pad';
    pads.push({
      type: 'local',
      id: pad.id,
      title,
      category: CUSTOM_CATEGORIES.includes(pad.category) ? pad.category : 'perc',
      ...(pad.choke && /^[a-z0-9-]{1,16}$/.test(String(pad.choke)) ? { choke: String(pad.choke) } : {}),
      name: cleanFilename(pad.name),
      mime: typeof pad.mime === 'string' ? pad.mime.slice(0, 80) : 'audio/wav',
      ...(Number.isFinite(Number(pad.ms)) ? { ms: Math.max(0, Math.round(Number(pad.ms))) } : {}),
      ...(typeof pad.peaks === 'string' && /^[0-9a-f]{24}$/.test(pad.peaks) ? { peaks: pad.peaks } : {}),
    });
  });
  return {
    name,
    pattern: typeof data.pattern === 'string' && data.pattern.trim() ? data.pattern.trim().slice(0, 40) : 'Boom Bap',
    pads,
    samples,
  };
}

export function storedPadEntry(pad) {
  if (pad?.local || String(pad?.id ?? '').startsWith('user-')) return localPadEntry(pad);
  return { id: String(pad.id) };
}

export function validateStoredKit(record) {
  if (!record || typeof record !== 'object') return null;
  if (typeof record.id !== 'string' || !/^kit-[a-z0-9-]{4,80}$/.test(record.id)) return null;
  if (typeof record.name !== 'string' || !record.name.trim()) return null;
  if (!Array.isArray(record.pads) || record.pads.length !== MAX_KIT_PADS) return null;
  const pads = [];
  for (const pad of record.pads) {
    if (!pad || typeof pad !== 'object') return null;
    if (pad.local || String(pad.id ?? '').startsWith('user-')) {
      if (typeof pad.id !== 'string' || !/^user-[a-z0-9-]{4,80}$/.test(pad.id)) return null;
      pads.push(localPadEntry(pad));
    } else {
      if (typeof pad.id !== 'string' || !/^[a-z0-9-]{1,80}$/.test(pad.id)) return null;
      pads.push({ id: pad.id });
    }
  }
  return {
    version: 1,
    id: record.id,
    name: cleanKitName(record.name),
    pattern: typeof record.pattern === 'string' ? record.pattern.slice(0, 40) : 'Boom Bap',
    updatedAt: Number.isFinite(Number(record.updatedAt)) ? Number(record.updatedAt) : Date.now(),
    pads,
  };
}

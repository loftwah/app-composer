import { validateManifest } from '../../scripts/contracts.mjs';

export const manifestLimit = 64 * 1024;
export type PublicPin = {
  id: string;
  repository: string;
  commit: string;
  manifestDigest: string;
  routes: string[];
  capabilities: string[];
};

export function publicSource(input: string, revision: string) {
  const slug = input.trim().replace(/^https:\/\/github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/i, '');
  const [owner, name, ...extra] = slug.split('/');
  if (!/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(owner) ||
      !name || !/^[a-z0-9_.-]{1,100}$/i.test(name) || /^\.{1,2}$|\.git$/i.test(name) || extra.length)
    throw new Error('Enter owner/repository or its HTTPS GitHub address without a branch, query or credentials.');
  const commit = revision.trim().toLowerCase();
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('Enter the full 40-character commit from GitHub.');
  return { slug, repository: 'https://github.com/' + slug, commit };
}

export async function inspectManifest(source: ReturnType<typeof publicSource>, bytes: Uint8Array, pins: PublicPin[]) {
  if (!bytes.length || bytes.length > manifestLimit) throw new Error('Choose an app.manifest.json file up to 64 KB.');
  let manifest;
  let digest;
  try {
    manifest = validateManifest(JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes)));
    const canonical = new TextEncoder().encode(JSON.stringify(manifest));
    const hash = await crypto.subtle.digest('SHA-256', canonical);
    digest = 'sha256:' + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // Validation messages can include untrusted strings. Don't echo them to a
    // terminal, page or exported report.
    throw new Error('Check that the file contains valid JSON and meets the version 1 mini-app contract.');
  }
  if (typeof manifest.id !== 'string' || typeof manifest.repository !== 'string' ||
      manifest.repository.toLowerCase() !== source.repository.toLowerCase())
    throw new Error('The app and repository identities do not match.');
  const routes: string[] = manifest.routes;
  if (!routes.length || routes.length > 32 || routes.some(route => typeof route !== 'string' || route.length > 160)
      || new Set(routes).size !== routes.length) throw new Error('Check the app’s route list for missing or duplicate routes.');
  const current = pins.find(pin => pin.id === manifest.id);
  if (current && current.repository.toLowerCase() !== source.repository.toLowerCase())
    throw new Error('Another repository already owns this app ID.');
  if (pins.some(pin => pin.id !== manifest.id && pin.routes.some(route => routes.includes(route))))
    throw new Error('A mounted app already uses one of these routes.');
  if (current && current.commit === source.commit && current.manifestDigest !== digest)
    throw new Error('This file differs from the pinned manifest for that commit.');
  const capabilities: string[] = [...new Set<string>(manifest.capabilities)];
  return {
    id: manifest.id as string, runtime: manifest.runtime as string, routes, manifestDigest: digest,
    installed: current?.commit ?? null,
    addedCapabilities: capabilities.filter(capability => !current?.capabilities.includes(capability)),
  };
}

// MIT. Source maintenance only: each app keeps its own committed, deployable copy.
import { readFileSync, lstatSync, realpathSync, writeFileSync, renameSync, unlinkSync, existsSync } from 'node:fs';
import { resolve, dirname, join, isAbsolute, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { launcherAsset } from './launcher-assets.mjs';

// The version, licence and review travel together. App-specific CSS stays local.
const performanceLocks = new Map([
  ['web-vitals-v6.2.3.mjs', '939f7e2a403aac4619134b57021c4b4ac13434afc340402e040676d2a47f62c6'],
  ['web-vitals-LICENSE', 'bfdeded4040e05da31ca9b6239dc83bd23fa26ac8db87342a7ca4363f68916ff'],
  ['page-performance-PROVENANCE.txt', 'e45c3afa5be541f9a23eec494666ca01a7c6946346478803e4cc540fdc53050e'],
]);
const shareModules = ['page-share-url.mjs', 'page-share.mjs'];
export const publicUiFiles = Object.freeze([
  ...shareModules,
  'page-share.css',
  'theme-control.css',
  'launcher.js',
  'launcher.css',
  'maestro-palette.css',
  'maestro-ink.svg',
  'space-latin-20261018.woff2',
  'apps/linkarooie-small-20261018.webp',
  'apps/herethere-small-20261018.webp',
  'apps/linkcheck-small-20261018.webp',
  'apps/hello-small-20261018.webp',
  'apps/carryforward-small-20261018.webp',
  'apps/launch-kit-20261023-32.png',
  'apps/paperwork-icon-20261024.svg',
  'apps/media-studio-launcher-20261118.webp',
  'apps/ldraw-tile-fa7a2ab6171c-010cfbd2-r2-96.webp',
  'apps/ldraw-mark-03fbc34fa9f7.svg',
  'composer-icon-20261022b-96.png',
]);

// Reviewed immutable delivery identities. New pixels/fonts get a new name;
// this operation may create these files, but never replace different bytes.
const versionedAssets = new Map([
  ['space-latin-20261018.woff2', '61d00a1c57fcd7d4826c7a69cd85b61d15d133d5471d3c9c4731d70193d9f71f'],
  ['apps/linkarooie-small-20261018.webp', 'b9b0cad6ce37c35a8a43899b30834bc001ae1a9c7acff4997a16467cd442d033'],
  ['apps/herethere-small-20261018.webp', '4fec95fe6cfccd8b901c8f424599f4cb57aea6ad2eb11f56e79b95a57260b568'],
  ['apps/linkcheck-small-20261018.webp', 'be9d5e7b8f24ec6d8b8d073075e3208dbd3e68afc78ecc00c9184882f98b0326'],
  ['apps/hello-small-20261018.webp', 'c2aef7354c04affc6060d095912307794cc5436acff8a45d26c913b989222db1'],
  ['apps/carryforward-small-20261018.webp', 'd684c61b50c8f1c44eefc376c232fb9192c40d4b80365eb971a3ad1684add88c'],
  ['apps/launch-kit-20261023-32.png', '92f0c24a9575e7abc0404503639ac33eb6e87f36518b106c44b58a7a1ea9527c'],
  ['apps/paperwork-icon-20261024.svg', '75b36c679c60e04f61bc92f39cff04aa9d55a18ac6372d3c5b5c397a252b1d70'],
  ['apps/media-studio-launcher-20261118.webp', '6f30ff2d370164018e00e77fb9b0c80f51756fc8bd0411332e1c552a7621f48c'],
  ['apps/ldraw-tile-fa7a2ab6171c-010cfbd2-r2-96.webp', 'eeabb3049de7c9f830a9ded2e40a5014fbcd0fdb7c51373115ba45da2b15748f'],
  ['apps/ldraw-mark-03fbc34fa9f7.svg', 'd1cc04890d2801bd06231c3eaa788d29f20d97b0bd84b2972ca01653fa7e249d'],
  ['composer-icon-20261022b-96.png', 'ecbadefaf28866750a7db31e848a50f2023ecac1d6cb6db4a598a04b60cc5992'],
]);
// Reviewed equivalent images already shipped by each app. Never distribute these variants.
const optimizedDestinations = new Map([
  ['app-composer-hello', { // adaf072
    'apps/launch-kit-20261023-32.png': '3dd69c7a1b28f9a49759eeb924cfc6fd3168048e4439bd07b779652500813553',
    'apps/paperwork-icon-20261024.svg': '6f62aba3d8268f734b17e2c36ebdf89dbcd0aa432c207d54ba4c922a059e0711',
    'composer-icon-20261022b-96.png': 'd1ed4bef7c460b9bf02ff4b8a08f2c90b6a043766439b478b1dd55211547dd63',
  }],
  ['app-composer-state', { // 2cacce1
    'apps/launch-kit-20261023-32.png': 'b857999c36b7b709909ac8773780ff4b034960ad48cc53eca358c049fb244d25',
    'apps/paperwork-icon-20261024.svg': '6f62aba3d8268f734b17e2c36ebdf89dbcd0aa432c207d54ba4c922a059e0711',
    'composer-icon-20261022b-96.png': 'c1acbf652c83c8c45dc5481c2aaf611b5b6188148a13eb7eea692a1df94c49e7',
  }],
  ['@loftwah/composer-guestbook', { // b205a55
    'composer-icon-20261022b-96.png': '434957fa2274bbf34afe1c7563ce8331025e1ed5e43924e1326182f0b0131dca',
  }],
  ['@loftwah/composer-showcase', { // 1c10a84
    'apps/launch-kit-20261023-32.png': '293dd835c730323c38348592770151cb5680195bf184b377b912ffe3e1e6eb72',
    'apps/paperwork-icon-20261024.svg': '6f62aba3d8268f734b17e2c36ebdf89dbcd0aa432c207d54ba4c922a059e0711',
    'composer-icon-20261022b-96.png': '3e77f5cbbe4969a80bc02898d7d7c8cc53d1ecaaa02f8278d5fb9c4f697c45bd',
  }],
]);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

const sourceDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../public/brand');
const appPackages = new Set([
  '@loftwah/composer-guestbook',
  '@loftwah/composer-showcase',
  'app-composer-hello',
  '@loftwah/composer-linkcheck',
  'app-composer-state',
  'app-composer-launch-kit',
  'app-composer-paperwork',
  'app-composer-ldraw',
  'app-composer-dock-drop',
]);

function regular(path, directory = false) {
  const stat = lstatSync(path);
  if (stat.isSymbolicLink() || (directory ? !stat.isDirectory() : !stat.isFile())) {
    throw Error('Expected an existing unlinked ' + (directory ? 'directory: ' : 'file: ') + path);
  }
  return stat;
}

const launcherFile = name => name.startsWith('launcher.') || name === 'maestro-palette.css' || name === 'maestro-ink.svg';

const independentPalette = `/* composer.palette/1 — #214 semantic roles for locally copied Composer chrome.
 * Copy through ui:assets; no host palette or owner theme is overwritten here.
 * Primary fills always use dark ink; text has its own light-theme variant.
 */
:root {
  --composer-brand: #fc5b05;
  --composer-action: #fc5b05;
  --composer-action-hover: #ff7a33;
  --composer-action-pressed: #e85404;
  --composer-on-action: #17181b;
  --composer-accent: #fc5b05;
  --composer-accent-hover: #ff7a33;
  --composer-focus: #fc5b05;
  --composer-selected: #3b2b21;
}
:root[data-theme="light"] {
  --composer-accent: #c74400;
  --composer-accent-hover: #a63a00;
  /* The darker role clears 3:1 on elevated white or violet app surfaces too. */
  --composer-focus: #c74400;
  --composer-selected: #fff0e5;
}`;

function independentLauncherStyle(bytes) {
  const root = /^@import "\.\/maestro-palette\.css";\n:root \{\n(?:  --composer-[a-z-]+: var\(--maestro-[a-z-]+\);\n)+\}$/m;
  const css = bytes.toString('utf8');
  const roles = block => block.match(/--composer-[a-z-]+:/g)?.join();
  const source = css.match(root)?.[0];
  if (!source || roles(source) !== roles(independentPalette.split('}')[0]))
    throw Error('Review the independent launcher palette against the current Composer roles.');
  let result = css.replace(root, independentPalette);
  for (const [selector, selected, signal] of [
    ['#app-navigation', '#382c25', '#fc5b05'],
    [':root[data-theme="light"] #app-navigation', '#edddd0', '#c74400'],
  ]) {
    const start = result.indexOf('\n' + selector + ' {\n');
    const end = result.indexOf('}', start);
    const block = result.slice(start, end);
    const pair = '  --menu-selected: var(--maestro-selected);\n  --menu-signal: var(--maestro-accent);';
    if (start < 0 || end < 0 || !block.includes(pair))
      throw Error('Review launcher colours for ' + selector);
    result = result.replace(block, () => block.replace(pair, `  --menu-selected: ${selected};\n  --menu-signal: ${signal};`));
  }
  if (/@import|--maestro-/.test(result)) throw Error('Unexpected launcher palette dependency.');
  return Buffer.from(result);
}

function checkedPublicUiSources({ launcherOnly = false, launcherRuntimeOnly = false, launcherStyleOnly = false, shareOnly = false, performanceOnly = false } = {}) {
  if ([launcherOnly, launcherRuntimeOnly, launcherStyleOnly, shareOnly, performanceOnly].filter(Boolean).length > 1)
    throw Error('Choose one asset scope.');
  if (!shareOnly && !performanceOnly && !launcherStyleOnly) launcherAsset();
  const files = launcherRuntimeOnly ? ['maestro-ink.svg', 'launcher.js']
    : launcherStyleOnly ? ['launcher.css']
    : performanceOnly ? ['page-performance.mjs', ...performanceLocks.keys()]
    : shareOnly ? shareModules : publicUiFiles;
  const sources = files.filter(name => !launcherOnly || launcherFile(name) || versionedAssets.has(name)).map(name => {
    const path = join(sourceDirectory, name);
    regular(path);
    const bytes = readFileSync(path);
    const expected = performanceLocks.get(name) ?? versionedAssets.get(name);
    if (expected && digest(bytes) !== expected)
      throw Error('Reviewed source identity changed; select a new version: ' + path);
    return { name, bytes: name === 'launcher.css' ? independentLauncherStyle(bytes) : bytes };
  });
  if (launcherRuntimeOnly || launcherStyleOnly || shareOnly || performanceOnly) return sources;
  const { ignoredFiles } = JSON.parse(readFileSync(new URL('../.imgbotconfig', import.meta.url), 'utf8'));
  for (const name of versionedAssets.keys()) {
    if (/\.(svg|png|webp|jpe?g)$/i.test(name) && !ignoredFiles.includes(basename(name)))
      throw Error('Protect the pinned image in .imgbotconfig: ' + name);
  }
  return sources;
}

export function maintainPublicUiAssets(directories, { write = false, ...scope } = {}) {
  if (!directories.length) throw Error('Select at least one absolute app checkout path.');
  const sources = checkedPublicUiSources(scope)
    .filter(({ name }) => name !== 'maestro-palette.css');
  const roots = new Set();
  // Preflight every selected destination before changing any file.
  const plans = directories.flatMap(directory => {
    if (!isAbsolute(directory)) throw Error('Select an absolute app checkout path.');
    regular(directory, true);
    const root = realpathSync(directory);
    if (roots.has(root)) throw Error('Select each app checkout only once.');
    roots.add(root);
    regular(join(root, 'package.json'));
    const packageName = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name;
    if (!appPackages.has(packageName)) {
      throw Error('Unsupported app checkout: ' + root);
    }
    regular(join(root, 'public'), true);
    regular(join(root, 'public/brand'), true);
    // A pre-migration Linkarooie checkout still records successes in its own
    // controller. Only the app's new wrapper can take over that responsibility.
    if (packageName === '@loftwah/composer-showcase' && sources.some(s => s.name === 'page-share.mjs')) {
      const wrapper = join(root, 'public/brand/profile-share.js');
      regular(wrapper);
      const source = readFileSync(wrapper, 'utf8');
      if (!source.includes('page-share:success') || !source.includes('linkarooie:share'))
        throw Error('Preserve Linkarooie share actions. Update its profile adapter first.');
    }
    return sources.map(({ name, bytes }) => {
      const path = name === 'space-latin-20261018.woff2' && packageName === '@loftwah/composer-linkcheck'
        ? join(root, 'public', name)
        : join(root, 'public/brand', name);
      regular(dirname(path), true);
      const stat = existsSync(path) ? regular(path) : (() => {
        try { lstatSync(path); throw Error('Preserve linked destination: ' + path); } catch (error) { if (error.code !== 'ENOENT') throw error; }
        if (!launcherFile(name) && !versionedAssets.has(name)) throw Error('Expected an existing unlinked file: ' + path);
        return null;
      })();
      if (stat && stat.nlink !== 1) throw Error('Preserve linked destination: ' + path);
      const before = stat ? readFileSync(path) : null;
      let changed = !before?.equals(bytes);
      if (write && changed && performanceLocks.has(name)) throw Error("Reviewed vendor files are read-only. Inspect " + path);
      if (before && versionedAssets.has(name) && changed) {
        if (optimizedDestinations.get(packageName)?.[name] !== digest(before))
          throw Error('Preserve different bytes at versioned destination; select a new version: ' + path);
        changed = false;
      }
      return { root, name, path, bytes, before, stat, changed };
    });
  });
  if (write) {
    for (const plan of plans.filter(plan => plan.changed)) {
      if (!plan.stat) {
        // New launcher distribution copies must never overwrite concurrent work.
        writeFileSync(plan.path, plan.bytes, { flag: 'wx', mode: 0o644 });
        continue;
      }
      const stat = regular(plan.path);
      if (stat.ino !== plan.stat.ino || stat.nlink !== 1 || !readFileSync(plan.path).equals(plan.before)) {
        throw Error('Destination changed during review; inspect before retrying: ' + plan.path);
      }
      const staging = plan.path + '.' + randomUUID() + '.tmp';
      try {
        writeFileSync(staging, plan.bytes, { flag: 'wx', mode: plan.stat.mode & 0o777 });
        renameSync(staging, plan.path);
      } finally {
        try { unlinkSync(staging); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
    }
  }
  return plans.map(({ root, name, path, changed }) => ({ root, name, path, changed }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [mode, ...selected] = process.argv.slice(2);
    const scope = new Map([
      ['--launcher-only', { launcherOnly: true }],
      ['--launcher-runtime-only', { launcherRuntimeOnly: true }],
      ['--launcher-style-only', { launcherStyleOnly: true }],
      ['--share-only', { shareOnly: true }],
      ['--performance-only', { performanceOnly: true }],
    ]).get(selected[0]);
    const directories = scope ? selected.slice(1) : selected;
    if (directories.some(path => path.startsWith('--'))) throw Error('Use one optional scope before the checkout paths.');
    if (mode === '--source-only' && !selected.length) {
      const count = checkedPublicUiSources().length + checkedPublicUiSources({ performanceOnly: true }).length;
      console.log('Checked launcher and ' + count + ' public source files.');
    } else {
      if (!['--check', '--write'].includes(mode)) throw Error('Use --source-only or specify --check or --write followed by absolute app checkout paths.');
      const results = maintainPublicUiAssets(directories, { write: mode === '--write', ...scope });
      for (const item of results) console.log((item.changed ? (mode === '--write' ? 'Updated ' : 'Differs ') : 'Matches ') + item.path);
      if (mode === '--check' && results.some(item => item.changed)) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

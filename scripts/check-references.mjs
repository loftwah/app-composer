import {existsSync, readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
function packageScripts(directory) {
  for (let dir = directory; dir.startsWith(root) || dir === resolve(root); dir = dirname(dir)) {
    const manifest = resolve(dir, 'package.json');
    if (existsSync(manifest)) return JSON.parse(readFileSync(manifest, 'utf8')).scripts ?? {};
    if (dir === resolve(root)) break;
  }
  return {};
}

export function errors(path, text) {
  const problems = [];
  const directory = dirname(resolve(root, path));
  const scripts = packageScripts(directory);
  let commands = scripts;
  for (const [i, line] of text.split('\n').entries()) {
    if (line.startsWith('```')) commands = scripts;
    const cd = line.match(/^cd ([\w./-]+)\s*$/);
    if (cd) {
      const manifest = resolve(root, cd[1], 'package.json');
      if (manifest.startsWith(root) && existsSync(manifest)) commands = JSON.parse(readFileSync(manifest, 'utf8')).scripts ?? {};
    }
    for (const [, name] of line.matchAll(/(?:^\s*|`)pnpm (?:run )?([\w-]+:[\w:-]+)/g)) {
      if (!Object.hasOwn(commands, name)) problems.push(`${path}:${i+1} unknown script ${name}`);
    }
    for (const [, link] of line.matchAll(/\]\(([^\s)#?]+)(?:[#?][^\s)]*)?\)/g)) {
      if (/^(?:[a-z]+:|\/)/i.test(link)) continue;
      const destination = resolve(directory, link);
      if (!destination.startsWith(root) || !existsSync(destination)) {
        problems.push(`${path}:${i+1} missing target ${link}`);
      }
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = execFileSync('git', ['ls-files', '-z', '--', '*.md', '*.mdx', '*.mdc'], {
    cwd: root, encoding: 'utf8',
  });
  for (const path of files.split('\0').filter(Boolean)) {
    if (/^(public\/|docs\/(?:STATUS\.md|evidence\/))/.test(path)) continue;
    if (!existsSync(resolve(root,path))) continue;
    for (const error of errors(path, readFileSync(resolve(root,path),'utf8'))) {
      console.error(error);
      process.exitCode = 1;
    }
  }
}

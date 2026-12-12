import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {dirname, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const {scripts} = JSON.parse(readFileSync(resolve(root,'package.json'), 'utf8'));

export function errors(path, text) {
  const problems = [];
  const directory = dirname(resolve(root, path));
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
  for (const dir of ['', 'docs']) {
    for (const entry of readdirSync(resolve(root,dir))) {
      if (!entry.endsWith('.md') || /\d{8}|^STATUS\.md/.test(entry)) continue;
      const path = [dir,entry].filter(Boolean).join(sep);
      for (const error of errors(path, readFileSync(resolve(root,path),'utf8'))) {
        console.error(error);
        process.exitCode = 1;
      }
    }
  }
}

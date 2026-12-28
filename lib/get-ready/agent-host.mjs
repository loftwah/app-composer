// Display evidence only. An ancestor never grants access or replaces a session check.
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';

const bundles = {
  codex: {
    app: 'ChatGPT',
    program: '/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex',
    pattern: /^codex-cli (\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)\.\d+(?:\.\d+)*)?)$/,
  },
  opencode: {
    app: 'OpenCode',
    program: '/Applications/OpenCode.app/Contents/Resources/opencode-cli',
    pattern: /^opencode v(\d+\.\d+\.\d+)$/,
  },
};
// Desktop copies its CLI under a versioned directory. Never run that path.
// Treat its version as a directory label only, even with a matching app parent.
function desktopCopy(file, home) {
  const prefix = home+'/Library/Application Support/rune-opencode.stable/cli/';
  if (!file.startsWith(prefix)) return null;
  return /^(\d+\.\d+\.\d+)-(arm64|x64)-[a-f0-9]{12}\/opencode-cli$/.exec(file.slice(prefix.length))?.[1] ?? null;
}
const run = (file, args) => execFileSync(file, args, {
  env: {PATH:'/usr/bin:/bin'}, cwd:'/', timeout:2500, encoding:'utf8',
  stdio:['ignore','pipe','ignore'], maxBuffer:4096,
}).trim();

export function agentHost(agent, {platform=process.platform, parent=process.ppid, read=run, home=homedir()}={}) {
  const bundle = bundles[agent];
  if (platform !== 'darwin' || !Object.hasOwn(bundles, agent)) return null;
  try {
    // Never request command arguments, environment variables or unrelated processes.
    for (let depth=0; depth<12 && Number.isSafeInteger(parent) && parent>1; depth++) {
      const match = /^(\d+)\s+([^\n]+)$/.exec(read('/bin/ps',['-p',String(parent),'-o','ppid=,comm=']));
      if (!match) return null;
      const copyVersion = agent==='opencode' ? desktopCopy(match[2], home) : null;
      if (match[2] === bundle.program || copyVersion) {
        const launcher = '/Applications/'+bundle.app+'.app/Contents/MacOS/'+bundle.app;
        let desktop = false;
        let pid = Number(match[1]);
        for (let i=0; i<5 && Number.isSafeInteger(pid) && pid>1; i++) {
          const owner = /^(\d+)\s+([^\n]+)$/.exec(read('/bin/ps',['-p',String(pid),'-o','ppid=,comm=']));
          if (!owner) break;
          if (owner[2] === launcher) { desktop=true; break; }
          pid=Number(owner[1]);
        }
        if (copyVersion && !desktop) return null;
        const version = bundle.pattern.exec(read(bundle.program,['--version']))?.[1];
        if (!version) return null;
        const plist = '/Applications/'+bundle.app+'.app/Contents/Info.plist';
        const appVersion = read('/usr/libexec/PlistBuddy',['-c','Print CFBundleShortVersionString',plist]);
        if (!/^\d+(?:\.\d+){1,4}$/.test(appVersion)) return null;
        return {app:bundle.app, appVersion, bundledVersion:version, desktop, copyVersion};
      }
      parent = Number(match[1]);
    }
  } catch { /* Unsupported or restricted process inspection. */ }
  return null;
}

export function describeHost(agent, pathVersion, host) {
  const label = agent==='codex'?'Codex':'OpenCode';
  const lines = [label+' session detected. Terminal command: '+(pathVersion||'version unavailable')+'.'];
  if (!host) return [...lines,'Could not confirm a desktop bundle from this session.'].join('\n');
  lines.push((host.desktop?'Desktop session':'Bundled command without a confirmed app window')+
    ' · '+host.app+' '+host.appVersion+' · installed '+label+' '+host.bundledVersion+'.');
  if (host.copyVersion) lines.push('Desktop backend folder: '+host.copyVersion+'.');
  if (host.copyVersion && host.copyVersion!==host.bundledVersion)
    lines.push('The backend folder differs from the installed bundle. Restart the app and check again.');
  const terminal = pathVersion?.split(' ').at(-1)?.replace(/^v/,'');
  if (terminal && terminal!==host.bundledVersion)
    lines.push('The terminal and bundled versions differ. Repeat this check in the app you plan to use.');
  return lines.join('\n');
}

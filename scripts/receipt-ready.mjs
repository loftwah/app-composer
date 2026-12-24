// Run from an unpacked receipt starter, before installation. No remote checks.
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const pkg=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8'));
const tool=spawnSync('pnpm',['--version'],{encoding:'utf8',timeout:5000,env:{...process.env,COREPACK_ENABLE_NETWORK:'0',npm_config_offline:'true',npm_config_manage_package_manager_versions:'false'}});
const [major,minor]=process.versions.node.split('.').map(Number);
const installed=tool.stdout?.trim();
const supported=major===26 && minor>=14 && tool.status===0 && 'pnpm@'+installed===pkg.packageManager;
console.log(pkg.name, process.version, installed ? 'pnpm '+installed : 'pnpm unavailable');
if(!supported){
 console.error('Use Node '+pkg.engines.node+' and '+pkg.packageManager+' for this example.');
 process.exitCode=1;
}else console.log('Local tools match. Review the files before installing dependencies.');

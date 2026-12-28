import test from 'node:test';
import assert from 'node:assert/strict';
import { agentHost, describeHost } from '../lib/get-ready/agent-host.mjs';

const backend='/Applications/OpenCode.app/Contents/Resources/opencode-cli';
const app='/Applications/OpenCode.app/Contents/MacOS/OpenCode';
const desktopCache='/Users/example/Library/Application Support/rune-opencode.stable/cli/2.6.0-arm64-123456789abc/opencode-cli';

function probe(tree,version='opencode v2.6.1'){
  const ran=[];
  const result=agentHost('opencode',{home:'/Users/example',platform:'darwin',parent:44,read:(file,args)=>{
    ran.push(file);
    if(file==='/bin/ps'){
      assert.deepEqual(args.slice(2),['-o','ppid=,comm=']);
      return tree.shift() || '1 /sbin/launchd';
    }
    if(file===backend) return version;
    if(file==='/usr/libexec/PlistBuddy') return '2.6.1';
    throw Error('unexpected executable');
  }});
  return {result,ran};
}
test('a bundled command and the desktop app are different evidence',()=>{
  const {result}=probe(['32 /bin/zsh','30 '+backend]);
  assert.equal(result.desktop,false);
  assert.match(describeHost('opencode','opencode v2.3.2',result),/versions differ/);
  const desktop=probe(['30 '+backend,'1 '+app]);
  assert.equal(desktop.result.desktop,true);
  assert.doesNotMatch(describeHost('opencode','opencode v2.6.1',desktop.result),/versions differ/);
});
test('a desktop copy is a version hint and never executed',()=>{
  const {result,ran}=probe(['30 '+desktopCache,'1 '+app]);
  assert.ok(!ran.includes(desktopCache));
  assert.equal(result.copyVersion,'2.6.0');
  const text=describeHost('opencode','opencode v2.6.1',result);
  assert.match(text,/Restart the app/);
  assert.doesNotMatch(text,/example|123456789abc/);
  assert.equal(probe(['30 '+desktopCache]).result,null);
});
test('unsupported, ambiguous and malformed hosts disclose no process data',()=>{
  assert.equal(agentHost('codex',{platform:'linux'}),null);
  assert.equal(probe(['30 /untrusted'+backend]).result,null);
  assert.equal(probe(['30 '+backend],'opencode v2.6.1\nprivate').result,null);
  assert.equal(probe(['x private']).result,null);
  assert.equal(probe(Array(15).fill('44 /cycle')).ran.length,12);
  assert.match(describeHost('codex','',null),/version unavailable/);
});

test('a desktop Codex preview version keeps the exact suffix and distinguishes PATH',()=>{
  const chain=['43 /bin/zsh','42 /Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex','3 /Applications/ChatGPT.app/Contents/MacOS/ChatGPT'];
  const host=agentHost('codex',{platform:'darwin',parent:44,read:file=>
    file==='/bin/ps'?chain.shift():file.endsWith('/codex')?'codex-cli 0.180.0-alpha.5.1':'26.1218.51550'});
  assert.equal(host.desktop,true);
  assert.equal(host.bundledVersion,'0.180.0-alpha.5.1');
  assert.match(describeHost('codex','codex-cli 0.174.0',host),/versions differ/);
});

import {completeDomains} from '../lib/get-ready/local-checks.mjs';
import {runReadinessCheck} from '../lib/get-ready/check.mjs';
test('a partial account inventory cannot verify the reference even if it contains the requested hostname',async()=>{
 const result=[{hostname:'pilot.example.test'}];
 for(const result_info of [{page:2},{count:2},{total_pages:2},{total_count:2},{cursor:'private'},{cursors:{after:'private'}}]){
   const state={checks:{}};
   await runReadinessCheck(state,{id:'https',label:'Hello',verify:()=>completeDomains({result,result_info})},()=>{});
   assert.equal(state.checks.https.state,'failed');
   assert.equal(state.checks.https.issue.recovery,'agent-retry');
   assert.match(state.checks.https.action,/part of the domain list/);
   assert.doesNotMatch(JSON.stringify(state),/private|example.test/);
 }
 assert.deepEqual(completeDomains({result,result_info:{page:1,count:1,total_count:1,total_pages:1}}),result);
 assert.deepEqual(completeDomains({result}),result);
 assert.throws(()=>completeDomains({result:{}}),{code:'response'});
});

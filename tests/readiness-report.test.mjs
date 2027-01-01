import test from 'node:test';import assert from 'node:assert/strict';
import {createReadinessSession,inspectReadiness,recipe} from '../lib/get-ready/index.mjs';
import {agentWorkspaceInactive,readinessReport,validateReadinessReport,inspectReadinessReport,progressStep,progressHelp,progressWorkspace} from '../lib/get-ready/report.mjs';
import {ReadinessHomepageFailure,runReadinessCheck} from '../lib/get-ready/check.mjs';
const now=Date.parse('2026-10-14T00:00:00.000Z');
function fixture(){return {version:2,recipe:recipe.id,state:'verified',expiresAt:new Date(now+3600000).toISOString(),context:{account:'fictional-secret-account',workspace:'/fictional/private-path',repo:'private-owner/private-repo'},checks:Object.fromEntries(recipe.checks.map(id=>[id,{state:'verified',verifiedAt:new Date(now).toISOString(),evidence:{secret:'fictional-secret'}}]))};}

test('progress export excludes workspace, account, repository, raw actions and evidence',()=>{
 const session=fixture(),report=readinessReport(session,now);
 assert.equal(report.checks.length,4);assert.equal(inspectReadinessReport(report,now).inspection.ready,true);
 assert.doesNotMatch(JSON.stringify(report),/fictional-secret|private-path|private-owner|context|evidence/);
 const broken=fixture();broken.state='action_required';broken.expiresAt=null;broken.checks.agent={state:'action_required',action:'untrusted-secret-instruction',issue:{recovery:'agent-setup',tools:[{tool:'gh',state:'missing',label:'untrusted-secret',source:'https://private.example'}]}};
 broken.checks.github={state:'action_required',issue:{recovery:'agent-setup',tools:[{tool:'gh',state:'missing'}]}};
 const missing=readinessReport(broken,now);assert.deepEqual(missing.checks[0].tools,[{tool:'gh',state:'missing'}]);assert.doesNotMatch(JSON.stringify(missing),/untrusted-secret|private\.example/);
});

test('browser progress uses the core freshness and pending-operation semantics without granting execution',()=>{
 const session=fixture(),report=readinessReport(session,now);
 for(const time of [now,now+3600000])assert.deepEqual(inspectReadinessReport(report,time).inspection.capabilities,inspectReadiness(session,time).capabilities);
 assert.equal(inspectReadinessReport(report,now+3600000).inspection.ready,false);
 assert.match(progressStep(report.checks[0],false),/not current/);
 const pending=fixture();pending.state='action_required';pending.expiresAt=null;pending.pendingOperations=[{id:'deploy-owned-reference',state:'failed',recovery:'agent-recheck',destination:'/private-secret'}];
 const exported=readinessReport(pending,now);assert.equal(exported.operations[0].id,'deploy-owned-reference');assert.equal(inspectReadinessReport(exported,now).inspection.ready,false);assert.doesNotMatch(JSON.stringify(exported),/private-secret|destination/);
 const legacy=fixture();legacy.state='action_required';legacy.expiresAt=null;legacy.operation={state:'blocked',label:'Legacy reference action',destination:'/private-secret'};
 const safeLegacy=readinessReport(legacy,now);assert.equal(safeLegacy.operations[0].id,'reference-operation');assert.equal(inspectReadinessReport(safeLegacy,now).inspection.ready,false);assert.doesNotMatch(JSON.stringify(safeLegacy),/private-secret|Legacy reference action/);
});

test('progress import rejects private receipts, secret fields, duplicate checks, future dates and incompatible versions',()=>{
 assert.throws(()=>validateReadinessReport(fixture(),now));
 for(const mutate of [r=>r.context={token:'secret'},r=>r.version=3,r=>r.recipe='arbitrary-recipe',r=>r.checks[1]=r.checks[0],r=>r.checks[0].verifiedAt=new Date(now+1).toISOString(),r=>r.exportedAt=new Date(now+300001).toISOString(),r=>r.checks[0].action='untrusted instructions',r=>r.operations=[{id:'arbitrary-shell',state:'failed',recovery:'agent-repair'}]]){
  const report=readinessReport(fixture(),now);mutate(report);assert.throws(()=>validateReadinessReport(report,now));
 }
});

test('an acknowledged upload stays visible as a private read-only recheck in the portable report',()=>{
 const session=fixture(), version='11111111-2222-4333-8444-555555555555';
 session.state='failed';session.expiresAt=null;
 session.context.account='a'.repeat(32);
 session.context.worker='fictional-worker';
 session.context.target={repo:session.context.repo,origin:'https://fixture.example.test'};
 session.checks.https={state:'failed',issue:{recovery:'agent-retry'}};
 session.pendingRelease={id:'deploy-owned-reference',state:'performed',evidence:{
  account:session.context.account,worker:session.context.worker,repository:session.context.repo,commit:'b'.repeat(40),
  url:session.context.target.origin,version,
 }};
 session.pendingOperations=[{id:'deploy-owned-reference',state:'failed',recovery:'agent-retry'}];
 assert.match(inspectReadiness(session,now).next.find(step=>step.operation).action,/reported a Worker version.*read-only/);
 const report=readinessReport(session,now);
 assert.deepEqual(report.operations,[{id:'deploy-owned-reference',state:'action_required',recovery:'agent-recheck'}]);
 assert.match(progressStep(report.operations[0],false),/read-only check of the same deployment target/);
 assert.match(inspectReadinessReport(report,now).inspection.next.find(step=>step.operation).action,/read-only/);
 assert.doesNotMatch(JSON.stringify(report),/fixture\.example|private-owner|fictional-worker|11111111|bbb{20}/);
 session.operation={id:'update-owned-reference',state:'blocked'};
 session.pendingOperations.push({id:'install-workspace-tools',state:'failed',recovery:'agent-repair'});
 assert.deepEqual(readinessReport(session,now).operations,[
  {id:'install-workspace-tools',state:'failed',recovery:'agent-repair'},
  report.operations[0],
 ]);
});

test('CLI action describes a homepage failure without retaining provider text',async()=>{
 const session=fixture();
 session.state='failed';session.expiresAt=null;
 await runReadinessCheck(session,{id:'https',label:'HTTPS',verify:()=>{
  const error=new ReadinessHomepageFailure('unavailable');error.message='private provider body';throw error;
 }},()=>{});
 assert.match(session.checks.https.action,/Hello homepage was unavailable.*read-only/);
 assert.doesNotMatch(JSON.stringify(session.checks.https),/private provider body/);
 assert.doesNotMatch(JSON.stringify(readinessReport(session,Date.now())),/homepage|private provider body/);
});

test('cancelled and incomplete sessions produce explicit reports with no fabricated verification',()=>{
 const session=createReadinessSession({workspace:'/fictional/empty'});
 session.state='cancelled';session.expiresAt=null;
 const report=readinessReport(session,now);assert.equal(report.checks.every(c=>c.state==='not_started'),true);assert.equal(inspectReadinessReport(report,now).inspection.ready,false);
});

test('an inactive agent report points back to the same workspace and conversation',()=>{
 const session=createReadinessSession({workspace:'/fictional/empty'});
 session.state='action_required';
 session.checks.agent={state:'action_required',issue:{recovery:'agent-recheck',tools:[{tool:'agent',state:'inactive'}]}};
 const {checks}=readinessReport(session,now);
 const inactive=checks.find(agentWorkspaceInactive);
 assert.equal(inactive.id,'agent');
 assert.match(progressStep(inactive,false),/same authorised workspace.*original conversation.*Leave the task pending/);
 assert.equal(progressHelp(inactive),null);
});

test('account help identifies supported services and unfinished acquisition without guessing the HTTPS credential',()=>{
 for(const id of ['github','clone-reference','own-reference']){
  const step={id,state:'action_required',recovery:'human-authentication'};
  assert.match(progressStep(step,false),/GitHub/);assert.equal(progressHelp(step).href,'/ready/guide#github-sign-in');
 }
 const cloudflare={id:'cloudflare',state:'action_required',recovery:'human-authentication'};
 assert.match(progressStep(cloudflare,false),/Cloudflare/);assert.equal(progressHelp(cloudflare).href,'/ready/guide#cloudflare-sign-in');
 const https={...cloudflare,id:'https'};assert.doesNotMatch(progressStep(https,false),/Cloudflare|GitHub/);assert.equal(progressHelp(https).href,'/ready/guide#account-sign-in');
 for(const recovery of ['agent-setup','agent-retry','agent-repair','human-permission'])assert.equal(progressHelp({...cloudflare,recovery}),null);
 assert.equal(progressHelp(cloudflare,true),null);assert.equal(progressHelp({...cloudflare,state:'verified'}),null);
 const session=fixture();session.state='action_required';session.expiresAt=null;session.pendingOperations=[{id:'clone-reference',state:'action_required',recovery:'human-authentication'}];
 const report=readinessReport(session,now);assert.equal(inspectReadinessReport(report,now).inspection.ready,false);assert.match(progressStep(report.operations[0],false),/GitHub/);
});


test('local work observations are bounded and legacy reports never imply a clean checkout',()=>{
 for(const [dirty,expected] of [[true,'changed'],[false,'clean'],[null,'unknown'],[undefined,'unknown']]){const session=fixture();session.context.dirty=dirty;const report=readinessReport(session,now);assert.equal(report.version,2);assert.equal(report.workingTree,expected);assert.equal(inspectReadinessReport(report,now).inspection.ready,true,'An observation is not a new capability or approval');assert.doesNotMatch(JSON.stringify(report),/private-path|private-owner|fictional-secret/);}
 const legacy=readinessReport(fixture(),now);legacy.version=1;delete legacy.workingTree;assert.deepEqual(validateReadinessReport(legacy,now),legacy);assert.match(progressWorkspace(legacy),/does not establish/);
 for(const mutate of [r=>delete r.workingTree,r=>r.workingTree='/private/path',r=>r.workingTree={secret:'private'},r=>r.workingTree=null]){const report=readinessReport(fixture(),now);mutate(report);assert.throws(()=>validateReadinessReport(report,now));}
 const extra={...legacy,workingTree:'clean'};assert.throws(()=>validateReadinessReport(extra,now));
});

test("a progress report cannot substitute a date that rolls into another month", () => {
  const report = readinessReport(fixture(), now);
  report.checks[0].verifiedAt = "2026-09-31T00:00:00.000Z";
  assert.throws(() => validateReadinessReport(report, now), /redacted Get Ready/);
});

test('operation IDs must be literal strings, even when an array names a known operation',()=>{
 const report=readinessReport(fixture(),now);
 report.operations=[{id:['deploy-owned-reference'],state:'failed',recovery:'agent-retry'}];
 assert.throws(()=>validateReadinessReport(report,now),/redacted Get Ready progress report/);
});

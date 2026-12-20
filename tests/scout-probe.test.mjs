import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {inspect,result} from '../benchmarks/operations/scout/probe.mjs';
import data from '../benchmarks/operations/scout/runs.json' with {type:'json'};
import {parseLocalBenchmarkResult} from '../src/lib/benchmark-local-result.ts';
import {scoutReview,scoutProposal} from '../src/lib/scout-review.ts';

test('only the matching preview receipt can verify the missing name',()=>{
  const {focused,control,verify1,fixed}=data.reports;
  assert.equal(inspect(focused,'sweep'),'detected');
  assert.equal(inspect(control,'sweep'),'blocked');
  assert.equal(inspect({...focused,layers:[]},'sweep'),'blocked');
  assert.equal(inspect(verify1,'verify'),'still-failing');
  assert.equal(inspect(fixed,'verify'),'fixed');
  assert.equal(inspect({...fixed,id:'different'},'verify'),'blocked');
});
test('agent results load in Benchmarks and preserve blocked versus failed',()=>{
  for (const phase of ['blocked','unsupported','not-installed','not-run','still-failing']) {
    const report=result('cli',phase,'fixture',100);
    const parsed=parseLocalBenchmarkResult(report);
    assert.equal(parsed.totals[phase==='still-failing'?'fail':'blocked'],1);
    assert(parsed.suites[0].checks[0].detail.includes(scoutReview.evidence));
  }
  const run=spawnSync(process.execPath,['benchmarks/operations/scout/probe.mjs','mcp'],{env:{},encoding:'utf8'});
  assert.equal(run.status,2);
  assert.equal(JSON.parse(run.stdout).phase,'not-installed');
});
test('review edits preserve the evidence and stable proposal key',()=>{
  for (const notes of ['', 'Check using Enter', 'x'.repeat(2000)]) {
    const draft=scoutProposal(notes);
    assert(draft.includes(data.run+'/'+scoutReview.finding));
    assert(draft.includes(notes.slice(0,1200)));
    assert(!draft.includes('x'.repeat(1201)));
    assert(draft.endsWith(scoutReview.evidence));
  }
});

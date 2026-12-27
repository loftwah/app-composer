import assert from 'node:assert/strict';
import {check} from './_checks.mjs';
import data from '../operations/scout/runs.json' with {type:'json'};

export const id = 'scout-01';
export const name = 'Get Ready preview and clipboard recovery';
const {reports:r,playwright:p} = data;
const findings = rows => rows.map(row => row.id).sort();

export function run() {
  return [
    check('compare','Separate the clean guide from the two visible faults', () => {
      assert.equal(r.control.findings.length,0);
      assert.equal(r.self.sensitiveCount,4);
      for (const rows of [r.fault.findings,r.focused.findings,r.diff.regressions])
        assert.deepEqual(findings(rows),['f_2ab3d128','f_bd181c84','f_cea5e195']);
      assert.equal(r.diff.previewUrl,r.fault.url);
      assert.equal(r.diff.prodUrl,r.baseline.url);
      return 'The button lost its name and shrank. The page ran 250 px past the phone screen.';
    }),
    check('repeat','Replay the same missing name twice and verify the repair', () => {
      for (const report of [r.verify1,r.verify2,r.fixed]) {
        assert.equal(report.url,r.fault.url);
        assert.equal(report.id,'f_cea5e195');
        assert.equal(report.status,report === r.fixed ? 'FIXED' : 'STILL_FAIL');
        assert(report.wallSeconds>0);
      }
      assert.deepEqual(r.clean.findings,[]);
      assert.deepEqual(r.after.regressions,[]);
      assert.equal(r.after.previewUrl,r.diff.previewUrl);
      return 'Two failures reproduced. The same check cleared after the label returned.';
    }),
    check('order','Check which copy result the reader sees when the first request fails last', () => {
      assert.deepEqual(Object.keys(p).sort(),["after","before"]);
      for (const [phase,rows] of Object.entries(p)) {
        assert.deepEqual(rows.map(row => row.route),['control','preview']);
        for (const row of rows) {
          const ok = phase === 'after' || row.route === 'control';
          assert.equal(row.latest,ok);
          assert.equal(row.named,ok);
          assert.equal(row.overflow,ok ? 0 : 250);
        }
      }
      return 'Only the keyboard test caught the old error replacing a successful copy.';
    }),
  ];
}

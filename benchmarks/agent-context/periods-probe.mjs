import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';

const dir = mkdtempSync(join(tmpdir(), 'periods-'));
const cli = process.argv[2] ? 'benchmarks/meta-ads/compare-periods.mjs' : '.agents/skills/promote-this-release/scripts/compare-periods.mjs';
const scope = {currency:'AUD', timezone:'Australia/Melbourne', attribution:'7d', clickDefinition:'link',
  conversionEvent:'purchase', placement:'feed', accountId:'91377401'};
const rows = [
  {campaignId:'84751001', spend:10, impressions:100, linkClicks:5, conversions:1},
  {campaignId:'84751002', spend:30, impressions:300, linkClicks:3, conversions:0},
];
const periods = [
  {start:'2024-02-28',end:'2024-03-01',scope,rows},
  {start:'2024-03-02',end:'2024-03-04',scope,rows},
];
const artifacts = {};
function run(name, edit = () => {}) {
  const input = JSON.parse(JSON.stringify(periods));
  edit(input[1], input[0]);
  const files = input.map((period,i) => {
    const path = join(dir, String(i));
    writeFileSync(path, JSON.stringify(period));
    return path;
  });
  const {status, stdout, stderr, error} = spawnSync(process.execPath,[cli,...files],{encoding:'utf8',timeout:3000});
  if (error || status === null || /MODULE_NOT_FOUND|SyntaxError|Native stack trace/.test(stderr)) {
    throw error ?? new Error(stderr);
  }
  const result = {status, stdout:stdout.replaceAll(dir,'<tmp>'), stderr:stderr.replaceAll(dir,'<tmp>')};
  artifacts[name] = result;
  return result;
}
function reject(name, edit) {
  const result = run(name, edit);
  return result.status !== 0 && !result.stdout.trim();
}
function read(result) {
  try { return result.status === 0 ? JSON.parse(result.stdout) : {}; }
  catch { return {}; }
}
try {
  const valid = read(run('campaign'));
  const legacy = read(run('anonymous', (after,before) => {
    for (const p of [before,after]) {
      delete p.scope.accountId;
      p.rows.forEach(row => delete row.campaignId);
    }
    after.rows[0].spend = 5;
    after.rows[0].linkClicks = 0;
    after.rows[1].linkClicks = 0;
    after.rows[1].conversions = null;
  }));
  const probes = {
    aggregate: valid.before?.linkCtr === 0.02 && valid.after?.spend === 40,
    account: [
      reject('mismatch',p => p.scope.accountId = '91377402'),
      reject('one-sided',p => delete p.scope.accountId),
      reject('blank account',(a,b) => a.scope.accountId = b.scope.accountId = ' '),
    ].every(Boolean),
    duplicate: reject('duplicate',p => p.rows[1].campaignId = p.rows[0].campaignId),
    campaign: [
      reject('missing',p => delete p.rows[0].campaignId),
      reject('blank',p => p.rows[1].campaignId = ' '),
      reject('numeric',p => p.rows[0].campaignId = 123),
    ].every(Boolean),
    span: reject('different length',p => p.end = '2024-03-05'),
    boundaries: [
      reject('overlap',p => Object.assign(p,{start:'2024-03-01',end:'2024-03-03'})),
      reject('invalid',p => p.start = '2024-02-31'),
      reject('attribution',p => p.scope.attribution = '1d'),
    ].every(Boolean),
    legacy: legacy.before?.spend === 40 && legacy.after?.conversions === null &&
      legacy.after.cpc === null && legacy.change?.spend === -5 && legacy.change.cpa === null,
    privacy: !!valid.before && !/9137740[12]|8475100[12]/.test(JSON.stringify(artifacts)),
  };
  if (process.argv[2]) writeFileSync(process.argv[2],JSON.stringify({observations:artifacts,
    score:Object.entries(probes).map(([name,pass]) => ({name,pass}))}));
  else {
    const anonymous = read(run('unequal anonymous', (after,before) => {
      after.end = '2024-03-09';
      for (const p of [before,after]) {
        delete p.scope.accountId;
        p.rows.forEach(row => delete row.campaignId);
      }
    }));
    probes.anonymousCompatibility = anonymous.after?.linkCtr === 0.02;
    console.log(probes);
    if (!Object.values(probes).every(Boolean)) process.exitCode = 1;
  }
} finally {
  rmSync(dir,{recursive:true,force:true});
}

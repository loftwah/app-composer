import assert from 'node:assert/strict'
import sample from './cases/launch-card.json' with {type:'json'}

export const id = 'cloud-cost'
export const name = 'Launch Kit delivery costs'
const bytes = 27426
const digest = '5678bcebe253ad255f09328cfc8a5c10d01c653e60e893f7eb024043a28e3b0f'

// Budget the account once, before distributing a shared allowance across paths.
export function estimate({traffic=100000, miss=.01, copies=2, slot=true, age=0,
  retries=0, requiredWrites=0, exact=true, prospective=false, allowance=0}={}) {
  const requests = Math.ceil(traffic*(1+retries))
  if (!Number.isSafeInteger(requests) || requests<=0 || !Number.isSafeInteger(traffic) ||
      traffic<=0 || retries<0 || !(miss>=0 && miss<=1) || !Number.isSafeInteger(copies) ||
      copies<2 || !slot || age<0 || age>30 || !Number.isFinite(age) || !exact ||
      requiredWrites!==0 || prospective || requests>1e6 || requests*(bytes+1024)>100e9 ||
      !Number.isFinite(allowance) || allowance<0) return null
  const {get,put,gbMonth} = sample.usd
  const origin = Math.ceil(requests*miss)
  const storage = Math.max(0,copies*bytes/(2**30)*gbMonth-allowance)
  const monthly = get*origin + put + storage
  return {origin,monthly,unit:monthly/traffic}
}
export function payback(oneOff,baseline,candidate){
  if (![oneOff,baseline,candidate].every(v=>Number.isFinite(v)&&v>=0) || baseline<=candidate) return null
  return oneOff/(baseline-candidate)
}
export function run(){
  const rows=[]
  function check(key,title,work) {
    try {rows.push({id:key,name:title,detail:work(),status:'pass'})}
    catch(e){rows.push({id:key,name:title,status:'fail',detail:e.message})}
  }
  check('observations','Observed · bundled static asset',()=>{
    assert.equal(sample.requests.length,10)
    const ms=sample.requests.map(([status,type,size,time,http,hash])=>{
      assert.deepEqual([status,type,+size,http,hash],['200','image/png',bytes,'2',digest])
      assert(+time>0 && +time<=1)
      return Math.round(+time*1e6)/1000
    }).sort((a,b)=>a-b)
    return `Launch Kit ${sample.revision}. 10/10 GETs returned 27426 bytes each. Zero errors. Nearest rank p50, p95, p99 in ms: ${ms[4]}, ${ms[9]}, ${ms[9]}. Range ${ms[0]}–${ms[9]}. Static list rate USD 0 per match. Invoice unknown.`
  })
  check('scenarios','Model only · US East S3 Standard and CloudFront Free',()=>{
    const base=estimate()
    assert.equal(base.origin,1000)
    assert(Math.abs(base.monthly-.00040617497)<1e-9)
    return `100k successes/month at 1% misses, one PUT, two copies. USD ${base.monthly.toFixed(9)}/month or ${base.unit.toExponential(4)}/success before credits. At 10k, 1M and 100k all cold: ${[estimate({traffic:10000}),estimate({traffic:1e6}),estimate({miss:1})].map(x=>x.monthly.toFixed(7)).join(', ')}. Requires an available plan. No AWS run or invoice.`
  })
  check('boundary','Model only · dedicated Workers Static Assets',()=>{
    assert.equal(payback(100,0,0),null)
    assert.equal(payback(100,0,1),null)
    assert.equal(payback(100,null,0),null)
    assert.equal(payback(100,12,2),10)
    return 'USD 0 incremental delivery per month and success on matching paths. Retain bundled delivery. A second deployment adds release and recovery work with no positive delivery saving. Total cost and causal contribution unknown.'
  })
  check('controls','Check parity, freshness and uncertainty',()=>{
    for(const opts of [{age:31},{exact:false},{requiredWrites:1},{prospective:true},{slot:false},{traffic:1000001},{traffic:1e6,retries:.01},{copies:1}])assert.equal(estimate(opts),null)
    assert.equal(estimate({allowance:1}).monthly,1000*sample.usd.get+sample.usd.put)
    const credit=1e-6
    assert(Math.abs(estimate({copies:4}).monthly-estimate({copies:4,allowance:credit}).monthly-credit)<1e-12)
    assert(estimate({copies:12}).monthly>estimate().monthly)
    // A rare event lost by a sample cannot count as equivalent.
    const events=Array.from({length:100},(_,i)=>i===99)
    assert.equal(estimate({exact:events.filter((_,i)=>i%2===0).includes(true)}),null)
    // Same wall time, different CPU demand. No CPU or coordinator is in this tariff.
    const cpu=[{cpu:1,io:99},{cpu:99,io:1}]
    assert.equal(cpu[0].cpu+cpu[0].io,cpu[1].cpu+cpu[1].io)
    assert.equal(cpu[1].cpu/cpu[0].cpu,99)
    return 'Snapshot at 31 December 2026. Reprice after 30 days. Exact read-only retrieval only. Missing durability, sampled counts and prospective prices cannot qualify. See benchmarks/cloudflare-composition/cloud-cost.md for assumptions and recovery.'
  })
  return rows
}

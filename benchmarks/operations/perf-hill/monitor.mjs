// Only compare a complete matched sample in this small deterministic trial.
export function assess(sample, expected) {
  const rows = sample.rows;
  if (sample.identity !== expected || rows?.length !== 3 ||
      ![1,2,3].every((id,i) => rows[i]?.attempt === id && rows[i].eligible === 1))
    return 'unknown';
  if (rows.some(row => row.status !== 200 || row.controls !== 'passed')) return 'reject';
  const signals = ['healthMs','saveMs','listMs'];
  const medians = signals.map(field => rows.map(row => row[field]).sort((a,b)=>a-b)[1]);
  if (signals.some(key=>rows.some(row=>!Number.isFinite(row[key]) || row[key]<0))) return 'unknown';
  if (medians[0]>50 || medians[1]>50) return 'control';
  return medians[2]>50 ? 'investigate' : 'no-change';
}

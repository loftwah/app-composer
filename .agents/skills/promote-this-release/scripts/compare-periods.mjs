import { readFileSync } from 'node:fs';

const scopeKeys = [
  'currency',
  'timezone',
  'attribution',
  'clickDefinition',
  'conversionEvent',
  'placement',
];
const countKeys = ['spend', 'impressions', 'linkClicks', 'conversions'];

function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function identifier(value, field) {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim()) {
    throw new Error(`Invalid ${field}`);
  }
  return value;
}

function readPeriod(path) {
  const { start, end, scope, rows } = JSON.parse(readFileSync(path, 'utf8'));
  if (!isCalendarDate(start) || !isCalendarDate(end) || start > end) {
    throw new Error(`${path}: supply a valid inclusive start and end in YYYY-MM-DD format`);
  }
  if (!scopeKeys.every(key => typeof scope?.[key] === 'string' && scope[key].trim())) {
    throw new Error(`${path}: all scope fields must be supplied`);
  }
  if (!Array.isArray(rows) || !rows.length) {
    throw new Error(`${path}: supply at least one row`);
  }
  const campaign = Object.hasOwn(scope, 'accountId') || rows.some(row => row && Object.hasOwn(row, 'campaignId'));
  const account = campaign ? identifier(scope.accountId, 'accountId') : null;
  if (campaign) {
    const seen = new Set();
    for (const row of rows) {
      const id = identifier(row?.campaignId, 'campaignId');
      if (seen.has(id)) throw new Error('Duplicate campaignId in period');
      seen.add(id);
    }
  }
  const totals = {};
  for (const key of countKeys) {
    const values = rows.map(row => row[key] ?? null);
    if (values.some(value => value !== null && (!Number.isFinite(value) || value < 0))) {
      throw new Error(`${path}: invalid value for ${key}`);
    }
    totals[key] = values.includes(null) ? null : values.reduce((sum, value) => sum + value, 0);
  }
  const { spend, impressions, linkClicks, conversions } = totals;
  const divide = (n, d) => n === null || !d ? null : n / d;
  return {
    account,
    duration: Date.parse(end) - Date.parse(start),
    window: { start, end },
    scope: Object.fromEntries(scopeKeys.map(key => [key, scope[key]])),
    metrics: {
      ...totals,
      linkCtr: divide(linkClicks, impressions),
      cpc: divide(spend, linkClicks),
      cpa: divide(spend, conversions),
    },
  };
}

try {
  const paths = process.argv.slice(2);
  if (paths.length !== 2) throw new Error('Supply two period JSON files');
  const [before, after] = paths.map(readPeriod);
  if (before.window.end >= after.window.start) {
    throw new Error('The second period must start after the first period ends');
  }
  if (before.account !== after.account) throw new Error('Period accounts differ');
  if (before.account !== null && before.duration !== after.duration) throw new Error('Period lengths differ');
  const mismatch = scopeKeys.find(key => before.scope[key] !== after.scope[key]);
  if (mismatch) throw new Error(`Period scope differs for ${mismatch}`);
  const change = Object.fromEntries(Object.entries(after.metrics).map(([key, value]) => {
    const previous = before.metrics[key];
    return [key, value === null || previous === null ? null : value - previous];
  }));
  console.log(JSON.stringify({
    scope: before.scope,
    before: { ...before.window, ...before.metrics },
    after: { ...after.window, ...after.metrics },
    change,
  }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

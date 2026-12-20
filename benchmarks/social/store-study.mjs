/** Private, offline channel forecast and normalised monthly Steam aggregates. */
import { campaignLink } from "../../src/lib/campaign-links.ts";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function estimate(plan) {
  const {price, channel, tax, refunds, development, operations, fee, recoupAt} = plan;
  for (const v of [price, development, operations, fee]) {
    if (!Number.isFinite(v) || v < 0) throw Error("Use nonnegative USD amounts");
  }
  if (recoupAt !== null && (!Number.isFinite(recoupAt) || recoupAt <= 0))
    throw Error("Set the recoupment threshold or use null");
  for (const fraction of [channel, tax, refunds]) {
    if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1)
      throw Error("Rates must be fractions from 0 to 1");
  }
  const adjusted = price * (1 - refunds) * (1 - tax);
  const contribution = adjusted * (1 - channel);
  const fixed = development + operations;
  const recoupUnits = recoupAt !== null && adjusted > 0 ? Math.ceil(recoupAt / adjusted) : null;
  const units = cost => !cost ? 0 : contribution ? Math.ceil(cost / contribution) : Infinity;
  const before = units(fixed + fee);
  const after = recoupUnits === null ? Infinity : Math.max(recoupUnits, units(fixed));
  const minimum = Math.min(before, after);
  return {kind:"projection", adjusted, contribution, recoupUnits,
    breakEvenUnits:Number.isFinite(minimum) ? minimum : null};
}

function number(s, signed = false) {
  if (!(signed ? /^-?\d+$/ : /^\d+$/).test(s) || !Number.isSafeInteger(Number(s)))
    throw Error("Expected aggregate integer");
  return Number(s);
}

// Only accept a deliberately narrow, unquoted CSV export *after* local reduction.
// Never read a financial portal, personal rows or raw account reports here.
export function aggregates(csv) {
  if (Buffer.byteLength(csv) > 256000) throw Error("Reduce the input first");
  const [header, ...rows] = csv.trimEnd().split(/\r?\n/);
  const traffic = header === "month,app,utm_source,utm_medium,utm_campaign,visits,tracked,purchases";
  if (!traffic && header !== "month,app,net_usd_cents")
    throw Error("Use the normalised monthly schema");
  const seen = new Set();
  const records = rows.map(row => {
    const fields = row.split(",");
    const [month, app, source, medium, campaign, all, logged, sold] = fields;
    if (fields.length !== (traffic ? 8 : 3) || !/^20\d\d-(?:0[1-9]|1[0-2])$/.test(month)
      || !/^[1-9]\d{0,11}$/.test(app)) throw Error("Check the aggregate keys");
    const key = fields.slice(0, traffic ? 5 : 2).join(",");
    if (seen.has(key)) throw Error("Replace revised observations instead of adding totals");
    seen.add(key);
    if (!traffic) return {month, app, netUsdCents:number(source, true)};
    if (![source, medium, campaign].every(tag=>/^[a-z0-9][a-z0-9_-]*$/.test(tag)))
      throw Error("Use canonical campaign tags");
    const url = campaignLink({url:"https://store.steampowered.com/app/"+app+"/"},
      {utm_source:source,utm_medium:medium,utm_campaign:campaign});
    const visits=number(all), tracked=number(logged), purchases=number(sold);
    if (tracked>visits) throw Error("Tracked visits exceed all visits");
    return {month, app, url, visits, tracked, purchases};
  });
  return {kind:traffic?"campaign":"monthly-net", records};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [command, file] = process.argv.slice(2);
  if (!["estimate","import"].includes(command) || !file)
    throw Error("Supply estimate PLAN.json or import MONTHLY.csv");
  const text = readFileSync(file,"utf8");
  const report = command==="estimate" ? estimate(JSON.parse(text)) : aggregates(text);
  console.log(JSON.stringify(report,null,2));
}

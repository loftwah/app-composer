import assert from "node:assert/strict";
import test from "node:test";
import {
  xEstimate,
  xTotals,
  xTemplate,
  xAdvice,
} from "../src/lib/x-campaign-review.ts";

const url =
  "https://example.test/top-nine?utm_source=x&utm_medium=social&utm_campaign=top-nine&utm_content=first";
const header = xTemplate(url).split("\n")[0];
const a = "2026-01-01,x,social,top-nine,first,click,4";
const b = "2026-01-01,x,social,top-nine,first,landing,2";
test("X API plan is always off, even with an affordable quote", () => {
  assert.deepEqual(xEstimate("30"), { exampleUSD: "6.00", requestsAllowed: 0 });
  for (const invalid of ["-1", "NaN", "0.4", "1e2", "50001", ""])
    assert.equal(xEstimate(invalid), null);
});
test("First-party totals stay separate by observation and day", () => {
  assert.deepEqual(
    xTotals(url, [header, a, b, a.replace("01-01", "01-03")].join("\r\n")),
    {
      click: 8,
      landing: 2,
      from: "2026-01-01",
      through: "2026-01-03",
      days: 2,
    },
  );
  assert.equal(xTotals(url, [header, b].join("\n")).click, null);
  assert.equal(
    xTotals(url, [header, a.replace(",4", ",0")].join("\n")).click,
    0,
  );
});
test("No double counting, raw events, other channels, future data or unsafe values", () => {
  for (const line of [
    a + "\n" + a,
    a + ",extra",
    a.replace("01-01", "02-31"),
    a.replace("2026", "2099"),
    a.replace("x,", "y,"),
    a.replace(",4", ",=a"),
    a.replace("first", "last"),
    a.replace("click", "impression"),
  ]) {
    assert.throws(() => xTotals(url, header + "\n" + line));
  }
  assert.throws(() => xTotals(url, header));
});
test("Unconfirmed outcomes need a check before reopening X", () => {
  for (const condition of [
    "budget",
    "credit",
    "401",
    "403",
    "429",
    "review",
    "expired",
    "unknown",
    "timeout",
    "unexpected",
  ]) {
    const result = xAdvice(condition);
    assert.equal(result.requestsAllowed, 0);
    assert.equal(
      result.checkFirst,
      ["unknown", "timeout", "unexpected"].includes(condition),
    );
  }
});

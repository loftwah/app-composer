import assert from "node:assert/strict";
import test from "node:test";
import { inspectDomainReport } from "../lib/get-ready/domain-report.mjs";
import {
  validateSetupPreferences,
  validateAssistancePreference,
} from "../lib/get-ready/preferences.mjs";

const now = Date.parse("2027-03-01T00:01:00.000Z");
function observation() {
  return {
    schema: "app-composer.domain-report",
    version: 1,
    checkedAt: "2027-03-01T00:00:00.000Z",
    domain: "example.test",
    zone: { state: "active", issue: null },
    nameservers: {
      lookup: "answered",
      issue: null,
      assigned: ["ns.example.test"],
      observed: ["ns.example.test"],
    },
    dnssec: {
      state: "disabled",
      issue: null,
      expected: null,
      lookup: "answered",
      lookupIssue: null,
      published: [],
    },
  };
}

test("an impossible calendar date cannot roll forward into a fresh domain check", () => {
  const report = observation();
  assert(inspectDomainReport(report, now).dnsReady);
  assert.equal(inspectDomainReport(report, now + 3600000).dnsReady, false);
  report.checkedAt = "2027-02-29T00:00:00.000Z";
  assert.throws(() => inspectDomainReport(report, now), /domain report/);
});

test("missing array entries cannot stand in for observed nameservers", () => {
  const report = observation();
  report.nameservers.assigned = new Array(1);
  assert.throws(() => inspectDomainReport(report, now), /domain report/);
});

test("saved setup and display choices accept only known fields and return canonical values", () => {
  const saved = {
    version: 1,
    destination: "existing-domain",
    hostname: "  Hello.Example.com ",
  };
  assert.equal(validateSetupPreferences(saved).hostname, "hello.example.com");
  assert.equal(
    validateSetupPreferences({ ...saved, destination: "preview" }).hostname,
    "",
  );
  assert.throws(() => validateSetupPreferences({ ...saved, deploy: true }));
  assert.throws(() =>
    validateSetupPreferences({ ...saved, hostname: "https://example.test/" }),
  );
  assert.equal(
    validateAssistancePreference({ version: 1, level: "advanced" }).level,
    "advanced",
  );
  assert.throws(() =>
    validateAssistancePreference({ version: 1, level: "constructor" }),
  );
  assert.throws(() =>
    validateAssistancePreference({
      version: 1,
      level: "guided",
      account: "example",
    }),
  );
});

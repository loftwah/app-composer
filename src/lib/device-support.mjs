// Device support describes a reviewed app release, never the operator's machine.
/** @type {typeof import("./device-support.mjs").deviceKinds} */
export const deviceKinds = ["desktop", "phone", "tablet"];
/** @type {typeof import("./device-support.mjs").deviceActivities} */
export const deviceActivities = [
  "core",
  "view",
  "edit",
  "play",
  "import",
  "export",
];
/** @type {typeof import("./device-support.mjs").deviceTargets} */
export const deviceTargets = ["unknown", "desktop", "mobile", "both"];
/** @type {import("./device-support.mjs").DeviceAssessment["status"][]} */
const statuses = ["unknown", "supported", "limited", "unsupported"];
const requirements = [
  "keyboard",
  "pointer",
  "touch",
  "stylus",
  "landscape",
  "portrait",
  "file-download",
  "file-picker",
];

/** @param {unknown} value @param {readonly string[]} keys @param {string} label @returns {asserts value is Record<string, unknown>} */
function object(value, keys, label) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !keys.includes(key))
  ) {
    throw Error("Invalid device support " + label);
  }
}

/** @param {unknown} value @param {number} max @param {string} label */
function text(value, max, label) {
  if (
    typeof value !== "string" ||
    value.length > max ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    throw Error("Invalid device support " + label);
  }
  return value.trim();
}

/** @type {typeof import("./device-support.mjs").validateDeviceTarget} */
export function validateDeviceTarget(value = "unknown") {
  const target = deviceTargets.find((item) => item === value);
  if (!target)
    throw Error("Choose desktop, mobile, both or an undecided device target");
  return target;
}

/** @param {unknown} input @returns {import("./device-support.mjs").DeviceAssessment} */
function assessment(input) {
  object(input, ["status", "note", "requirements", "evidence"], "assessment");
  const status = statuses.find((item) => item === input.status);
  if (!status)
    throw Error("Invalid device support status");
  /** @type {import("./device-support.mjs").DeviceAssessment} */
  const result = { status };
  if (input.note !== undefined) result.note = text(input.note, 240, "note");
  if (input.status === "limited" || input.status === "unsupported") {
    if (!result.note)
      throw Error("Explain the limited or unsupported device operation");
  }
  if (input.requirements !== undefined) {
    if (
      !Array.isArray(input.requirements) ||
      input.requirements.length > requirements.length ||
      new Set(input.requirements).size !== input.requirements.length ||
      input.requirements.some((item) => !requirements.includes(item))
    ) {
      throw Error("Invalid device support requirements");
    }
    result.requirements = [...input.requirements];
  }
  if (input.evidence !== undefined) {
    const evidence = input.evidence;
    object(evidence, ["revision", "checked", "method", "journey"], "evidence");
    if (
      typeof evidence.revision !== "string" || !/^[a-f0-9]{40}$/.test(evidence.revision) ||
      typeof evidence.checked !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(evidence.checked) ||
      !Number.isFinite(Date.parse(evidence.checked + "T00:00:00Z")) ||
      new Date(evidence.checked + "T00:00:00Z").toISOString().slice(0, 10) !==
        evidence.checked ||
      (evidence.method !== "browser-emulation" && evidence.method !== "physical-device")
    ) {
      throw Error("Invalid device support release evidence");
    }
    const journey = text(evidence.journey, 240, "journey");
    if (!journey) throw Error("Name the device journey that was exercised");
    result.evidence = {
      revision: evidence.revision,
      checked: evidence.checked,
      method: evidence.method,
      journey,
    };
  }
  if (["supported", "limited"].includes(status) && !result.evidence) {
    throw Error(
      "Supported or limited device support requires actual release evidence",
    );
  }
  if (input.status === "unknown" && result.evidence)
    throw Error("Unknown device support cannot claim verification");
  return result;
}

/** @type {typeof import("./device-support.mjs").validateDeviceSupport} */
export function validateDeviceSupport(input) {
  if (input === undefined)
    return { version: 1, target: "unknown", activities: {} };
  object(input, ["version", "target", "activities"], "declaration");
  if (input.version !== 1) throw Error("Unsupported device support version");
  const target = validateDeviceTarget(input.target);
  const entries = input.activities ?? {};
  object(entries, deviceActivities, "activities");
  /** @type {Record<string, Record<string, import("./device-support.mjs").DeviceAssessment>>} */
  const activities = {};
  for (const [activity, devices] of Object.entries(entries)) {
    object(devices, deviceKinds, "devices");
    activities[activity] = {};
    for (const [device, value] of Object.entries(devices))
      activities[activity][device] = assessment(value);
  }
  return { version: 1, target, activities };
}

// Invalid imported/public metadata fails to unknown; manifest validation remains strict.
/** @type {typeof import("./device-support.mjs").readDeviceSupport} */
export function readDeviceSupport(input, revision) {
  try {
    const support = validateDeviceSupport(input);
    if (
      revision &&
      Object.values(support.activities).some((devices) =>
        Object.values(devices).some(
          (value) => value.evidence && value.evidence.revision !== revision,
        ),
      )
    ) {
      return { version: 1, target: support.target, activities: {} };
    }
    return support;
  } catch {
    return validateDeviceSupport();
  }
}

/** @type {typeof import("./device-support.mjs").deviceAssessment} */
export function deviceAssessment(support, device, activity = "core") {
  return support.activities[activity]?.[device] ?? { status: "unknown" };
}

/** @type {typeof import("./device-support.mjs").deviceLimitations} */
export function deviceLimitations(support) {
  const notes = deviceKinds.map(device => deviceAssessment(support,device))
    .filter(value => value.status === "limited" || value.status === "unsupported")
    .flatMap(value => value.note ? [value.note] : []);
  return [...new Set(notes)];
}

/** @type {typeof import("./device-support.mjs").deviceSummary} */
export function deviceSummary(support) {
  const desktop = deviceAssessment(support, "desktop").status;
  const phone = deviceAssessment(support, "phone").status;
  if (
    deviceAssessment(support, "phone", "view").status === "supported" &&
    deviceAssessment(support, "phone", "edit").status === "unsupported" &&
    deviceAssessment(support, "desktop", "edit").status === "supported"
  ) {
    return "View on mobile. Edit on desktop.";
  }
  const labels = { desktop: "Desktop", phone: "Phone", tablet: "Tablet" };
  const parts = deviceKinds.flatMap((device) => {
    const value = deviceAssessment(support, device);
    if (value.status === "unknown") return [];
    return [
      labels[device] +
        (value.status === "unsupported"
          ? " not supported"
          : " " + value.status),
    ];
  });
  if (!parts.length) return "Device support not checked yet";
  if (desktop === "supported" && phone === "supported") {
    return [
      "Desktop and phone",
      ...parts.filter((part) => part.startsWith("Tablet")),
    ].join(" · ");
  }
  return parts.join(" · ");
}

/** @type {typeof import("./device-support.mjs").deviceFilterTokens} */
export function deviceFilterTokens(support) {
  /** @type {string[]} */
  const supported = deviceKinds.filter(
    (device) => deviceAssessment(support, device).status === "supported",
  );
  if (
    deviceKinds.some(
      (device) => deviceAssessment(support, device).status === "limited",
    )
  )
    supported.push("limited");
  if (
    deviceKinds.every(
      (device) => deviceAssessment(support, device).status === "unknown",
    )
  )
    supported.push("unknown");
  return supported.join(" ");
}

// One external record can qualify one exact release. Duplicates or changed pins
// cannot silently select an older assessment; manifest intention is preserved.
/** @type {typeof import("./device-support.mjs").releaseDeviceSupport} */
export function releaseDeviceSupport(id, revision, manifest, records) {
  const intention = readDeviceSupport(manifest);
  /** @type {import("./device-support.mjs").DeviceSupport} */
  const unknown = { version: 1, target: intention.target, activities: {} };
  if (!records || typeof records !== "object" || !("version" in records) || !("releases" in records) ||
      records.version !== 1 || !Array.isArray(records.releases))
    return unknown;
  const matches = records.releases.filter(
    (item) => item && item.id === id && item.revision === revision,
  );
  if (matches.length !== 1) return unknown;
  const support = readDeviceSupport(matches[0].support, revision);
  if (intention.target !== "unknown" && support.target !== intention.target)
    return unknown;
  return support;
}

#!/usr/bin/env python3
"""Check release stages, CI timing, historical eligibility and exact attribution."""
import argparse
from datetime import datetime
from hashlib import sha256
import json
from pathlib import Path
import re

SHA = re.compile(r"[a-f0-9]{40}")


def release_stage(evidence):
    reviewed = evidence.get("reviewedRevision")
    if not isinstance(reviewed, str) or not SHA.fullmatch(reviewed):
        return "IN_PROGRESS"
    runtime_change = evidence.get("runtimeChange")
    if runtime_change is False and evidence.get("focusedCheckRevision") == reviewed:
        return "DOCS_TOOLING_DONE"
    if (runtime_change is True and evidence.get("liveRevision") == reviewed
            and evidence.get("affectedFlowRevision") == reviewed):
        return "PRODUCTION_VERIFIED"
    return "MERGED_TO_MAIN"


def ci_timing(evidence):
    queued, started, finished = (evidence.get(field) for field in ("queuedAt", "startedAt", "finishedAt"))
    if any(type(value) is not int for value in (queued, started, finished)) or not (0 <= queued <= started <= finished):
        raise ValueError("Use monotonic nonnegative integer second timestamps.")
    return {
        "queueSeconds": started - queued,
        "executionSeconds": finished - started,
        "totalSeconds": finished - queued,
    }


def _timestamp(value):
    if not isinstance(value, str) or "T" not in value:
        raise ValueError("Use an ISO timestamp with a timezone.")
    moment = datetime.fromisoformat(value.removesuffix("Z") + ("+00:00" if value.endswith("Z") else ""))
    if moment.tzinfo is None:
        raise ValueError("Use an ISO timestamp with a timezone.")
    return moment


def _excluded(values):
    if not isinstance(values, list) or any(not isinstance(value, str) or not value for value in values):
        raise ValueError("Use a list of nonempty source or group IDs.")
    return set(values)


def eligible_history(evidence):
    cutoff = _timestamp(evidence.get("cutoff"))
    held_out_groups = _excluded(evidence.get("heldOutGroups"))
    held_out_sources = _excluded(evidence.get("heldOutSources"))
    candidates = evidence.get("candidates")
    if not isinstance(candidates, list):
        raise ValueError("Use a list of candidate records.")
    seen, eligible = set(), []
    for item in candidates:
        if not isinstance(item, dict):
            raise ValueError("Expected a candidate record.")
        identifier, group, source = (item.get(field) for field in ("id", "group", "source"))
        if any(not isinstance(value, str) or not value for value in (identifier, group, source)) or identifier in seen:
            raise ValueError("Candidate IDs must be unique with a group and source.")
        seen.add(identifier)
        if _timestamp(item.get("availableAt")) < cutoff and group not in held_out_groups and source not in held_out_sources:
            eligible.append(identifier)
    return {"eligibleIds": eligible}


def source_digest(source):
    encoded = json.dumps(source, sort_keys=True, separators=(",", ":"))
    return sha256(encoded.encode("utf-8")).hexdigest()


def exact_attribution(evidence):
    claim = evidence.get("claim")
    if not isinstance(claim, dict):
        raise ValueError("Expected an attribution claim object.")
    if claim.get("kind") != "exact-quote":
        return {"verdict": "abstain", "reason": "requires-interpretation"}

    source = evidence.get("source")
    if not isinstance(source, dict) or source.get("id") != claim.get("sourceId"):
        return {"verdict": "abstain", "reason": "source-unavailable"}
    if source_digest(source) != evidence.get("sourceSha256"):
        return {"verdict": "abstain", "reason": "source-digest-mismatch"}
    provenance = ("id", "revision", "speaker", "spokenAt")
    if any(not isinstance(source.get(field), str) or not source[field].strip() for field in provenance):
        return {"verdict": "abstain", "reason": "source-provenance-incomplete"}
    text, start, end = (source.get(field) for field in ("text", "start", "end"))
    if not isinstance(text, str) or type(start) is not int or type(end) is not int or not (0 <= start < end <= len(text)):
        return {"verdict": "abstain", "reason": "source-span-unavailable"}
    quote = text[start:end]
    if not quote.strip():
        return {"verdict": "abstain", "reason": "source-span-unavailable"}
    qualifier = source.get("qualifier")
    if "qualifier" not in source or (qualifier is not None and (
        not isinstance(qualifier, str) or not qualifier.strip() or qualifier not in quote
    )):
        return {"verdict": "abstain", "reason": "source-qualifier-unavailable"}

    try:
        spoken_at = _timestamp(source["spokenAt"])
    except (ValueError, OverflowError):
        return {"verdict": "abstain", "reason": "source-time-unavailable"}
    try:
        claimed_at = _timestamp(claim.get("spokenAt"))
    except (ValueError, OverflowError):
        claimed_at = None

    matches = {
        "revision": claim.get("revision") == source["revision"],
        "speaker": claim.get("speaker") == source["speaker"],
        "spokenAt": claimed_at == spoken_at,
        "span": type(claim.get("start")) is int and type(claim.get("end")) is int
        and (claim["start"], claim["end"]) == (start, end),
        "quote": claim.get("quote") == quote,
        "qualifier": "qualifier" in claim and claim["qualifier"] == qualifier,
    }
    mismatches = [field for field, matched in matches.items() if not matched]
    return {"verdict": "unsupported" if mismatches else "supported", "mismatches": mismatches}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", type=Path)
    checks = {
        "release": lambda receipt: {"stage": release_stage(receipt)},
        "ci-timing": ci_timing,
        "historical-replay": eligible_history,
        "attribution": exact_attribution,
    }
    parser.add_argument("--kind", choices=checks, default="release")
    args = parser.parse_args()
    evidence = json.loads(args.receipt.read_text(encoding="utf-8"))
    if not isinstance(evidence, dict):
        parser.error("Expected a single evidence receipt object.")
    try:
        result = checks[args.kind](evidence)
    except ValueError as error:
        parser.error(str(error))
    print(json.dumps(result))


if __name__ == "__main__":
    main()

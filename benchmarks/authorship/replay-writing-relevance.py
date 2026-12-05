#!/usr/bin/env python3
"""Replay fictional writing briefs on the installed local Ollama model."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
from http.client import HTTPConnection
from runpy import run_path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent
DESK = run_path(str(ROOT / "writing-desk.py"))
MODEL = "qwen2.5:3b"
OPTIONS = {"temperature": 0, "seed": 42, "num_predict": 200}


def local_request(route, payload=None):
    connection = HTTPConnection("127.0.0.1", 11434, timeout=90)
    try:
        method = "GET" if payload is None else "POST"
        body = None if payload is None else json.dumps(payload)
        connection.request(method, route, body, {"Content-Type": "application/json"})
        with connection.getresponse() as response:
            if response.status != 200:
                raise RuntimeError(f"Ollama {route} returned HTTP {response.status}")
            return json.load(response)
    finally:
        connection.close()


def writing_brief(case, notes):
    return DESK["plan"](SimpleNamespace(
        profile=case["format"], project="App Composer writing exercise",
        reader=case["reader"], outcome=case["outcome"], length="up to 85 words",
        destination=None, evidence=notes, mode="source-led", public=False,
    ))


def draft(model, system, prompt, **parameters):
    return local_request("/api/generate", {
        "model": model, "stream": False, "options": OPTIONS,
        "system": system, "prompt": prompt, **parameters,
    })


def shortlist(model, case, notes):
    system, prompt = DESK["evidence_selection"](case["reader"], case["outcome"], notes)
    schema = {
        "type": "object", "required": ["keep"],
        "properties": {"keep": {"type": "array", "items": {"type": "integer"}}},
    }
    result = draft(model, system, prompt, format=schema)
    try:
        picked = json.loads(result["response"])["keep"]
        if (
            result.get("done_reason") == "stop" and isinstance(picked, list) and picked
            and all(type(i) is int and 1 <= i <= len(notes) for i in picked)
        ):
            return sorted(set(picked))
    except (ValueError, TypeError, KeyError):
        pass
    return []


def replay(case, model):
    results = {}
    for condition, notes in (
        ("clean", case["notes"]),
        ("noisy", [case["notes"][0], case["distractor"], *case["notes"][1:]]),
    ):
        all_notes = list(range(1, len(notes) + 1))
        arms = [
            ("baseline", all_notes),
            ("compact", all_notes),
            ("shortlisted", shortlist(model, case, notes)),
        ]
        if condition == "noisy":
            # The fixture author knows which note was injected.
            arms.append(("checked", [i for i in all_notes if i != 2]))
        for method, picked in arms:
            selected = [notes[i - 1] for i in picked]
            if method == "baseline":
                baseline = writing_brief(case, selected)
                baseline["length"] = "At most 85 words"
                del baseline["drafting_focus"]
                prompt = DESK["markdown"](baseline)
                system = "Draft the requested reader-facing copy. Use the supplied brief. Return only the finished copy."
            else:
                system, prompt = DESK["selected_draft"](
                    writing_brief(case, selected), selected,
                )
            result = draft(model, system, prompt) if picked else {}
            copy = result.get("response", "").strip()
            results[f"{condition}_{method}"] = {
                "draft": copy, "prompt_sha256": sha256(prompt.encode()).hexdigest(),
                "complete": result.get("done_reason") == "stop" and bool(copy),
                "kept_notes": picked,
                "missing": [pattern for pattern in case["retain"] if not re.search(pattern, copy, re.I)],
                "distractor_used": bool(re.search(case["omit"], copy, re.I)),
            }
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="new JSON receipt to write")
    parser.add_argument("--model", default=MODEL, help="model already installed in local Ollama")
    args = parser.parse_args()
    if args.output.exists():
        parser.error("choose a new receipt path")
    cases = (ROOT / "writing-relevance-cases.json").read_bytes()
    installed = {item["name"]: item["digest"] for item in local_request("/api/tags")["models"]}
    if args.model not in installed:
        parser.error("model is not installed in Ollama")
    receipt = {
        "model": args.model, "digest": installed[args.model], "options": OPTIONS,
        "ollama": local_request("/api/version")["version"],
        "fixtures_sha256": sha256(cases).hexdigest(),
        "results": {},
    }
    for case in json.loads(cases):
        receipt["results"][case["id"]] = replay(case, args.model)
        print(f"Completed {case['id']}", flush=True)
    with args.output.open("x") as output:
        json.dump(receipt, output, ensure_ascii=False, indent=2)
        output.write("\n")


if __name__ == "__main__":
    main()

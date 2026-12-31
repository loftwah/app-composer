"""Reopen the sealed register experiment offline. Only aggregate scores leave scratch."""
import importlib.util
import json
import os
from pathlib import Path
import sys
import tempfile
import time

from routing_audit import audit, require
from storage_preflight import Estimate, HeavyRunLock, Recorder, preflight, sha256_file, free_bytes, GIB, tree_bytes

REVISION = "422de227b90002f443a21a58b1087f6ee7632731"
WEIGHTS = "989e3ef746b41999ca096055a60c87057b8e842824253391bc0d9ed8dfc6936e"


def controls():
    for question, expected, distractor in [
        ("What is 2 + 3?", "5", "7"), ("What is 12 - 4?", "8", "6"),
        ("What is 3 times 5?", "15", "20"), ("What is half of 10?", "5", "4"),
        ("Which animal barks?", "dog", "cat"), ("Which is a fruit?", "apple", "table"),
        ("Which is a colour?", "blue", "paper"), ("Which is a number?", "nine", "door"),
        ("Which is larger?", "90", "9"), ("Which is smaller?", "2", "10"),
        ("Which comes first alphabetically?", "a", "z"), ("Which is longer?", "stone", "it"),
    ]:
        for label, a, b in (("A", expected, distractor), ("B", distractor, expected)):
            prompt = f"{question} A = {a}. B = {b}. Output only A or B."
            yield label, [{"role": "user", "content": prompt}]


def checked(root, manifest, name):
    path = root / name
    require(path.resolve(strict=True) == path and path.is_file())
    require(sha256_file(path) == manifest["artifacts"][name]["sha256"])
    return path


def replay(source, scratch):
    audit(source)
    manifest = json.loads((source / "run-manifest.json").read_text())
    record = json.loads(checked(source, manifest, "foundation.json").read_text())
    foundation = Path(record["localModel"]).resolve(strict=True)
    require(record["revision"] == foundation.name == REVISION)
    require(sha256_file(foundation / "model.safetensors") == WEIGHTS)
    for name in ("evaluation2-genuine-holdout.jsonl", "evaluation2-holdout-manifest.json",
                 "genuine-train.jsonl", "genuine-validation.jsonl", "novel-register-tasks.jsonl",
                 "student-training.json"):
        (scratch / name).symlink_to(checked(source, manifest, name))
    for arm in ("genuine", "synthetic", "mixed"):
        for file in ("adapter_config.json", "adapters.safetensors"):
            name = f"student-{arm}/adapter/{file}"
            (scratch / name).parent.mkdir(parents=True, exist_ok=True)
            (scratch / name).symlink_to(checked(source, manifest, name))
    spec = importlib.util.spec_from_file_location("student", Path(__file__).with_name("factory-student.py"))
    student = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(student)
    import mlx.core as mx
    from mlx_lm import load
    # MLX defaults to a cache near the size of physical memory on this Mac.
    mx.set_cache_limit(128 << 20)
    mx.set_memory_limit(2 * GIB)
    predict = student.predictions

    def guarded(model, tokenizer, inputs):
        results = []
        for first in range(0, len(inputs), 12):
            require(free_bytes() >= 41 * GIB)
            results.extend(predict(model, tokenizer, inputs[first:first + 12]))
        return results

    student.predictions = guarded
    started = time.monotonic()
    student.evaluate(scratch, foundation, "evaluation2", True)
    results = json.loads((scratch / "student-eval-evaluation2.json").read_text())
    original = json.loads((source / "student-eval-evaluation2.json").read_text())
    require(results["metrics"] == original["metrics"])
    name = "student-predictions-evaluation2.jsonl"
    old, new = [student.read_rows(folder / name) for folder in (source, scratch)]
    require(len(old) == len(new) == 144)
    for before, after in zip(old, new):
        require(before["id"] == after["id"] and before["label"] == after["label"])
        for arm in original["thresholds"]:
            require((before["predictions"][arm]["A"] >= original["thresholds"][arm]) ==
                    (after["predictions"][arm]["A"] >= results["thresholds"][arm]))
    labels, prompts = zip(*controls())
    scores = {}
    baseline = None
    for arm in ("base", *student.ARMS):
        options = {} if arm == "base" else {"adapter_path": str(scratch / f"student-{arm}/adapter")}
        model, tokenizer = load(str(foundation), **options)
        pairs = student.predictions(model, tokenizer, list(prompts))
        require(len(pairs) == len(labels))
        choices = ["A" if a >= b else "B" for a, b in pairs]
        hits = [choice == label for choice, label in zip(choices, labels)]
        if baseline is None:
            baseline = hits
        scores[arm] = {"correct": sum(hits), "firstPosition": choices.count("A"),
                       "regressions": sum(old and not new for old, new in zip(baseline, hits)),
                       "fixes": sum(new and not old for old, new in zip(baseline, hits))}
        del model, tokenizer
    return {"reproduced": results["metrics"], "controlsOf24": scores,
            "peakMlxBytes": mx.get_peak_memory(), "seconds": round(time.monotonic() - started, 2)}


def main(folder, run_id):
    os.umask(0o077)
    os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1")
    source = Path(folder).resolve(strict=True)
    require(source.parent.stat().st_mode & 0o077 == 0 and run_id.isalnum())
    target = source.parent / run_id
    with HeavyRunLock(run_id=run_id):
        require(preflight(source.parent, Estimate(scratch=1 << 30, retained=1 << 20),
                          retained_before=tree_bytes(source.parent))["decision"] == "proceed")
        target.mkdir(mode=0o700)
        with Recorder(target, run_id) as recorder:
            with tempfile.TemporaryDirectory(dir=target) as tmp:
                report = replay(source, Path(tmp))
                recorder.checkpoint("inference")
            (target / "scores.json").write_text(json.dumps(report, indent=2))
            recorder.checkpoint("scores")
            print(json.dumps(report["controlsOf24"]))


if __name__ == "__main__":
    main(*sys.argv[1:])

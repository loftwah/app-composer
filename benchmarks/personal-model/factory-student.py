#!/usr/bin/env python3
"""Train and compare local register-routing adapters on frozen data splits."""
import argparse
from collections import Counter
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

ARMS = ("genuine", "synthetic", "mixed")
OUTCOMES = ("A", "B")
INSTRUCTION = ("Route the following short text. A = standalone post for a general audience. "
               "B = a reply continuing a conversation. Output only A or B.")
# Test items written for this experiment. The label is the specified intended use
# of the text, which is not always unambiguously inferable from words alone.
NOVEL = [
    ("A", "The migration worked once we stopped treating the CSV as a backup. Restore one row on a clean machine before handing it over."),
    ("B", "Yeah, the timeout is in the runner. I would check the job start date first because the build might not have started."),
    ("A", "The first playable version had one track, one button and no settings. It got more useful feedback than our full mockup."),
    ("B", "That colour works on the cover. I'd keep it and redo the lettering so the title reads at thumbnail size."),
    ("A", "Built a small tool that compares two poster drafts at phone size. The winning headline is the one you can read at a glance."),
    ("B", "Could work, but the link still goes to the public screen after approval. Try it in the same session before changing the route."),
    ("A", "Found a good interview exercise: show an alert, make the candidate pick a first check, and see if they can explain what it would rule out."),
    ("B", "No, the score only tells us the words matched. It can't tell us if the check would fail on the old build."),
    ("A", "A playlist and a release package are different things. Put the masters, versions and credits in one folder somebody else can restore."),
    ("B", "I'd keep the shorter cut for a trailer. The album version needs the second verse and the outro to land."),
    ("A", "A good bug report starts with something someone can try. Tell me which button, what you clicked and what changed."),
    ("B", "Fair call. I assumed the preview had saved the change. Your screenshot explains why the download still had the old title."),
    ("A", "The demo is three clicks now. Upload a fictional note, edit the title, and reopen the downloaded file while offline."),
    ("B", "Yep, I want to try that. Can we keep the current arrangement and change just the last sixteen bars?"),
    ("A", "Today's lesson: if a toolkit can tell you how to ship a change, make it show the exact command on the real project."),
    ("B", "You were right about the queue. I was timing the compile and wondering why the whole job felt slow."),
    ("A", "Keep an old build around for comparison, especially when the new design rearranges buttons people already know."),
    ("B", "The old post still works as a story. Give the result its actual date because the same feature has changed since then."),
    ("A", "One release checklist now fits in a single terminal window. It starts with the public action a reader can try."),
    ("B", "Do that one next. We already have enough captures, and another direction won't tell us whether the first action is obvious."),
    ("A", "Our test fixture said simulated, and the post lost the word. Keep the qualifier with the result that depends on it."),
    ("B", "I get why you used a bar chart. Can we move the actual figure into the first line rather than making people open another tab?"),
    ("A", "A tiny video test: can the viewer see what changed before the narrator tells them? If the answer is yes, the cut works."),
    ("B", "Thanks, this version keeps the joke. The second line feels a bit too polished for the rest of it."),
]


def digest(value):
    return sha256(value.encode()).hexdigest()


def read_rows(path):
    return [json.loads(line) for line in path.read_text().splitlines() if line]


def write(path, value):
    with path.open("x", encoding="utf-8") as stream:
        stream.write(json.dumps(value, indent=2, ensure_ascii=False) + "\n")


def save_rows(path, rows):
    with path.open("x", encoding="utf-8") as stream:
        for row in rows:
            stream.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")


def choose_messages(text, example_context=""):
    return [{"role": "user", "content": INSTRUCTION + "\n" + example_context + "\nText: " + text}]


def chat_row(row):
    return {"messages": choose_messages(row["text"]) + [{"role": "assistant", "content": row["label"]}]}


def training_sets(directory, cap):
    real = read_rows(directory / "genuine-train.jsonl")
    synth = [row for file in sorted(directory.glob("*-accepted.jsonl")) if not file.name.startswith("pilot-")
             for row in read_rows(file)]
    assert all(row["status"] == "synthetic" and row["ownerChoice"] is None for row in synth)
    buckets = {mode: {label: sorted((r for r in rows if r["label"] == label),
               key=lambda r: digest("student-1:" + r["id"])) for label in OUTCOMES}
               for mode, rows in (("genuine", real), ("synthetic", synth))}
    n = min(cap, *(len(buckets[mode][label]) for mode in buckets for label in OUTCOMES))
    n -= n % 2
    if n < 6:
        raise ValueError("Need at least six accepted synthetic rows per class")
    return {mode: buckets[mode]["A"][:n] + buckets[mode]["B"][:n] for mode in ("genuine", "synthetic")} | {
        "mixed": [row for label in OUTCOMES for mode in ("genuine", "synthetic") for row in buckets[mode][label][:n//2]]
    }


def train(directory, foundation, iterations, cap):
    sets = training_sets(directory, cap)
    valid = read_rows(directory / "genuine-validation.jsonl")
    selection = {}
    config = dict(learningRate=0.0004, layers=8, steps=iterations, batchSize=4, seed=43)
    for name, rows in sets.items():
        arm = directory / ("student-" + name)
        arm.mkdir(mode=0o700)
        files = arm / "data"
        files.mkdir(mode=0o700)
        save_rows(files / "train.jsonl", map(chat_row, rows))
        save_rows(files / "valid.jsonl", map(chat_row, valid))
        selection[name] = {"rows": len(rows), "labels": dict(Counter(r["label"] for r in rows)),
                           "statuses": dict(Counter(r.get("status", "genuine") for r in rows)),
                           "ids": [r["id"] for r in rows]}
        command = [sys.executable, "-m", "mlx_lm", "lora", "--model", str(foundation),
            "--train", "--mask-prompt", "--data", str(files), "--adapter-path", str(arm / "adapter"),
            "--iters", str(iterations), "--num-layers", "8", "--batch-size", "4", "--max-seq-length", "256",
            "--val-batches", "8", "--steps-per-eval", str(iterations), "--steps-per-report", "20",
            "--save-every", str(iterations), "--seed", "43", "--learning-rate", "4e-4"]
        start = time.monotonic()
        with (arm / "training.log").open("x") as stream:
            subprocess.run(command, stdout=stream, stderr=subprocess.STDOUT, check=True)
        selection[name]["wallSeconds"] = round(time.monotonic() - start, 2)
        assert (arm / "adapter" / "adapters.safetensors").is_file()
        print(f"{name}: trained on {len(rows)} examples in {selection[name]['wallSeconds']} seconds", flush=True)
    write(directory / "student-training.json", {"config": config, "arms": selection,
        "basis": "same base weights, sample count and updates; mask source prompt in loss; earlier genuine validation only"})


def words(text):
    return set(re.findall(r"\b[a-z][a-z']+\b", text.lower()))


def nearest(text, training):
    query = words(text)
    choices = []
    for label in OUTCOMES:
        options = [(len(query & tokens) / max(1, len(query | tokens)), row) for tokens, row in training
                   if row["label"] == label]
        choices.append(max(options, key=lambda item: (item[0], item[1]["id"]))[1])
    return "".join(f"Earlier labelled excerpt ({row['label']}): {row['text']}\n" for row in choices)


def predictions(model, tokenizer, prompts):
    import mlx.core as mx
    labels = [tokenizer.encode(label, add_special_tokens=False) for label in OUTCOMES]
    assert all(len(tokens) == 1 for tokens in labels), labels
    token_ids = [label[0] for label in labels]
    out = []
    for start in range(0, len(prompts), 12):
        items = prompts[start:start+12]
        encoded = [tokenizer.apply_chat_template(item, add_generation_prompt=True, tokenize=True) for item in items]
        width = max(map(len, encoded))
        batch = [seq + [tokenizer.eos_token_id] * (width - len(seq)) for seq in encoded]
        logits = model(mx.array(batch))
        selected = logits[mx.arange(len(batch)), mx.array([len(seq)-1 for seq in encoded])]
        scores = mx.softmax(selected[:, mx.array(token_ids)].astype(mx.float32), axis=1).tolist()
        out.extend(scores)
    return out


def calibrated_threshold(probabilities, labels):
    points = sorted({0.0, 1.0, *[pair[0] for pair in probabilities]})
    cuts = [(left + right)/2 for left, right in zip(points, points[1:])] + [0.5]
    def accuracy(cut):
        return sum((("A" if probs[0] >= cut else "B") == label) for probs, label in zip(probabilities, labels))
    return max(cuts, key=lambda cut: (accuracy(cut), -abs(cut-.5)))


def evaluate(directory, foundation, tag, calibrate):
    from mlx_lm import load
    path = directory / f"{tag}-genuine-holdout.jsonl"
    seal = json.loads((directory / f"{tag}-holdout-manifest.json").read_text())
    if digest(path.read_text()) != seal["sha256"]:
        raise ValueError("Evaluation holdout differs from the sealed content")
    holdout = read_rows(path)
    newer = [{"id": f"new-{i+1:02}", "label": label, "text": text} for i, (label, text) in enumerate(NOVEL)]
    novel_path = directory / "novel-register-tasks.jsonl"
    if novel_path.exists():
        if read_rows(novel_path) != newer:
            raise ValueError("Novel tasks differ from the existing evaluation input")
    else:
        save_rows(novel_path, newer)
    training = {row["id"]: row for row in read_rows(directory / "genuine-train.jsonl")}
    fit = json.loads((directory / "student-training.json").read_text())
    allowed = set(fit["arms"]["genuine"]["ids"])
    retrieval = [(words(row["text"]), row) for id, row in training.items() if id in allowed]
    validation = read_rows(directory / "genuine-validation.jsonl") if calibrate else []
    test = holdout + newer
    inputs = validation + test
    plain = [choose_messages(row["text"]) for row in inputs]
    retrieved = [choose_messages(row["text"], nearest(row["text"], retrieval)) for row in inputs]
    scores = {}
    for name in ("base", *ARMS):
        options = {} if name == "base" else {"adapter_path": str(directory / ("student-" + name) / "adapter")}
        model, tokenizer = load(str(foundation), **options)
        scores[name] = predictions(model, tokenizer, plain)
        if name == "genuine":
            scores["retrieval_assisted"] = predictions(model, tokenizer, retrieved)
        del model, tokenizer
        print(f"Evaluated {name}: {len(inputs)} texts", flush=True)
    thresholds = {arm: calibrated_threshold(vals[:len(validation)], [r["label"] for r in validation])
                  if calibrate else .5 for arm, vals in scores.items()}
    scores = {arm: vals[len(validation):] for arm, vals in scores.items()}
    metrics = {}
    outcomes = []
    queue = []
    for i, row in enumerate(test):
        split = "genuine_holdout" if i < len(holdout) else "novel"
        report = {"id": row["id"], "label": row["label"], "split": split,
                  "predictions": {key: dict(zip(OUTCOMES, values[i])) for key, values in scores.items()}}
        outcomes.append(report)
        votes = {}
        for mode, probs in scores.items():
            pred = "A" if probs[i][0] >= thresholds[mode] else "B"
            votes[mode] = pred
            item = metrics.setdefault(mode, {}).setdefault(split, {"n": 0, "correct": 0, "byLabel": {}})
            item["n"] += 1
            item["correct"] += pred == row["label"]
            label_stats = item["byLabel"].setdefault(row["label"], {"n": 0, "correct": 0})
            label_stats["n"] += 1
            label_stats["correct"] += pred == row["label"]
        focused = [votes[mode] for mode in ("genuine", "synthetic", "mixed", "retrieval_assisted")]
        if split == "novel" and len(set(focused)) > 1:
            span = max(probs[i][0] for probs in scores.values()) - min(probs[i][0] for probs in scores.values())
            queue.append({"id": row["id"], "votes": votes, "disagreement": span, "text": row["text"],
                          "task": "Is this better used as a standalone post, a reply, or either?",
                          "ownerAnswer": None, "impact": "Can change which register adapter is selected"})
    suffix = "" if tag == "evaluation" else "-" + tag
    save_rows(directory / f"student-predictions{suffix}.jsonl", outcomes)
    save_rows(directory / f"routing-active-learning{suffix}.jsonl", sorted(queue, key=lambda row: -row["disagreement"])[:5])
    write(directory / f"student-eval{suffix}.json", {"metrics": metrics, "thresholds": thresholds,
             "calibration": "class cutoff selected using only balanced validation labels" if calibrate else "fixed 0.5",
             "activeLearningCount": min(5,len(queue)),
             "retrieval": "same genuine adapter plus one nearest matched-size training example per label",
             "holdout": "owner-channel X metadata routing; no claim of authorship or owner taste",
             "novel": "fictional texts written for held-out intended-register evaluation"})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("action", choices=("train", "evaluate"))
    parser.add_argument("--iterations", type=int, default=80)
    parser.add_argument("--per-label", type=int, default=60)
    parser.add_argument("--tag", default="evaluation")
    parser.add_argument("--calibrate", action="store_true")
    args = parser.parse_args()
    os.umask(0o077)
    if not re.fullmatch(r"evaluation[a-z0-9-]{0,40}", args.tag):
        parser.error("Choose an evaluation tag")
    os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", WANDB_DISABLED="true")
    directory = args.directory.resolve(strict=True)
    if directory.stat().st_mode & 0o077 or any((p / ".git").exists() for p in (directory, *directory.parents)):
        parser.error("Use an owner-only directory outside a version-controlled checkout")
    record = json.loads((directory / "foundation.json").read_text())
    foundation = Path(record["localModel"]).resolve(strict=True)
    if not (foundation / "config.json").is_file():
        parser.error("Foundation must be an existing local model")
    if args.action == "train":
        train(directory, foundation, args.iterations, args.per_label)
    else:
        evaluate(directory, foundation, args.tag, args.calibrate)


if __name__ == "__main__":
    main()

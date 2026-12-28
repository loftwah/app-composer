"""Offline development run. No arguments from the network and no human data."""
import hashlib
import json
import os
from pathlib import Path
import random
import sys
import time

os.environ["HF_HUB_OFFLINE"] = "1"
import mlx.core as mx
from mlx_lm import load, stream_generate
from mlx_lm.sample_utils import make_sampler
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

root = Path(__file__).parent
protocol = (root / "protocol.json").read_bytes()
p = json.loads(protocol)
generator, grader, embedding = map(Path, sys.argv[1:])
start = time.monotonic()


def digest(file):
    with file.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


for file, sha in [
    (generator / "model.safetensors", "343dc673f7c45f829ff2a725ff9cf4151209ac52fae921dd5467e3e1b1a2fd22"),
    (grader / "model.safetensors", "989e3ef746b41999ca096055a60c87057b8e842824253391bc0d9ed8dfc6936e"),
    (embedding / "model.onnx", "9bc579acdba21c253c62a9bf866891355a63ffa3442b52c8a37d75b2ccb91848"),
    (embedding / "tokenizer.json", "d241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66"),
]:
    if digest(file) != sha:
        raise ValueError("Unexpected input " + file.name)

author, judge = load(str(generator)), load(str(grader))
bert = ort.InferenceSession(str(embedding / "model.onnx"), providers=["CPUExecutionProvider"])
tokenizer = Tokenizer.from_file(str(embedding / "tokenizer.json"))


def embed(s):
    seq = tokenizer.encode(s)
    row = lambda xs: np.array([xs], dtype=np.int64)
    x = bert.run(None, dict(input_ids=row(seq.ids), attention_mask=row(seq.attention_mask),
                            token_type_ids=row(seq.type_ids)))[0][0, 0].astype(float)
    return x / np.linalg.norm(x)


def prompt(t, s):
    return t.apply_chat_template([{"role": "user", "content": s}], add_generation_prompt=True, tokenize=True)


def rate(pair, text):
    model, t = pair
    ids = prompt(t, text)
    digits = [t.encode(str(x), add_special_tokens=False) for x in range(1, 6)]
    if not all(len(d) == 1 for d in digits):
        raise ValueError("Not a one-token scale")
    logits = model(mx.array([ids]))[0, -1].astype(mx.float32)
    selected = mx.array([d[0] for d in digits])
    return dict(tokens=len(ids), mass=float(mx.softmax(logits)[selected].sum()),
                pmf=mx.softmax(logits[selected]).tolist())


anchors = np.array([[embed(s) for s in group] for group in p["anchors"]])
cells = [(k, j, c, "base") for k in p["concepts"] for j in range(5) for c in range(3)]
random.Random(p["seed"]).shuffle(cells)
cases = []
for repeat in range(2):
    order = (cells if not repeat else cells[::-1]) + [(k, 0, 0, v) for k in p["concepts"] for v in p["controls"]]
    for k, j, c, control in order:
        context = "" if control == "anonymous" else p["jobs"][j] + " " + p["contexts"][c]
        card = p["concepts"][k]
        if control not in ("base", "anonymous"):
            card += " " + p["controls"][control]
        state = (context + "\n" + card).strip()
        before = time.monotonic()
        mx.random.seed(p["seed"] + len(cases))
        direct = rate(author, state + "\n" + p["direct"] + " " + p["scale"])
        ids = prompt(author[1], state + "\n" + p["reaction"])
        output = list(stream_generate(*author, prompt=ids, max_tokens=36, sampler=make_sampler(temp=0.7)))
        text = "".join(part.text for part in output).strip()
        second = rate(judge, text + "\n" + p["judgePrompt"] + " " + p["scale"]) if text else None
        cosines = (anchors @ embed(text)).tolist() if text else None
        cases.append(dict(card=k, job=j, context=c, control=control, repeat=repeat, direct=direct,
                          reaction=text, input=len(ids), generated=output[-1].generation_tokens,
                          finish=output[-1].finish_reason, judge=second, cosine=cosines,
                          ms=round(1000 * (time.monotonic() - before), 2)))
        if len(cases) % 10 == 0:
            print(len(cases), file=sys.stderr, flush=True)
print(json.dumps(dict(protocol=hashlib.sha256(protocol).hexdigest(), rows=cases,
                      seconds=round(time.monotonic() - start, 3)), allow_nan=False))

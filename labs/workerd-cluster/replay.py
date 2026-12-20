#!/usr/bin/env python3
"""Run an isolated workerd cluster against a disposable loopback S3 store."""
import concurrent.futures
import contextlib
import gzip
import hashlib
import http.client
import json
import math
import os
from pathlib import Path
import platform
import secrets
import shutil
import signal
import socket
import statistics
import subprocess
import sys
import tempfile
import time
import journey

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
VERSION = "v1.20261217.1"
RELEASE = "https://github.com/cloudflare/workerd/releases/download"
PACKAGES = {
    ("Darwin", "arm64"): ("darwin-arm64", "bd10451c0a34f10db8588f47ac330e68b4333bb131b095a06117e730f11b7441"),
    ("Linux", "aarch64"): ("linux-arm64", "c216e78da8d7bcd61785d83ab0ba6e878e96f9d996d4639a10a1158c64d500a8"),
    ("Linux", "x86_64"): ("linux-64", "12fac0041fb75f73db5e0d31860ae27c328d6d9f39ae7be6894f64cad8c78ea8"),
}
S3_IMAGE = "docker.io/rustfs/rustfs@sha256:69bd3c4d8d79b74723bfd68c9fbd9085155d4d4b44a5a136d87502f3075cc68c"
BUCKET = "composer-portability"


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def run(*args, env=None, check=True, timeout=30):
    try:
        result = subprocess.run(args, env=env, timeout=timeout, capture_output=True, text=True)
    except subprocess.TimeoutExpired:
        raise RuntimeError(f"{args[0]} {args[1] if len(args) > 1 else ''} timed out") from None
    if check and result.returncode:
        raise RuntimeError(f"{args[0]} {args[1] if len(args) > 1 else ''} exited {result.returncode}: "
                           f"{result.stderr[-400:]}")
    return result


def ports(count):
    with contextlib.ExitStack() as stack:
        sockets = [stack.enter_context(socket.socket()) for _ in range(count)]
        for listener in sockets:
            listener.bind(("127.0.0.1", 0))
        return [listener.getsockname()[1] for listener in sockets]


TOKEN = secrets.token_hex(24)


def local_request(port, path, method="GET", timeout=3, body=None, authorised=True):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=timeout)
    try:
        connection.request(method, path, body, {"Authorization": "Bearer " + TOKEN} if authorised else {})
        response = connection.getresponse()
        return response.status, response.read()
    except (OSError, http.client.HTTPException):
        return 0, b""
    finally:
        connection.close()


def wait_for(check, reason, timeout=12):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if check():
            return
        time.sleep(0.35)
    raise RuntimeError(reason)


def request(port, path, method="GET"):
    status, body = local_request(port, path, method)
    require(status == 200, f"{method} {path} returned {status or 'no response'}")
    return json.loads(body)


def download(root, receipt):
    system = (platform.system(), platform.machine())
    require(system in PACKAGES, f"Unsupported probe host {system}")
    release_arch, checksum = PACKAGES[system]
    archive = root / "workerd.gz"
    binary = root / "workerd"
    run("curl", "-fsSL", "--max-time", "75", "-o", str(archive),
        f"{RELEASE}/{VERSION}/workerd-{release_arch}.gz", timeout=80)
    require(hashlib.sha256(archive.read_bytes()).hexdigest() == checksum,
            "workerd release archive checksum mismatch")
    with gzip.open(archive, "rb") as packed, binary.open("wb") as executable:
        shutil.copyfileobj(packed, executable)
    binary.chmod(0o700)
    receipt["runtime"] = {"tag": VERSION, "host": " ".join(system),
                          "archiveSha256": checksum,
                          "binaryVersion": run(str(binary), "--version").stdout.strip()}
    return str(binary)


def replay(root, receipt, stack):
    # The only cloud-style credentials here are generated for the throwaway container.
    env = {"PATH": os.environ["PATH"], "HOME": str(root)}
    binary = download(root, receipt)
    composer_config = REPO / "wrangler.jsonc"
    receipt["composerSource"] = {
        "commit": run("git", "-C", str(REPO), "rev-parse", "HEAD").stdout.strip(),
        "wranglerSha256": hashlib.sha256(composer_config.read_bytes()).hexdigest(),
    }
    config_copy = root / "wrangler.jsonc"
    shutil.copyfile(composer_config, config_copy)
    # Copy the configuration alone to check the parser without loading Composer code.
    rejected = run(binary, "serve", "--experimental", str(config_copy), env=env, check=False)
    diagnostic = next((line.strip() for line in rejected.stderr.splitlines()
                       if any(term in line.lower() for term in ("unsupported", "not supported", "unknown field"))), "")
    require(rejected.returncode != 0 and diagnostic,
            f"Expected an unsupported Composer configuration key: {rejected.stderr[:400]}")
    receipt["unchangedComposerConfig"] = diagnostic.replace(str(config_copy), "wrangler.jsonc").split(", expected", 1)[0]

    context = os.environ.get("DOCKER_CONTEXT")
    endpoint = os.environ.get("DOCKER_HOST") if not context else None
    if not endpoint:
        selected_context = (context,) if context else ()
        endpoint = run("docker", "context", "inspect", *selected_context, "--format",
                       "{{.Endpoints.docker.Host}}").stdout.strip()
    require(endpoint.startswith("unix://"), "Use a local Unix-socket Docker context")
    docker_env = {key: value for key, value in os.environ.items()
                  if key not in {"DOCKER_CONTEXT", "DOCKER_HOST"}}

    def docker(*args, timeout=30):
        return run("docker", "--host", endpoint, *args, env=docker_env, timeout=timeout)

    container = f"composer-workerd-probe-{secrets.token_hex(6)}"
    runtime_id = secrets.token_hex(12)
    access_key = f"fixture{runtime_id}"
    secret_key = secrets.token_hex(24)
    store_port, = ports(1)
    created = docker("create", "--name", container, "-p", f"127.0.0.1:{store_port}:9000",
        "-e", f"RUSTFS_ACCESS_KEY={access_key}", "-e", f"RUSTFS_SECRET_KEY={secret_key}",
        "-e", "RUSTFS_CONSOLE_ENABLE=false", S3_IMAGE, timeout=120).stdout.strip()

    def remove_store():
        docker("rm", "-fv", created)
        receipt["objectStoreRemoved"] = not docker(
            "ps", "-aq", "--filter", f"id={created}"
        ).stdout.strip()

    stack.callback(remove_store)
    docker("start", created)
    store_url = f"http://127.0.0.1:{store_port}"
    wait_for(lambda: local_request(store_port, "/health/ready")[0] == 200, "RustFS did not become healthy")
    env.update(AWS_ACCESS_KEY_ID=access_key, AWS_SECRET_ACCESS_KEY=secret_key,
               AWS_REGION="us-east-1", AWS_ENDPOINT_URL=store_url, AWS_EC2_METADATA_DISABLED="true",
               AWS_REQUEST_CHECKSUM_CALCULATION="when_required",
               WORKERD_CLUSTER_BUCKET=f"s3://{BUCKET}", WORKERD_CLUSTER_KEY=secrets.token_hex(32))
    run("aws", "--endpoint-url", store_url, "s3api", "create-bucket", "--bucket", BUCKET,
        env=env)
    receipt["objectStore"] = {
        "image": S3_IMAGE,
        "containerImageId": docker("inspect", "--format", "{{.Image}}", created).stdout.strip(),
    }

    config = root / "probe.json"
    shutil.copyfile(HERE / "wrangler.json", config)
    compiler = os.environ.get("ESBUILD", "esbuild")
    receipt["compiler"] = run(compiler, "--version").stdout.strip()
    run(compiler, str(HERE / "journey.mjs"), "--bundle", "--format=esm", "--external:cloudflare:workers",
        "--outfile=" + str(root / "worker.mjs"))
    bundle = root / "worker.mjs"
    bundle.write_text("const LAB_TOKEN=" + json.dumps(TOKEN) + ";\n" + bundle.read_text())

    def stop(proc, sig=signal.SIGKILL):
        if proc.poll() is None:
            proc.send_signal(sig)
        proc.wait(timeout=10)

    def node(label):
        app, peer = ports(2)
        log_path = root / f"{label}.log"
        with log_path.open("wb") as log:
            proc = subprocess.Popen(
                [binary, "serve", "--experimental", str(config),
                 "--data-dir", str(root / label), "--cluster-addr", f"127.0.0.1:{peer}",
                 "-s", f"http=127.0.0.1:{app}"], env=env, cwd=root,
                stdout=log, stderr=subprocess.STDOUT,
            )
        stack.callback(stop, proc)
        try:
            wait_for(lambda: local_request(peer, "/ready")[0] == 200,
                     f"workerd node {label} did not become ready")
        except RuntimeError as err:
            raise RuntimeError(f"{err}: {log_path.read_text()[-1400:]}") from err
        return proc, app

    leader, first = node("first")
    initial = request(first, "/step/initial", "POST")
    require(initial == ["initial"], "Initial write failed")
    standby, second = node("second")
    require(request(second, "/state") == initial, "Second node read a different job")
    receipt["routing"] = "write on first node visible through second"

    receipt["local"] = journey.sample(lambda path: request(first, path))
    if os.environ.get("COMPARE_PUBLIC") == "1":
        receipt["managed"] = journey.managed()
        require(receipt["managed"]["sha256"] == receipt["local"]["sha256"], "Public mismatch")
    require(local_request(first, "/review/export", authorised=False)[0] == 403, "Anonymous read")
    ids = sorted(item["id"] for item in request(second, journey.ROUTE)["items"])
    require(request(first, "/review/collect", "POST") == ids, "Review queue mismatch")
    backup = request(second, "/review/export")
    require(backup == {"schema": 1, "ids": ids}, "Export mismatch")
    require(local_request(first, "/review/import", "POST", body=b'{}')[0] == 422, "Invalid import")
    require(request(second, "/review/recovered") == [], "Invalid import changed queue")
    for port in [first, second]:
        status, data = local_request(port, "/review/import", "POST", body=json.dumps(backup))
        require(status == 200 and json.loads(data) == ids, "Import or retry failed")
    receipt["review"] = {"anonymous": 403, "invalidImport": 422, "repeatedImportRows": len(ids)}
    receipt["nodeRssKiB"] = [int(run("ps", "-o", "rss=", "-p", str(proc.pid)).stdout)
                             for proc in [leader, standby]]

    def write(index):
        started = time.monotonic()
        operation = f"step-{index:02}"
        response = request((first, second)[index % 2], f"/step/{operation}", "POST")
        require(operation in response, f"Missing acknowledged write {operation}")
        return (time.monotonic() - started) * 1000

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        timings = sorted(pool.map(write, range(16)))
    expected = initial + [f"step-{index:02}" for index in range(16)]
    require(request(first, "/state") == expected, "Concurrent operations were lost or duplicated")
    receipt["concurrentWrites"] = {"acknowledged": len(timings), "clients": 8,
                                   "p50Ms": round(statistics.median(timings), 1),
                                   "p95Ms": round(timings[math.ceil(len(timings) * .95) - 1], 1)}

    require(request(first, "/alarm", "POST") == {"scheduled": True}, "Alarm was not scheduled")
    killed_at = time.monotonic()
    stop(leader)
    expected = ["alarm", *expected]
    last_seen = []

    def recovered():
        status, body = local_request(second, "/state", timeout=1)
        if status == 200:
            last_seen[:] = json.loads(body)
        return last_seen == expected

    wait_for(recovered, "Survivor did not recover all writes and the alarm", timeout=50)
    receipt["leaderKill"] = {"recoveredWrites": len(expected) - 1, "alarmEffects": 1,
                             "secondsToConfirmedRecovery": round(time.monotonic() - killed_at, 2)}

    docker("stop", "-t", "1", created)
    write_status, _ = local_request(second, "/step/interrupted", "POST", timeout=4)
    require(write_status < 200 or write_status >= 300, "Write acknowledged while storage was down")
    receipt["storageOutage"] = {"writeStatus": write_status or "no response"}
    docker("start", created)
    wait_for(lambda: local_request(store_port, "/health/ready")[0] == 200, "RustFS did not restart")
    stop(standby)
    _, restarted = node("fresh-disk")

    def from_bucket():
        status, body = local_request(restarted, "/state", timeout=1)
        return status == 200 and set(json.loads(body)) in (set(expected), {*expected, "interrupted"})

    wait_for(from_bucket, "Fresh node could not restore job from the bucket", timeout=45)
    require(request(restarted, "/review/recovered") == ids, "Backup missing after recovery")
    receipt["review"]["afterRestart"] = len(ids)
    before_retry = request(restarted, "/state")
    next_state = sorted([*expected, "interrupted"])
    require(request(restarted, "/step/interrupted", "POST") == next_state, "Retry lost job state")
    require(request(restarted, "/step/interrupted", "POST") == next_state, "Retry was duplicated")
    receipt["storageOutage"].update(visibleBeforeRetry="interrupted" in before_retry,
                                    priorEffectsRecovered=len(expected), finalEffects=len(next_state))


def main():
    started = time.monotonic()
    receipt = {"probeSha256": {name: hashlib.sha256((HERE / name).read_bytes()).hexdigest()
                               for name in ["replay.py", "journey.py", "journey.mjs", "worker.mjs", "wrangler.json"]}}
    with tempfile.TemporaryDirectory(prefix="composer-workerd-cluster-") as directory:
        root = Path(directory)
        try:
            with contextlib.ExitStack() as stack:
                replay(root, receipt, stack)
        except (RuntimeError, subprocess.SubprocessError, OSError, ValueError, http.client.HTTPException) as err:
            receipt["error"] = str(err)
    receipt["temporaryRootRemoved"] = not root.exists()
    receipt["elapsedSeconds"] = round(time.monotonic() - started, 2)
    print(json.dumps(receipt, indent=2))
    return int("error" in receipt or not receipt["temporaryRootRemoved"]
               or not receipt.get("objectStoreRemoved"))


if __name__ == "__main__":
    # A terminal interrupt still goes through the same resource teardown.
    signal.signal(signal.SIGINT, lambda *_: sys.exit(130))
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    sys.exit(main())

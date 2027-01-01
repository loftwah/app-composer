#!/bin/sh
# Run in a fresh staging directory, never in a checkout.
set -eu
umask 077
test "$#" = 1 || { echo "Pass a Dock Drop checkout." >&2; exit 2; }
test -z "$(ls -A)" || { echo "Choose an empty staging directory." >&2; exit 2; }
kernel=v0.3.0-261211-8c60aa6
app=65d7afb7f31f379f58278ecabbb01688ab8ec329
image=node@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
gh release download "$kernel" -R pithings/unkernel -p unkernel-up.wasm -p unkernel.tgz -p debian.erofs -p THIRD-PARTY.md
npm pack --ignore-scripts --silent @cloudflare/workerd-linux-arm64@1.20261217.1
mv cloudflare-workerd-linux-arm64-1.20261217.1.tgz workerd.tgz
shasum -a 256 -c <<'SUMS'
8171889657a74a951d824f1bc9ab8b0347b3f124aa313a3cf4f6acd64ec75a74  unkernel.tgz
00c447f7a6ff672b773d002b7e917982f436cf188a5a858f680d78798e084b69  unkernel-up.wasm
15c80aff5089bf6cbcd82964bcecafa1bea5086aa526170bcbd4974b947cdf78  debian.erofs
ff03718c3249ec41f46d8d1fc094100f101f51b638c98bbd4a2ec02609140a1d  workerd.tgz
SUMS
tar xzf unkernel.tgz
docker run --rm --platform linux/arm64 --network=none --read-only "$image" cat /usr/local/bin/node >node.arm64
docker run --rm --platform linux/arm64 --network=none --read-only "$image" tar czf - -C /usr/local/lib/node_modules npm >npm.tgz
git -C "$1" archive --format=tar "$app" public scripts/build.mjs scripts/deploy.mjs app.manifest.json package.json test >source.tar
mkdir native
tar xf source.tar -C native
(cd native && npm install --package-lock-only --ignore-scripts --no-audit --no-fund)

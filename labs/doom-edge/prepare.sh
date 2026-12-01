#!/bin/sh
set -eu
umask 077

case "${1:-}" in /*) workspace=$1;; *) echo "Pass a new absolute staging directory." >&2; exit 1;; esac
mkdir "$workspace"
source_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
mkdir -p "$workspace/input" "$workspace/kernel/vendor" "$workspace/game/assets"

kernel_tag=v0.3.0-261130-3ef745b
doom_revision=e257a09527062bfb986b6e5e0780839b6cbd5b71
alpine=alpine@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f
input="$workspace/input"
gh release download "$kernel_tag" -R pithings/unkernel -p 'unkernel-up.wasm' -p 'unkernel.tgz' -D "$input"
gh release download v0.13.0 -R freedoom/freedoom -p 'freedoom-0.13.0.zip' -D "$input"
(
  cd "$input"
  shasum -a 256 -c <<'HASHES'
75f169d894bc2b2c2c3415e760ff09132ac0a4fc0d598e9d16c3ec5d0683f0a1  unkernel-up.wasm
5c1c7de2663a6ef5a66ac527c8e5eb6cbc2b815f0f5d8d08a0f6275dab77ee90  unkernel.tgz
3f9b264f3e3ce503b4fb7f6bdcb1f419d93c7b546f4df3e874dd878db9688f59  freedoom-0.13.0.zip
HASHES
)
unzip -q "$input/freedoom-0.13.0.zip" -d "$input"
gzip -n -6 -c "$input/freedoom-0.13.0/freedoom1.wad" > "$workspace/game/assets/freedoom1.wad.gz"
cp "$input/freedoom-0.13.0"/COPYING.txt "$workspace/game/assets/freedoom-COPYING.txt"
cp "$input/freedoom-0.13.0"/CREDITS.txt "$workspace/game/assets/freedoom-CREDITS.txt"
cp "$input/freedoom-0.13.0"/CREDITS-MUSIC.txt "$workspace/game/assets/freedoom-CREDITS-MUSIC.txt"

tar -xzf "$input/unkernel.tgz" -C "$workspace/kernel/vendor" --strip-components=2 package/dist
node "$source_dir/kernel/adapt-host.mjs" "$workspace/kernel/vendor/web.mjs" "$workspace/kernel/jspi.wasm"
cp "$input/unkernel-up.wasm" "$workspace/kernel/"
cp "$input/unkernel-up.wasm" "$workspace/game/"
cp -R "$workspace/kernel/vendor" "$workspace/game/"
cp "$source_dir/kernel/worker.mjs" "$source_dir/kernel/wrangler.jsonc" "$workspace/kernel/"
cp "$source_dir/game/"*.mjs "$source_dir/game/"*.c "$source_dir/game/"*.sh "$source_dir/game/wrangler.jsonc" "$workspace/game/"
cp "$source_dir/game/client/"* "$workspace/game/assets/"

git init -q "$input/doomgeneric"
git -C "$input/doomgeneric" fetch -q --depth=1 https://github.com/ozkl/doomgeneric.git "$doom_revision"
git -C "$input/doomgeneric" checkout -q --detach FETCH_HEAD
docker run --rm --platform linux/arm64 -v "$input/doomgeneric/doomgeneric:/src:ro" \
  -v "$workspace/game:/build" "$alpine" sh -ec '
    apk add --no-progress build-base linux-headers >/dev/null
    cc --version | head -1
    /build/compile.sh /src /build/linux-display.c /build/assets/doom-arm64 -static -s
  '

if [ -n "${DOOM_WASI_CC:-}" ]; then
  wasi_cc=$DOOM_WASI_CC
elif [ "$(uname -s)-$(uname -m)" = Darwin-arm64 ]; then
  sdk=wasi-sdk-34.0-arm64-macos
  gh release download wasi-sdk-34 -R WebAssembly/wasi-sdk -p "$sdk.tar.gz" -D "$input"
  (cd "$input" && printf '%s  %s\n' 9c59398106b417f8f14913380fdf0097a8cc0ff4af9eb3ce0065a859e88d49e9 "$sdk.tar.gz" | shasum -a 256 -c)
  tar -xzf "$input/$sdk.tar.gz" -C "$input"
  wasi_cc="$input/$sdk/bin/clang"
else
  echo 'Set DOOM_WASI_CC to the WASI SDK 34.0 clang for this host.' >&2
  exit 1
fi
"$wasi_cc" --version | head -1
CC="$wasi_cc" "$source_dir/game/compile.sh" "$input/doomgeneric/doomgeneric" "$source_dir/game/direct-display.c" \
  "$workspace/game/doom-direct.wasm" -mexec-model=reactor -D_WASI_EMULATED_SIGNAL -lwasi-emulated-signal \
  -Wl,--wrap=fopen,--export=allocate_wad,--export=direct_start,--export=direct_tick,--export=direct_key,--export=direct_pixels,--max-memory=67108864 \
  -Wl,--strip-all
for app in kernel game; do
  node --input-type=module -e 'import fs from "node:fs";import crypto from "node:crypto";fs.writeFileSync(process.argv[1],"LAB_KEY="+crypto.randomBytes(32).toString("hex")+"\n",{mode:0o600,flag:"wx"})' "$workspace/$app/.dev.vars"
done
printf 'Staged probe and game in %s\n' "$workspace"

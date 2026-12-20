#!/bin/sh
# Run with the reviewed, isolated 0.1.5 command and a new, writable trial directory.
# No existing project or user-supplied video is accepted.
set -eu
engine=${1:?Supply a reviewed DenkoCut command with local speech recognition}
trial=${2:?Choose a new disposable directory within its sandbox}
test "$("$engine" --version)" = "denkocut 0.1.5"
mkdir -m 700 "$trial"
cd "$trial"
mkdir direct remote
ffmpeg -v error -f lavfi -i testsrc2=s=640x360:r=24:d=3 -f lavfi -i sine=frequency=680:duration=3 \
  -c:v libx264 -pix_fmt yuv420p -c:a aac direct/proof.mp4
cp direct/proof.mp4 remote/proof.mp4
"$engine" --json init direct >init.json
"$engine" --json analyze direct >analysis.json
jq -e '.result.proposals[0] | .id=="p1" and .operation.type=="set_clip_enabled" and .operation.enabled==false' analysis.json
render() {
  "$engine" --json export direct --target "$1" --captions none >"$1.json"
  jq -e '.result.checks.checks | length == 10 and all(.passed)' "$1.json"
}
render 16x9
render 9x16
cp direct/exports/direct-16x9.mp4 before.mp4
"$engine" --json apply direct p1
if "$engine" --json export direct --target 16x9 --captions none >conflict.json 2>&1; then
  echo 'Expected an empty edit after accepting the only omission' >&2
  exit 1
fi
grep -q 'nothing to render' conflict.json
"$engine" --json undo direct p1
render 16x9
cmp before.mp4 direct/exports/direct-16x9.mp4
"$engine" mcp >mcp.jsonl <<'JSONL'
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","clientInfo":{"name":"benchmark","version":"1"},"capabilities":{}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"init","arguments":{"folder":"remote"}}}
{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"analyze","arguments":{"project":"remote"}}}
{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"export","arguments":{"project":"remote","target":"9x16","captions":"none"}}}
JSONL
jq -es 'length==5 and (.[1].result.tools|length)==78 and all(.[2:][]; .result.isError==false)' mcp.jsonl
decoded() {
  ffmpeg -v error -i "$1" -map 0:v -map 0:a -f hash -hash SHA256 -
}
decoded direct/exports/direct-9x16.mp4 > direct.hash
decoded remote/exports/remote-9x16.mp4 > remote.hash
cmp direct.hash remote.hash
cmp direct/proof.mp4 remote/proof.mp4
cat direct.hash

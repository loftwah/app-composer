#!/bin/sh
set -eu
variant="$1"
case "$variant" in
  signal) set -- --format 16:9; dims= ;;
  ticket) set -- --format ticket; dims=-1920x1080 ;;
  portrait) set -- --format 9:16; dims=-1080x1920 ;;
  *) printf '%s\n' "Choose signal, ticket or portrait." >&2; exit 2 ;;
esac
: "${ANIMATE_RUNNER:?Path to pinned Animate tools/export.mjs}"
: "${ANIMATE_NODE:=node}"
mkdir -p outputs
/usr/bin/time -l "$ANIMATE_NODE" "$ANIMATE_RUNNER" "$PWD" --workers 2 --no-audio "$@" > "outputs/$variant.log" 2>&1
ffmpeg -y -v error -i "renders/final$dims.mp4" -i score.wav -map 0:v:0 -map 1:a:0 -c:v copy -af 'loudnorm=I=-16:TP=-2:LRA=9' -c:a aac -b:a 160k -ar 48000 -t 15 -movflags +faststart "outputs/$variant.mp4"
ffmpeg -y -v error -i "outputs/$variant.mp4" -vf 'select=eq(n\,64)+eq(n\,213)+eq(n\,369),scale=540:-2,tile=3x1' -frames:v 1 "outputs/$variant-strip.png"
rm -r "frames$dims"
rm "renders/final$dims.mp4"
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,avg_frame_rate,nb_frames -of compact "outputs/$variant.mp4"

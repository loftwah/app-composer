#!/usr/bin/env bash
set -euo pipefail
root="$1"
cd "$2"
ffmpeg -hide_banner -loglevel error -y -filter_complex_threads 2 \
  -loop 1 -framerate 30 -t 0.9 -i "$root/public/creation/perfect-uptime/perfect-uptime-cover-v1.jpg" \
  -loop 1 -framerate 30 -t 0.9 -i "$root/public/diagrams/event-trays/linkarooie-trays-v1.png" \
  -c:v libvpx-vp9 -i Edit-Splice-Sound.webm \
  -filter_complex '[0:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0x151b1d,setsar=1,format=yuv420p[a];[1:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0x151b1d,setsar=1,format=yuv420p[b];[a][b]concat=n=2:v=1:a=0[base];[2:v]scale=1280:720,format=yuva420p,setpts=PTS-STARTPTS+0.5/TB[stinger];[base][stinger]overlay=eof_action=pass:format=auto,format=yuv420p[out];[2:a]adelay=500:all=1,apad[audio]' \
  -map '[out]' -map '[audio]' -t 1.8 -c:v libx264 -threads 3 -preset fast -crf 19 -c:a aac -movflags +faststart Edit-Splice-Preview.mp4

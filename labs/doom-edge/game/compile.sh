#!/bin/sh
set -eu
source_dir=$1
adapter=$2
output=$3
shift 3
cd "$source_dir"
engine_sources=$(sed -n 's/^SRC_DOOM = //p' Makefile | sed 's/ doomgeneric_xlib.o$//; s/\.o /.c /g; s/\.o$/.c/')
# Each source word comes from the pinned upstream Makefile.
# shellcheck disable=SC2086
"${CC:-cc}" -O2 -fwrapv -Wno-incompatible-pointer-types -DNORMALUNIX -D_DEFAULT_SOURCE \
  -DDOOMGENERIC_RESX=320 -DDOOMGENERIC_RESY=200 -I. "$@" \
  $engine_sources "$adapter" -lm -o "$output"

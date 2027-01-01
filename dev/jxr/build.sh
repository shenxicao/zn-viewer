#!/bin/sh
# Builds src/jxr_wasm.js, the JPEG XR decoder for Zeiss CZI files. Only needed to change the decoder.
# 1. Get the source: https://github.com/4creators/jxrlib, commit 1ef17dd8b7b6e958241914c8911d942a43837233
# 2. Install clang with WebAssembly support and wasm-ld (on a Mac: brew install llvm@20 lld@20)
# 3. sh dev/jxr/build.sh <folder of jxrlib> [<clang>] [<folder of wasm-ld>]
set -e
SRC=$1; CC=${2:-/opt/homebrew/opt/llvm@20/bin/clang}; LD=${3:-/opt/homebrew/opt/lld@20/bin}
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); S=$SRC/image/sys; D=$SRC/image/decode
PATH=$LD:$PATH "$CC" --target=wasm32 -O3 -w -msimd128 -mbulk-memory -nostdlib -ffreestanding -ffunction-sections -fdata-sections -DDISABLE_PERF_MEASUREMENT -D__ANSI__ \
  -isystem "$HERE/libc" -I"$SRC/common/include" -I"$S" -I"$D" \
  -Wl,--no-entry,--gc-sections,--strip-all,-z,stack-size=1048576 \
  "$HERE/jxr.c" $S/adapthuff.c $S/image.c $S/strcodec.c $S/strPredQuant.c $S/strTransform.c \
  $D/decode.c $D/postprocess.c $D/segdec.c $D/strdec.c $D/strInvTransform.c $D/strPredQuantDec.c -o "$T/jxr.wasm"
node "$HERE/wrap.js" "$T/jxr.wasm" "$SRC/LICENSE" "$HERE/../../src/jxr_wasm.js"
rm -r "$T"

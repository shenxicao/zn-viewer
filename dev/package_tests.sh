#!/bin/sh
# Everything that the tests need, for another computer: every file of the last commit except the pictures of the documents, and the computed recording.
#   dev/package_tests.sh OUTPUT.tar.gz        there: unpack into an empty folder, npm ci, node tests/NAME_test.js PROGRAM
set -e
[ -n "$1" ] || { echo "Usage: dev/package_tests.sh OUTPUT.tar.gz"; exit 2; }
out=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); cd "$(dirname "$0")/.."
git archive --format=tar.gz -o "$out" --prefix=dev/fixtures/ --add-file=dev/fixtures/syn_t12_z3_c2.nd2 --prefix= HEAD -- . ':(exclude)docs/images' # the computed recording is not in the repository
for f in viewer.html plot.html gel/GelFigure.html tests/quick.js examples/gel.tif dev/sync.js lang/zh-CN.json dev/fixtures/syn_t12_z3_c2.nd2; do tar tzf "$out" | grep -qx "$f" || { echo "Missing: $f"; exit 1; }; done
ls -l "$out"

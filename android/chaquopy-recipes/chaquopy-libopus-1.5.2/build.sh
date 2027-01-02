#!/bin/bash
set -eu

./configure --host=$HOST --prefix=$PREFIX \
    --enable-shared --disable-static \
    --disable-doc --disable-extra-programs
make -j $CPU_COUNT
make install

# Ship a single unversioned libopus.so (see chaquopy-libogg build.sh).
if [ -L "$PREFIX/lib/libopus.so" ]; then
    real="$(readlink -f "$PREFIX/lib/libopus.so")"
    mv -f "$real" "$PREFIX/lib/libopus.so"
fi
rm -f "$PREFIX"/lib/libopus.so.* "$PREFIX"/lib/*.a "$PREFIX"/lib/*.la
rm -rf "$PREFIX"/share
patchelf --set-soname libopus.so "$PREFIX/lib/libopus.so"

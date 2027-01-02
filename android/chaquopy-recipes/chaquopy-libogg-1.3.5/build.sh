#!/bin/bash
set -eu

./configure --host=$HOST --prefix=$PREFIX --enable-shared --disable-static
make -j $CPU_COUNT
make install

# Ship a single unversioned libogg.so: Android loads libraries by exact
# SONAME, so resolve the real file onto the unversioned name and fix its
# SONAME instead of relying on symlinks (which do not survive zip packaging).
if [ -L "$PREFIX/lib/libogg.so" ]; then
    real="$(readlink -f "$PREFIX/lib/libogg.so")"
    mv -f "$real" "$PREFIX/lib/libogg.so"
fi
rm -f "$PREFIX"/lib/libogg.so.* "$PREFIX"/lib/*.a "$PREFIX"/lib/*.la
rm -rf "$PREFIX"/share
patchelf --set-soname libogg.so "$PREFIX/lib/libogg.so"

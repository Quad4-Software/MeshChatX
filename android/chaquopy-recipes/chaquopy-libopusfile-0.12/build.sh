#!/bin/bash
set -eu

# --disable-http keeps openssl/libcrypto out of the NEEDED entries. ogg and
# opus are found through pkg-config (PKG_CONFIG_LIBDIR already points at the
# host env) and the CFLAGS/LDFLAGS host prefix paths set by android-env.sh.
./configure --host=$HOST --prefix=$PREFIX \
    --enable-shared --disable-static \
    --disable-http --disable-examples --disable-doc
make -j $CPU_COUNT
make install

# Ship a single unversioned libopusfile.so (see chaquopy-libogg build.sh).
if [ -L "$PREFIX/lib/libopusfile.so" ]; then
    real="$(readlink -f "$PREFIX/lib/libopusfile.so")"
    mv -f "$real" "$PREFIX/lib/libopusfile.so"
fi
rm -f "$PREFIX"/lib/libopusfile.so.* "$PREFIX"/lib/*.a "$PREFIX"/lib/*.la
# opusurl only serves HTTP(S) streaming, which --disable-http removes.
rm -f "$PREFIX"/lib/libopusurl.so*
rm -rf "$PREFIX"/share
patchelf --set-soname libopusfile.so "$PREFIX/lib/libopusfile.so"

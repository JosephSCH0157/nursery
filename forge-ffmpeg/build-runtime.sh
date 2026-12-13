#!/bin/sh
set -eu
version=$(python -c "import json; print(json.load(open('/src/runtime-contract.json'))['version'])")
sha=$(python -c "import json; print(json.load(open('/src/runtime-contract.json'))['sourceSha256'])")
fingerprint=$(python -c "import json; print(json.load(open('/src/runtime-contract.json'))['releaseKeyFingerprint'])")
url=$(python -c "import json; print(json.load(open('/src/runtime-contract.json'))['sourceUrl'])")
mkdir -p /build /out/share/forge-ffmpeg
cd /build
curl --fail --location --silent --show-error "$url" -o source.tar.xz
printf '%s  source.tar.xz\n' "$sha" | sha256sum -c -
curl --fail --location --silent --show-error "$url.asc" -o source.tar.xz.asc
curl --fail --location --silent --show-error https://ffmpeg.org/ffmpeg-devel.asc -o release-key.asc
export GNUPGHOME=/build/keyring
mkdir -m 700 "$GNUPGHOME"
gpg --batch --import release-key.asc
gpg --batch --status-fd 1 --verify source.tar.xz.asc source.tar.xz > signature-status.txt
awk -v fp="$fingerprint" '$1=="[GNUPG:]" && $2=="VALIDSIG" && ($3==fp || $NF==fp) {valid=1} END {exit !valid}' signature-status.txt
tar -xf source.tar.xz
cd "ffmpeg-$version"
./configure --prefix=/out --disable-debug --disable-doc --disable-ffplay \
  --disable-autodetect --disable-shared --enable-static --enable-gpl \
  --enable-libx264 --enable-libvpx --enable-libopus --enable-libvorbis \
  --enable-libmp3lame --enable-libwebp --enable-libaom --enable-libdav1d --enable-zlib
make -j2
make install
/out/bin/ffmpeg -version | head -1 | grep -F "ffmpeg version $version "
/out/bin/ffprobe -version | head -1 | grep -F "ffprobe version $version "
cp COPYING.GPLv2 /out/share/forge-ffmpeg/
cp /src/runtime-contract.json /build/signature-status.txt /out/share/forge-ffmpeg/

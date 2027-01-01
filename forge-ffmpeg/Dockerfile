FROM python:3.11.9-slim-bookworm AS sandbox-build
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev \
  && rm -rf /var/lib/apt/lists/*
COPY media-sandbox.c /src/media-sandbox.c
RUN gcc -O2 -Wall -Wextra -Werror -o /forge-media-sandbox /src/media-sandbox.c

FROM python:3.11.9-slim-bookworm AS ffmpeg-build
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential pkg-config nasm curl ca-certificates gnupg xz-utils \
    libx264-dev libvpx-dev libopus-dev libvorbis-dev libmp3lame-dev libwebp-dev libaom-dev libdav1d-dev zlib1g-dev \
  && rm -rf /var/lib/apt/lists/*
COPY runtime-contract.json build-runtime.sh /src/
RUN sh /src/build-runtime.sh

FROM python:3.11.9-slim-bookworm AS runtime

WORKDIR /app

ARG SELFIE_SEGMENTER_URL=https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/latest/selfie_segmenter_landscape.tflite
ARG SELFIE_SEGMENTER_SHA256=490e9ea734313e0de10fa0cd9e3c6133e36ea4db2b7a49bde9ef019f72796b8e

RUN apt-get update \
  && apt-get install -y --no-install-recommends nodejs npm ca-certificates curl \
    libx264-164 libvpx7 libopus0 libvorbis0a libvorbisenc2 libmp3lame0 libwebp7 libwebpmux3 libwebpdemux2 libaom3 libdav1d6 zlib1g \
    libgl1 libegl1 libglib2.0-0 libgomp1 \
  && rm -rf /var/lib/apt/lists/* \
  && pip install --no-cache-dir mediapipe==0.10.21 numpy==1.26.4 opencv-python-headless==4.10.0.84

RUN mkdir -p /app/models \
  && curl --fail --location --silent --show-error "$SELFIE_SEGMENTER_URL" -o /app/models/selfie_segmenter_landscape.tflite \
  && echo "$SELFIE_SEGMENTER_SHA256  /app/models/selfie_segmenter_landscape.tflite" | sha256sum -c -

COPY package.json ./
COPY server.mjs ./
COPY media-probe.mjs ./
COPY media-input.mjs media-command.mjs ./
COPY hammer-file.mjs hammer-transfer.mjs hammer-picture.mjs ./
COPY runtime-contract.json ./
COPY --from=ffmpeg-build /out/bin/ffmpeg /out/bin/ffprobe /usr/bin/
COPY --from=ffmpeg-build /out/share/forge-ffmpeg/ /usr/share/doc/forge-ffmpeg/
RUN version=$(python -c "import json; print(json.load(open('runtime-contract.json'))['version'])") \
  && /usr/bin/ffmpeg -version | head -1 | grep -F "ffmpeg version $version " \
  && /usr/bin/ffprobe -version | head -1 | grep -F "ffprobe version $version "
COPY --from=sandbox-build /forge-media-sandbox /app/forge-media-sandbox
COPY background-effects-render.py ./

ENV FORGE_SEGMENTATION_MODEL_PATH=/app/models/selfie_segmenter_landscape.tflite \
    FORGE_SEGMENTATION_MODEL_SHA256=490e9ea734313e0de10fa0cd9e3c6133e36ea4db2b7a49bde9ef019f72796b8e \
    FORGE_SEGMENTATION_PROVIDER_VERSION=mediapipe-tasks-python-0.10.21 \
    FORGE_SEGMENTATION_REFINEMENT_VERSION=forge-matte-v1

EXPOSE 8080

ENTRYPOINT ["node", "server.mjs"]

FROM runtime AS certification
COPY *.test.mjs *.test.py packaging.test.json color.test.json ./

FROM runtime AS production
# Generated from the checked-out Hammer engine before a production image build.
COPY hammer-audio.mjs ./

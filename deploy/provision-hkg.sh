#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

log() { echo "[$(date +%H:%M:%S)] $*"; }

log "apt base packages"
apt-get update -qq
apt-get install -y -qq ca-certificates curl gnupg xz-utils nginx python3 ufw >/dev/null

log "NodeSource 22.x"
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null 2>&1
  apt-get install -y -qq nodejs >/dev/null
fi
log "node: $(node --version)  npm: $(npm --version)"

log "FFmpeg static build (BtbN)"
FF_DIR=/opt/ffmpeg-static
if [ ! -x "$FF_DIR/bin/ffmpeg" ]; then
  curl -fL --retry 3 -o /tmp/ffmpeg.tar.xz \
    https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-n8.1-latest-linux64-gpl-8.1.tar.xz
  mkdir -p /opt
  rm -rf /opt/ffmpeg-n8.1-latest-linux64-gpl-8.1
  tar -xJf /tmp/ffmpeg.tar.xz -C /opt
  SRC="$(find /opt -maxdepth 1 -type d -name 'ffmpeg-n*linux64-gpl-8.1' | head -1)"
  ln -sfn "$SRC" "$FF_DIR"
fi
ln -sfn "$FF_DIR/bin/ffmpeg" /usr/local/bin/ffmpeg
ln -sfn "$FF_DIR/bin/ffprobe" /usr/local/bin/ffprobe
hash -r
log "ffmpeg: $(/usr/local/bin/ffmpeg -version | head -1)"
log "ffprobe: $(/usr/local/bin/ffprobe -version | head -1)"

log "smartpress service user"
id smartpress >/dev/null 2>&1 || useradd --system --home-dir /opt/smartpress --shell /usr/sbin/nologin smartpress
install -d -o smartpress -g smartpress -m 0750 /opt/smartpress
install -d -o smartpress -g smartpress -m 0750 /opt/smartpress/data

log "provision done"

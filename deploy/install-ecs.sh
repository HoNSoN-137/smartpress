#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  exec sudo -E bash "$0" "$@"
fi

export DEBIAN_FRONTEND=noninteractive

apt-get update
apt-get install -y ca-certificates curl gnupg ffmpeg nginx

if ! command -v node >/dev/null 2>&1 || [[ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

if ! id smartpress >/dev/null 2>&1; then
  useradd --system --home-dir /opt/smartpress --shell /usr/sbin/nologin smartpress
fi
install -d -o smartpress -g smartpress -m 0750 /opt/smartpress
install -d -o smartpress -g smartpress -m 0750 /opt/smartpress/data

install -m 0644 /tmp/smartpress-deploy/smartpress.service /etc/systemd/system/smartpress.service
install -m 0644 /tmp/smartpress-deploy/nginx-smartpress.conf /etc/nginx/sites-available/smartpress
rm -f /etc/nginx/sites-enabled/default
ln -sfn /etc/nginx/sites-available/smartpress /etc/nginx/sites-enabled/smartpress

nginx -t
systemctl daemon-reload
systemctl enable nginx smartpress
systemctl restart nginx

if [[ -f /opt/smartpress/server.mjs && -f /opt/smartpress/.env ]]; then
  systemctl restart smartpress
fi

node --version
ffmpeg -version
nginx -v

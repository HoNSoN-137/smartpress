#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

if [[ "${EUID}" -ne 0 ]]; then
  exec sudo -E bash "$0" "$@"
fi

if command -v apt-get >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update
  apt-get install -y ca-certificates curl gnupg tar xz ffmpeg nginx python3
elif command -v dnf >/dev/null 2>&1; then
  dnf install -y ca-certificates curl tar xz ffmpeg nginx python3
else
  echo "Unsupported package manager; expected apt-get or dnf." >&2
  exit 1
fi

node_is_supported() {
  command -v node >/dev/null 2>&1 || return 1
  [[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ]]
}

if ! node_is_supported; then
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get install -y nodejs
  else
    case "$(uname -m)" in
      x86_64) node_arch="x64" ;;
      aarch64|arm64) node_arch="arm64" ;;
      *) echo "Unsupported Node.js architecture: $(uname -m)" >&2; exit 1 ;;
    esac
    node_version="${NODE_VERSION:-22}"
    node_base="https://nodejs.org/dist/latest-v${node_version}.x"
    node_archive="$(curl -fsSL "${node_base}/SHASUMS256.txt" | grep -E "linux-${node_arch}\.tar\.xz$" | cut -d ' ' -f 2)"
    if [[ -z "${node_archive}" ]]; then
      echo "Unable to resolve Node.js ${node_version} archive." >&2
      exit 1
    fi
    node_tmp="$(mktemp -d)"
    curl -fsSL "${node_base}/${node_archive}" -o "${node_tmp}/${node_archive}"
    curl -fsSL "${node_base}/SHASUMS256.txt" -o "${node_tmp}/SHASUMS256.txt"
    (
      cd "${node_tmp}"
      grep " ${node_archive}$" SHASUMS256.txt | sha256sum -c -
    )
    tar -xJf "${node_tmp}/${node_archive}" -C /usr/local --strip-components=1
    rm -rf "${node_tmp}"
  fi
fi

if ! node_is_supported; then
  echo "Node.js 20 or newer is required." >&2
  exit 1
fi

nologin_path="$(command -v nologin || true)"
if [[ -z "${nologin_path}" ]]; then
  nologin_path="/sbin/nologin"
fi
if ! id smartpress >/dev/null 2>&1; then
  useradd --system --home-dir /opt/smartpress --shell "${nologin_path}" smartpress
fi
install -d -o smartpress -g smartpress -m 0750 /opt/smartpress
install -d -o smartpress -g smartpress -m 0750 /opt/smartpress/data

install -m 0644 "${script_dir}/smartpress.service" /etc/systemd/system/smartpress.service

# ── Nginx 片段：限流（http 層）＋ 反代（server 層共用）────────────────
install -d -m 0755 /etc/nginx/snippets /etc/nginx/conf.d
install -d -m 0755 /var/www/certbot
if id www-data >/dev/null 2>&1; then
  chown www-data:www-data /var/www/certbot
fi
# Ubuntu/Debian 的預設站點在 sites-enabled，走 conf.d 分支時也要清掉，
# 否則它的 listen 80 default_server 會跟本專案的站點撞車。
rm -f /etc/nginx/sites-enabled/default
install -d -o www-data -g www-data -m 0755 /var/www/certbot 2>/dev/null || \
  install -d -m 0755 /var/www/certbot
install -m 0644 "${script_dir}/nginx-smartpress-proxy.conf" /etc/nginx/snippets/smartpress-proxy.conf
if [[ -f "${script_dir}/nginx-smartpress-limits.conf" ]]; then
  install -m 0644 "${script_dir}/nginx-smartpress-limits.conf" /etc/nginx/conf.d/smartpress-limits.conf
fi

if [[ -d /etc/nginx/conf.d ]]; then
  nginx_site_file=/etc/nginx/conf.d/smartpress.conf
  rm -f /etc/nginx/conf.d/default.conf
  if grep -qE 'listen[[:space:]]+(\[::\]:)?80[[:space:]]+default_server' /etc/nginx/nginx.conf; then
    if [[ ! -f /etc/nginx/nginx.conf.smartpress-backup ]]; then
      cp -a /etc/nginx/nginx.conf /etc/nginx/nginx.conf.smartpress-backup
    fi
    python3 - <<'PY'
import re
from pathlib import Path

path = Path('/etc/nginx/nginx.conf')
text = path.read_text()
server_block = re.compile(r'(?ms)^[ \t]*server[ \t]*\{.*?^[ \t]*\}')

def remove_default_server(match):
    block = match.group(0)
    if re.search(r'listen\s+(?:\[::\]:)?80\s+default_server\s*;', block):
        return ''
    return block

path.write_text(server_block.sub(remove_default_server, text))
PY
  fi
else
  nginx_site_file=/etc/nginx/sites-available/smartpress
  rm -f /etc/nginx/sites-enabled/default
  ln -sfn /etc/nginx/sites-available/smartpress /etc/nginx/sites-enabled/smartpress
fi

# 有證書先裝 HTTPS 版；未簽證書時 nginx -t 會因為搵唔到 fullchain.pem 而失敗，
# 所以首裝先俾一個純 HTTP 版（已包含 ACME 校驗目錄），之後由 setup-https.sh 接手。
if [[ -f /etc/nginx/tls/smartpress/fullchain.pem ]]; then
  install -m 0644 "${script_dir}/nginx-smartpress.conf" "${nginx_site_file}"
else
  cat >"${nginx_site_file}" <<'NGINX'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/certbot;
        default_type "text/plain";
        try_files $uri =404;
    }
    include /etc/nginx/snippets/smartpress-proxy.conf;
}
NGINX
  echo "HTTPS 未設定：已安裝純 HTTP 配置。完成後執行 'bash ${script_dir}/setup-https.sh' 簽發 Let's Encrypt IP 證書。"
fi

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

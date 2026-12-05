#!/usr/bin/env bash
#
# SmartPress · 給 ECS 上 HTTPS（Let's Encrypt IP 地址證書）
#
# 用法（在服务器上以 root 執行）：
#   bash deploy/setup-https.sh                 # 正式證書
#   STAGING=1 bash deploy/setup-https.sh       # 先用 Let's Encrypt 測試環境走一遍流程
#   EIP=1.2.3.4 bash deploy/setup-https.sh     # 手動指定公網 IP（默認讀 ECS 中繼資料）
#
# 前提：
#   * :80 已開放且可從公網访问（安全組 + UFW）
#   * certbot ≥ 5.4（腳本會自動裝到 /opt/certbot）
#   * deploy/nginx-smartpress*.conf 與本腳本同目錄
#
# 注意：Let's Encrypt 的 IP 證書只有 6 天有效期（shortlived profile），
#      必須依賴本腳本安裝的 systemd 定時器續期，切勿只手動簽一次。

set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cert_name="smartpress"
webroot="/var/www/certbot"
tls_dir="/etc/nginx/tls/smartpress"
live_dir="/etc/letsencrypt/live/${cert_name}"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Please run as root." >&2
  exit 1
fi

log() { echo "[setup-https] $*"; }

# ── 1. certbot ────────────────────────────────────────────────
if ! command -v certbot >/dev/null 2>&1 || ! certbot --version 2>/dev/null | grep -qE "certbot 5\.(0[4-9]|[1-9][0-9])"; then
  log "Installing Certbot into /opt/certbot"
  apt-get install -y -qq python3-venv >/dev/null 2>&1 || true
  [[ -x /opt/certbot/bin/certbot ]] || python3 -m venv /opt/certbot
  /opt/certbot/bin/pip install --quiet --upgrade pip certbot
  ln -sf /opt/certbot/bin/certbot /usr/local/bin/certbot
fi
log "Using $(certbot --version 2>&1 | tail -1)"

# ── 2. 公網 IP ────────────────────────────────────────────────
EIP="${EIP:-$(curl -s -m 5 http://169.254.169.254/latest/meta-data/public-ipv4 || true)}"
if [[ ! "${EIP}" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Unable to detect the public IPv4. Re-run as: EIP=1.2.3.4 bash $0" >&2
  exit 1
fi
log "Public IP: ${EIP}"

# ── 3. 先把 :80 撐住（ACME 目錄 + 應用的臨時配置）──────────────
install -d -o www-data -g www-data -m 0755 "${webroot}"
install -d -m 0755 /etc/nginx/snippets
install -m 0644 "${script_dir}/nginx-smartpress-limits.conf" /etc/nginx/conf.d/smartpress-limits.conf
install -m 0644 "${script_dir}/nginx-smartpress-proxy.conf" /etc/nginx/snippets/smartpress-proxy.conf
rm -f /etc/nginx/sites-enabled/default /etc/nginx/conf.d/default.conf

cat >/etc/nginx/conf.d/smartpress.conf <<'NGINX'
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
nginx -t
systemctl reload nginx

# ── 4. 簽證書 ─────────────────────────────────────────────────
staging_args=()
email_args=(--register-unsafely-without-email)
if [[ -n "${ACME_EMAIL:-}" ]]; then
  email_args=(-m "${ACME_EMAIL}")
fi
if [[ -n "${STAGING:-}" ]]; then
  log "Requesting a STAGING certificate (not trusted by browsers)"
  staging_args=(--staging)
fi

renewal_conf="/etc/letsencrypt/renewal/${cert_name}.conf"
if [[ -f "${renewal_conf}" ]]; then
  delete_reason=""
  if [[ -z "${STAGING:-}" ]] && grep -q "acme-staging" "${renewal_conf}"; then
    # 同一 lineage 由 staging 切回正式 CA，先刪掉，避免 certbot 在非互動模式下
    # 卡在「re-create or rename」的判斷。
    delete_reason="lineage was issued by the staging CA"
  fi
  current_ids="$(certbot certificates --cert-name "${cert_name}" 2>/dev/null \
    | sed -n 's/^[[:space:]]*Identifiers:[[:space:]]*//p' | head -1 || true)"
  if [[ -z "${delete_reason}" && -n "${current_ids}" && "${current_ids}" != "${EIP}" ]]; then
    # 證書 SAN 綁死簽發時的 IP，EIP 換過就只能重簽。
    delete_reason="certificate is bound to ${current_ids}, not ${EIP}"
  fi
  if [[ -n "${delete_reason}" ]]; then
    log "Deleting existing lineage: ${delete_reason}"
    certbot delete --cert-name "${cert_name}" --non-interactive
  fi
fi

certbot certonly --non-interactive --agree-tos "${email_args[@]}" \
  --cert-name "${cert_name}" \
  --webroot -w "${webroot}" \
  --ip-address "${EIP}" \
  --preferred-profile shortlived \
  --key-type ecdsa \
  --deploy-hook "systemctl reload nginx" \
  "${staging_args[@]}"

install -d -m 0711 "${tls_dir}"
ln -sfn "${live_dir}/fullchain.pem" "${tls_dir}/fullchain.pem"
ln -sfn "${live_dir}/privkey.pem"  "${tls_dir}/privkey.pem"
ln -sfn "${live_dir}/chain.pem"    "${tls_dir}/chain.pem"

# ── 5. 正式配置（80 跳轉 + 443 服務）───────────────────────────
if [[ -f "${script_dir}/nginx-smartpress.conf" ]]; then
  install -m 0644 "${script_dir}/nginx-smartpress.conf" /etc/nginx/conf.d/smartpress.conf
fi
nginx -t
systemctl reload nginx

# ── 6. 自動續期（6 天證書，每 6 小時檢查一次）─────────────────────
# certbot 的預設續期窗口是「剩餘 < 10 天」，對 6 天證書等於每次檢查都視為到期邊界，
# 實際是否每 6 小時重簽要用 `journalctl -u certbot-renew` 觀察；若太頻繁，把下面的
# OnCalendar 改成 00/12 即可。
cat >/etc/systemd/system/certbot-renew.service <<'UNIT'
[Unit]
Description=Renew Let's Encrypt certificates for SmartPress

[Service]
Type=oneshot
ExecStart=/usr/local/bin/certbot renew --quiet --non-interactive
UNIT

cat >/etc/systemd/system/certbot-renew.timer <<'UNIT'
[Unit]
Description=Run certbot renew every 6 hours

[Timer]
OnBootSec=15min
OnCalendar=*-*-* 00/6:00:00
RandomizedDelaySec=1800
Persistent=true

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable --now certbot-renew.timer

# ── 7. 驗證 ───────────────────────────────────────────────────
log "Certificate validity:"
openssl x509 -in "${tls_dir}/fullchain.pem" -noout -dates -ext subjectAltName 2>/dev/null | sed 's/^/  /'
log "OCSP Must-Staple:"
openssl x509 -in "${tls_dir}/fullchain.pem" -noout -text | grep -A1 "TLS Feature" | head -3 | sed 's/^/  /' || true
log "HTTPS check:"
curl_args=(-fsS -m 20)
[[ -z "${STAGING:-}" ]] || curl_args+=(--insecure)
if curl "${curl_args[@]}" "https://${EIP}/api/health" >/dev/null; then
  log "  https://${EIP}/api/health OK"
else
  log "  HTTPS request FAILED$([[ -n "${STAGING:-}" ]] && echo ' (expected: staging CA is not in the trust store)')"
fi
curl -s -o /dev/null -w "  http redirect: %{http_code} -> %{redirect_url}\n" -m 20 "http://${EIP}/api/health"
log "Timer:"
systemctl list-timers certbot-renew.timer --no-pager | sed -n 2p
log "Done."

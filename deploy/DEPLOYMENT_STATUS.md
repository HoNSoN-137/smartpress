# SmartPress 部署状态

最后更新：2026-12-05

## 当前线上状态

| 项目 | 值 |
|---|---|
| 公网地址 | `https://119.13.125.127`（`http://` 一律 301 跳 HTTPS） |
| 版本 | `0.11.0` |
| 实例名 | `smartpress-ecs` |
| 实例 ID | `f4dc783d-dfcf-4432-8d3d-3b252f8085bf` |
| 区域 | `ap-southeast-1`（CN-Hong Kong） |
| 计费 | 按量計費（pay-per-use） |
| 规格 | `c6.2xlarge.2`，8 vCPU / 16 GiB（Intel Cascade Lake 3.0 GHz） |
| 系统盘 | GPSSD 40 GiB |
| OS | Ubuntu 22.04.5 LTS |
| Node.js | v22.23.5（NodeSource 22.x） |
| FFmpeg | n8.1.4-3 静态构建（libx264 / libx265 / libsvtav1，含 libvmaf 滤镜） |
| 内网 | `192.168.0.78`，`vpc-1f96` / `subnet-1fa2`（192.168.0.0/24） |
| EIP | `119.13.125.127`，动态 BGP，按流量计费，上限 100 Mbit/s，随 ECS 释放 |
| 安全组 | `sg-smartpress`（`70a38977-076c-40b7-81dc-574ea3793cc9`）+ `default` |
| 登录 | 密钥对 `smartpress-hkg`，用户 `root` |
| 部署路径 | `/opt/smartpress` |
| 进程管理 | systemd `smartpress.service` + Nginx 反向代理 |
| TLS 证书 | Let's Encrypt「IP 地址证书」，签发 CA `YE2`，SAN = `IP Address:119.13.125.127`，ECDSA P-256 |
| 证书有效期 | 6 天（本次至 `2026-12-11 06:02 UTC`），profile `shortlived` |
| 签发方式 | Certbot 5.10.0（`/opt/certbot` venv）`certonly --webroot --ip-address --preferred-profile shortlived`，http-01 校验目录 `/var/www/certbot` |
| 自动续期 | systemd timer `certbot-renew.timer`，每 6 小时 + 开机 15 分钟，`--deploy-hook "systemctl reload nginx"` |
| ALPN / 协议 | `h2` + HTTP/2，TLS 1.3（TLS 1.2 后备，1.1 及以下拒绝） |
| 监听绑定 | `127.0.0.1:3000`（仅回环，公网一律经 Nginx） |
| 测试 | 192 pass / 0 fail（ECS 上实跑） |

旧的 2 vCPU 实例（`http://159.138.31.197`）已不可达，本机是唯一线上部署。
EIP `119.13.125.127` 是回收自已删除的 `ecs-carnival-group05`，本机首次连接前已清除
`~/.ssh/known_hosts` 中的旧指纹，新指纹为新的 ED25519 密钥。

## 费用

| 项目 | 单价 | 说明 |
|---|---|---|
| ECS `c6.2xlarge.2` | 牌价 ¥2.61／小时 | 结算约 ¥1.86／小时（含折让） |
| 24×7 全天运行 | 约 ¥62.6／天（牌价） | 折后约 ¥44.7／天 |
| EIP 出方向流量 | ¥0.7315／GB | 只按实际流量计费，100 Mbit/s 只是限速上限 |
| EIP 保留费 | 按小时另计 | 解绑未释放时仍计费 |
| 系统盘 GPSSD 40 GiB | 已含在按量价格内 | — |

不用时应在控制台「关机」并选择**删除**实例（连同 EIP 一起释放），否则按小时持续计费。

## 关键设计

- Nginx 监听 80（仅 ACME 校验 + 301 跳转）与 443（正式站点，TLS 终结后反代到
  `127.0.0.1:3000`）；`proxy_buffering`、`proxy_request_buffering` 均关闭，
  `client_max_body_size 300m`，读写超时 900 s，配合 `deploy/nginx-smartpress-limits.conf`
  的 `limit_req`（10 r/s，burst 40）与 `limit_conn`（20）做边缘限流。
- 扫描器常探的路径（`.env`、`wp-*`、`phpmyadmin`、`src` 等）在 Nginx 层直接 404，不进应用。
- systemd 使用专用系统用户 `smartpress`，`ProtectSystem=strict`、`ProtectHome=true`、
  `NoNewPrivileges=true`、`PrivateTmp=true`，仅 `/opt/smartpress/data` 可写。
- 作业失败时除写进 `data/jobs/<id>.json`（`error` 脱敏、`errorDetail` 保留可读原因），
  同一句 `errorDetail` 也会 `console.error` 到 stderr，即 `journalctl -u smartpress`；
  以前只落盘，排障要逐个翻 JSON。
- 「指定大小」（`goal=target`）遇到物理上放不下的目标时不再报错：`minimumFeasibleTargetBytes()`
  算出该素材时长的可达下限，作业自动放宽并记 `targetSizeRelaxedFromBytes`，前端的
  `targetSizeMb` 证据行会写明「已自动放宽」。只有当下限已不小于原片（放宽反而变大）才保留原错误。
- 凭据只存在于 `/opt/smartpress/.env`（0600，`smartpress:smartpress`），不进仓库、不进日志、不进前端。
- Ubuntu 镜像自带的 `sites-enabled/default` 已删除，否则会和 `listen 80 default_server` 冲突。
- 裸 IP 用域名证书行不通，改走 Let's Encrypt 2026-01 起开放的 **IP 地址证书**：
  一定要 `--preferred-profile shortlived`（默认 profile 会拒 `IP Address` 标识符，
  报 `Default profile does not permit IP address identifiers`），证书寿命只有 6 天。
- 这类短期证书**不含 OCSP responder URL，也没有 Must-Staple 扩展**，所以配置里不启用
  `ssl_stapling`（启用了 nginx 只会警告并忽略）。代价是没法主动吊销，私钥外泄只能等自然
  过期——续期定时器必须保持 active。
- 刻意不加 `Strict-Transport-Security`：证书 6 天一期，续期一旦失败，HSTS 会让浏览器连
  HTTP 退回都进不去。
- 签发用 `certbot certonly --webroot`，TLS 站点配置由 `deploy/nginx-smartpress.conf`
  手工管理，续期后靠 `--deploy-hook` 重载 nginx，不让 certbot 改写站点文件。
- 续期检查每 6 小时一次，但 certbot 5.10 读的是 CA 通过 **ARI（ACME Renewal Information）**
  给的建议窗口，记录在 `/etc/letsencrypt/renewal/smartpress.conf` 的
  `[acme_renewal_info] ari_retry_after = 2026-12-05T04:08:08`（签发后约 30 小时）。所以
  刚签完跑 `certbot renew` 会回 `Certificate not yet due for renewal`，不会每 6 小时重签。
- Ubuntu 22.04 自带 nginx 1.18，只能用 `listen 443 ssl http2`，独立 `http2;` 指令要 1.25.1+。
- 双重防火墙：安全组只放行 80/443（全网）与 22（仅管理 IP `60.246.199.6/32`）；
  机内 UFW 同规则，默认拒绝入站。

## 本机调优（相对旧部署）

```
MAX_CONCURRENT_JOBS=2     # 8 核下允许两个作业并行
VMAF_THREADS=4            # 画质评分用 4 线程
QUALITY_MODE=fast         # 默认快速验证档
PORT=3000 / MAX_UPLOAD_MB=250 / ENABLE_VMAF=1
```

## 验证结果（2026-12-04 实跑）

```
/api/health          200   version 0.11.0，codec.available h264/h265/av1 全为 true
/api/providers       200   modelArts.reachable=true，externalVlm.reachable=true
/                    200   首页 32 KB，加载 ~0.05 s
ss -tlnp             仅 127.0.0.1:3000（node）与 0.0.0.0:80/443、[::]:80/443（nginx）
systemctl is-active  smartpress=active  nginx=active  certbot-renew.timer=active
node --test          192 pass / 0 fail
```

TLS（2026-12-04 23:02 签发后实跑，全程严格校验、不加 `-k`）：

```
openssl s_client              TLSv1.3 / TLS_AES_256_GCM_SHA386，ALPN=h2，Verify return code: 0 (ok)
                              issuer=C=US, O=Let's Encrypt, CN=YE2；SAN=critical IP Address:119.13.125.127
curl --tlsv1.2 --tls-max 1.2  200                                  # TLS 1.2 后备可用
curl --tlsv1.1 --tls-max 1.1  连接被拒（code=000）                  # 旧协议拒绝
curl https://…/api/health     200   HTTP/2，ssl_verify_result=0，~0.058 s
curl http://…  /  /api/health 301 -> https://119.13.125.127/…      # 强制跳转
/.env /wp-login.php /phpmyadmin/ /src/server.mjs /config.json      全 404（HTTPS 侧同样生效）
certbot renew --no-random-sleep-on-renew  → Certificate not yet due for renewal（6 天证书剩 6 天）
journalctl -u certbot-renew   定时器已跑过一轮，无错误
```

真实压缩作业：

| 策略 | 输入 | 输出 | 压缩率 | VMAF | SSIM | 编码耗时 |
|---|---|---|---|---|---|---|
| `features`（1080p 影片） | 8,787,376 B | 5,410,528 B | 38.43% | 96.57 | 0.9954 | 4.17 s |
| `modelarts-only`（图片） | 4,521 B | 2,870 B | 36.52% | — | 0.9995 | — |
| `ai-led`（720p 影片） | 1,681,292 B | 1,363,158 B | 18.92% | 97.15 | 0.9961 | 1.94 s |
| `features`（HTTPS 复测，320×180 样本） | 80,507 B | 58,765 B | 27.01% | — | — | 約 3 s |
| `target` 1 MB → 自动放宽 3.98 MB（720p／247.7 s，H.265 two-pass） | 76,457,114 B | 4,148,026 B | 94.57% | 66.94 | 0.9547 | 約 131 s |

`/api/jobs/<id>/download` 回传 200，输出经 ffprobe 确认为有效 H.264 1920×1080。
HTTPS 那一轮是整条链路走 `https://119.13.125.127` 重跑的：`POST /api/jobs`（202）→
轮询 `GET /api/jobs/<id>`（先 `analyzing`，约 6 秒后 `completed`）→ `download`
（200，HTTP/2），输出 ffprobe 为有效 H.264 320×180。作业归属靠会话 Cookie，
不带 cookie 查自己的 job 会 404，跨会话查别人的也一样。

### 旧缺口已关闭

先前记录的「ModelArts 在线服务处于 STOPPED」已不复现：`/api/providers` 显示
`modelArts.reachable=true`，`modelarts-only` 与 `ai-led` 作业都能跑完。
但服务仍可能被人手动停机，演示前建议再确认一次
`curl -s https://119.13.125.127/api/providers`。

### 已补上：HTTPS

原本「只有裸 IP + HTTP」的缺口已关闭，做法见 `deploy/setup-https.sh` 与
`deploy/DEPLOYMENT-GUIDE.md` 第 12 节。要点：没有域名也能上受信 TLS——用
Let's Encrypt 的 IP 地址证书（`shortlived` profile，6 天一期）+ 每 6 小时的续期定时器。
证书本身免费，华为云侧不产生额外费用。

### 已修复：指定大小模式的目标过小

用户报「处理失败，无法完成本次压缩…」，两个失败作业（`437172ff`、`6bd73744`）的
`errorDetail` 都是 `目标文件太小，无法维持最低影片码率`：素材 `課間操新版.mp4`
76,457,114 B / 247.714286 s / 有音轨，目标填 1 MB。1 MB ÷ 247.7 s ≈ 32 kbps 总码率，
装不进 `MIN_TARGET_VIDEO_BITRATE_KBPS` 80 kbps 影片 + 音轨最低档 48 kbps；该时长的可达
下限是 (80+48) kbps × 247.714286 s ÷ 8 ÷ 0.95 = 4,172,031 B ≈ 3.98 MB。前端只见通用文案，
真实原因埋在 `data/jobs/<id>.json` 里。

改法见 `src/target-size.mjs`（新增 `minimumFeasibleTargetBytes`）、`src/compressor.mjs`
（捕获该错误后自动放宽并记 `targetSizeRelaxedFromBytes`）、`src/explanations.mjs`
（新增 `targetSizeMb` 证据行）、`src/error-sanitizer.mjs`（补该错误的用户文案）、
`public/app.js`（证据行的中文标签）。下限已不小于原片时保留原错误——放宽反而变大就没意义。

复测（2026-12-04 23:56 +0800，整条链路走 `https://127.0.0.1`）：同参数
`goal=target&targetSizeMb=1&codecProfile=storage&codecChoice=av1&strategy=features`
→ `completed`，`targetSizeRelaxedFromBytes=1048576`、有效目标 4,172,031 B、实际
4,148,026 B、`sizeLoop.met=true`；ffprobe 为 hevc 1280×720 + aac、247.73 s。指定 AV1
仍按编码策略回落 H.265（目标大小模式要 two-pass ABR），证据行已写明。VMAF 66.94 未达
画质门槛，说明里如实提示「仍未完全达到画质目标」——1 MB 装 4 分钟高动态影片本就出不了高画质。

### 尚未完成

- 自有域名（现在是证书直接绑 IP；换域名可省掉续期的运维风险）
- ACME 账户没有联系邮箱（`ACME_EMAIL=you@example.com bash deploy/setup-https.sh` 可补），
  续期彻底失败时收不到通知，只能自己看 `journalctl -u certbot-renew`
- 多 ECS + 负载均衡
- 任务产物 `data/` 的定期清理与保留策略

## 登录与部署命令

私钥：`.ssh/smartpress_ecs_hkg_rsa`（0600，仅本机保存，不外传）。

```bash
K=/Users/hon/Documents/Qoder/2026-11-25/c1c70843/.ssh/smartpress_ecs_hkg_rsa
ssh -i "$K" root@119.13.125.127
```

发布新版本（不包含 `.env`、`.ssh`、`data/`、`node_modules`、模型权重）：

```bash
cd /Users/hon/Documents/Qoder/2026-11-25/c1c70843
tar -czf /tmp/sp-src.tgz --exclude='.env' --exclude='.ssh' --exclude='data' \
    --exclude='node_modules' --exclude='.git' \
    --exclude='modelarts/*.zip' --exclude='modelarts/*.pth' --exclude='modelarts/*.pt' \
    server.mjs package.json LICENSE README.md src public test deploy docs scripts \
    modelarts benchmark.mjs target-size-benchmark.mjs Dockerfile docker-compose.yml
scp -i "$K" /tmp/sp-src.tgz root@119.13.125.127:/tmp/
ssh -i "$K" root@119.13.125.127 'cd /opt/smartpress && tar -xzf /tmp/sp-src.tgz && \
    chown -R smartpress:smartpress /opt/smartpress && systemctl restart smartpress'
```

首次开机的完整装机流程见 `deploy/provision-hkg.sh`（apt 依赖、NodeSource 22.x、
BtbN 静态 FFmpeg、`smartpress` 用户与目录）。

## 验证命令

```bash
curl -sS https://119.13.125.127/api/health | python3 -m json.tool
curl -sS https://119.13.125.127/api/providers
curl -s -o /dev/null -w '%{http_code} -> %{redirect_url}\n' http://119.13.125.127/
ssh -i "$K" root@119.13.125.127 'systemctl is-active smartpress nginx certbot-renew.timer; ss -tlnp | grep -E ":(80|443|3000)"; ufw status numbered'
ssh -i "$K" root@119.13.125.127 'cd /opt/smartpress && node --test'
```

证书与续期体检：

```bash
ssh -i "$K" root@119.13.125.127 'certbot certificates; systemctl list-timers certbot-renew.timer --no-pager'
echo | openssl s_client -connect 119.13.125.127:443 -alpn h2 2>/dev/null | openssl x509 -noout -issuer -dates -ext subjectAltName
ssh -i "$K" root@119.13.125.127 'journalctl -u certbot-renew -n 30 --no-pager'
```

临期（默认 6 天里剩不到 2 天）时手动补签：

```bash
ssh -i "$K" root@119.13.125.127 'certbot renew --no-random-sleep-on-renew && systemctl reload nginx'
```

若证书链断了（例如实例重建后 EIP 变了），SAN 会和实际 IP 不符，浏览器报
`ERR_CERT_COMMON_NAME_INVALID`，此时重跑 `bash /opt/smartpress/deploy/setup-https.sh`
即可用新 IP 重新签发。

# SmartPress 華為雲部署教學

本教學對應 SmartPress `v0.10.0`，使用華為雲香港區域 `ap-southeast-1`。目標是把現有 v5-r2 ResNet18 模型部署到 ModelArts，再將 ECS 上的 SmartPress 接入模型，最後用 Nginx 提供公網 MVP。

## 1. 架構與費用原則

```text
瀏覽器
  │ HTTP :80
  ▼
EIP 159.138.31.197
  ▼
Nginx :80
  ▼
127.0.0.1:3000
  ▼
Node.js SmartPress
  ├─ FFmpeg／FFprobe：真正壓縮、SSIM、VMAF
  ├─ ModelArts：七類圖片語意分類
  └─ Edu VLM API：按需深度語意分析
```

建議資源：

| 資源 | 建議設定 |
|---|---|
| ECS | 按量計費，`c6.large.2`，2 vCPU／4 GiB |
| 系統碟 | 40 GiB GPSSD |
| EIP | 5 Mbps，按流量計費 |
| ModelArts | 公共資源池，CPU 2 vCPU／8 GiB，1 副本 |
| 自動停止 | 開啟，先設 1 小時 |
| 預算 | USD 20 是上限，不是花費目標 |

ModelArts 在線服務即使沒有推論請求，運行期間仍會消耗計算資源。測試完成後應停止服務；ECS、EIP、EVS、OBS 要分開核對，不要假設刪除 ECS 就會自動清理全部資源。

## 2. 部署 ModelArts v5-r2

### 2.1 確認模型檔案

模型 OBS 目錄：

```text
obs://smartpress-modelarts-20261126/output/partial-finetune-v5-r2/model/
```

目錄應包含：

```text
resnet18.pt
inference.py
customize_service.py
config.json
```

`config.json` 定義 PyTorch 圖像分類模型及七個類別。模型必須與 ModelArts 服務處於同一區域。

如果換到新帳號，先把整個模型目錄上傳到同一區域的 OBS。若需要在模型資產列表保留模型，可在 ModelArts「模型管理」中导入模型；新版在線服務部署頁亦可直接選擇「自訂模型」並填寫 OBS 路徑。本教學採用後者，與本次實際部署方式一致。

### 2.2 建立線上服務

登入 [ModelArts 控制台](https://console.huaweicloud.com/modelarts/?region=ap-southeast-1)，選擇香港區域及正確工作空間，進入「模型推理 > 在線推理」，按實際頁面選擇「部署在線服務」。

服務資訊建議：

| 欄位 | 值 |
|---|---|
| 服務名稱 | `smartpress-resnet18-v5-r2` |
| 服務類型 | 其他 |
| 自動停止 | 開啟，1 小時 |
| 服務接入方式 | 預設 |
| 外部協議 | HTTPS |
| 認證方式 | API KEY 認證 |

部署配置建議：

| 欄位 | 值 |
|---|---|
| 部署名稱 | `smartpress-v5-r2-deploy` |
| 資源池 | 公共資源池 |
| 副本數 | `1` |
| 單副本資源實例數 | `1` |
| 單元模式 | 基礎模式 |
| 模型來源 | 自訂模型 |
| 儲存類型 | 物件儲存 OBS |
| 儲存地址 | 上述 `obs://.../model/` |
| 掛載路徑 | `/home/ma-user/smartpress-model/` |
| 規格 | CPU 2 vCPU／8 GiB，x86 |
| 鏡像 | `pytorch_2_1`，PyTorch 2.1／Python 3.10／Ubuntu 22.04 x86_64 |
| 容器協議 | HTTP |
| 容器端口 | `8080` |
| 健康檢查 | 啟動／就緒探針，路徑 `/health` |

若使用專案內的 `inference.py` 作為啟動入口，啟動命令可使用：

```bash
python3 /home/ma-user/smartpress-model/inference.py \
  --model-dir /home/ma-user/smartpress-model \
  --host 0.0.0.0 \
  --port 8080
```

`inference.py` 會輸出 SmartPress 可解析的 `predicted_label` 和 `scores`。建立後等待服務狀態變成「運行中」。

### 2.3 建立並綁定 API Key

在「模型推理 > 在線推理」頁：

1. 切換到「API Key 授權管理」。
2. 建立 API Key。
3. 若授權範圍選「指定在線服務」，再按「綁定」，選取 `smartpress-resnet18-v5-r2`。
4. 從建立時自動下載的 CSV 中取得 `api_key` 欄位。

API Key 等同密碼：只可直接填進本機或 ECS 的 `.env`，不要貼到聊天、截圖、Git、日誌、job 或 report。若使用 IAM Token 替代方案，Token 亦按相同規則處理。

### 2.4 直接測試模型

在服務「基本資訊」複製「呼叫 URL」。本次服務的 URL 格式為：

```text
https://<推論IP>/v2/infer/<SERVICE_ID>
```

在本機終端測試，避免把 Key 寫進命令歷史：

```bash
read -r -s -p "ModelArts API Key: " MODELARTS_API_KEY; echo
curl --fail-with-body -k \
  -F "images=@/path/to/test.jpg" \
  -H "Authorization: Bearer ${MODELARTS_API_KEY}" \
  "https://<推論IP>/v2/infer/<SERVICE_ID>"
unset MODELARTS_API_KEY
```

成功回應應類似：

```json
{
  "predicted_label": "nature_detail",
  "scores": [
    {"label": "nature_detail", "score": 0.6155194}
  ]
}
```

`-k` 只適用於目前 IP 端點的憑證主機名不符問題。正式環境應使用有效域名和憑證，並不要關閉 TLS 驗證。

## 3. 建立 ECS 基礎環境

### 3.1 安全群組

先建立 ECS、40 GiB GPSSD 和按流量計費 EIP。安全群組只開放：

| 端口 | 來源 |
|---|---|
| TCP 80 | 測試所需公開存取 |
| TCP 22 | 僅你的固定管理 IP，例如 `你的公網IP/32` |

不要公開 `3000`。SmartPress 只監聽本機，由 Nginx 反向代理。

### 3.2 SSH 與系統套件

使用你的私鑰登入，私鑰內容不要貼到聊天：

```bash
ssh -i /path/to/private-key root@159.138.31.197
```

在 ECS 執行：

```bash
apt-get update
apt-get install -y ca-certificates curl gnupg nginx nano xz-utils

if ! command -v node >/dev/null 2>&1 || \
   [[ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

node --version
nginx -v
```

### 3.3 上傳 SmartPress

在本機專案目錄執行：

```bash
tar -czf /tmp/smartpress-deploy.tgz \
  server.mjs package.json public src deploy .env.example

scp -i /path/to/private-key \
  /tmp/smartpress-deploy.tgz root@159.138.31.197:/tmp/
```

在 ECS 建立服務帳戶及目錄：

```bash
id smartpress >/dev/null 2>&1 || \
  useradd --system --home-dir /opt/smartpress --shell /usr/sbin/nologin smartpress

install -d -o smartpress -g smartpress -m 0750 \
  /opt/smartpress /opt/smartpress/data

tar -xzf /tmp/smartpress-deploy.tgz --no-same-owner -C /opt/smartpress
chown -R smartpress:smartpress /opt/smartpress
```

### 3.4 安裝完整 FFmpeg

Ubuntu 套件庫的 FFmpeg 也可用，但版本及編碼器可能不同。若要重現目前 ECS 的 H.264／H.265／AV1／VMAF 環境，可安裝靜態 GPL 建置：

```bash
curl -fL \
  https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-n8.1-latest-linux64-gpl-8.1.tar.xz \
  -o /tmp/ffmpeg.tar.xz

tar -xJf /tmp/ffmpeg.tar.xz -C /opt
ln -sfn /opt/ffmpeg-n8.1-latest-linux64-gpl-8.1/bin/ffmpeg /usr/local/bin/ffmpeg
ln -sfn /opt/ffmpeg-n8.1-latest-linux64-gpl-8.1/bin/ffprobe /usr/local/bin/ffprobe

ffmpeg -version
ffmpeg -hide_banner -encoders | grep -E 'libx264|libx265|libsvtav1|libaom-av1'
ffmpeg -hide_banner -filters | grep -E 'ssim|libvmaf'
```

`grep` 應能找到 H.264、H.265、至少一種 AV1 編碼器，以及 SSIM／VMAF。

## 4. 設定 `.env`

建立只有服務帳戶可讀的設定檔：

```bash
install -m 0600 -o smartpress -g smartpress \
  /dev/null /opt/smartpress/.env

sudo -u smartpress nano /opt/smartpress/.env
```

填入以下內容。尖括號部分必須換成你的實際值：

```dotenv
PORT=3000
MAX_UPLOAD_MB=250
MAX_CONCURRENT_JOBS=1
ENABLE_VMAF=1
# 快速驗證預設使用 3 × 10 秒均勻片段，VMAF 每 2 幀計算。
# 需要比賽證據時可選 full；頁面進階設定亦可逐次切換。
QUALITY_MODE=fast
VMAF_THREADS=2

MODELARTS_AUTH_TYPE=api-key
MODELARTS_ENDPOINT=https://<推論IP>/v2/infer/<SERVICE_ID>
MODELARTS_API_KEY=
MODELARTS_INPUT_FIELD=images
MODELARTS_TIMEOUT_MS=35000
MODELARTS_SAMPLE_FRAMES=3
MODELARTS_MODEL_ID=<MODEL_ASSET_ID>
MODELARTS_SERVICE_ID=<SERVICE_ID>

# 目前 IP 端點憑證主機名不符時才使用；正式環境應改為 0。
MODELARTS_INSECURE_TLS=1

# 可選：Edu VLM 按需深度分析
EDU_API=
EDU_VLM_ENDPOINT=https://w2.edu101.com/v1/chat/model
EDU_VLM_MODEL=qwen3.8-27b
EDU_VLM_TIMEOUT_MS=35000
EDU_VLM_TRIGGER_CONFIDENCE=0.55
EDU_VLM_TRIGGER_AGREEMENT=0.67
EDU_VLM_SAMPLE_FRAMES=3
```

注意：倉庫中的 `.env.example` 可能保留舊服務 ID，部署新服務時必須覆蓋 `MODELARTS_ENDPOINT`、`MODELARTS_SERVICE_ID` 和 `MODELARTS_MODEL_ID`。`.env` 已在 `.gitignore` 中，不要移除該規則。

如果採用 Token 認證，改為：

```dotenv
MODELARTS_AUTH_TYPE=token
MODELARTS_TOKEN=
```

Token 同樣不可顯示、記錄或提交。

## 5. 設定 systemd 與 Nginx

專案已包含 `deploy/smartpress.service` 和 `deploy/nginx-smartpress.conf`。在 ECS 執行：

```bash
install -m 0644 /opt/smartpress/deploy/smartpress.service \
  /etc/systemd/system/smartpress.service

install -m 0644 /opt/smartpress/deploy/nginx-smartpress.conf \
  /etc/nginx/sites-available/smartpress

rm -f /etc/nginx/sites-enabled/default
ln -sfn /etc/nginx/sites-available/smartpress /etc/nginx/sites-enabled/smartpress

nginx -t
systemctl daemon-reload
systemctl enable nginx smartpress
systemctl restart smartpress nginx

systemctl is-active nginx smartpress
```

Nginx 設定重點：

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    client_max_body_size 300m;
    proxy_request_buffering off;
    proxy_buffering off;
}
```

完整檔案還包含安全標頭及較長的壓縮逾時時間。

## 6. 設定 UFW

把 `你的公網IP` 換成目前 SSH 連線的固定來源 IP：

```bash
ufw default deny incoming
ufw default allow outgoing
ufw allow from 你的公網IP/32 to any port 22 proto tcp
ufw allow 80/tcp
ufw --force enable
ufw status numbered
```

開啟 UFW 前必須先允許目前 SSH 來源，否則可能把自己鎖在門外。安全群組和 UFW 兩層都應限制 SSH。

## 7. 驗證部署

ECS 本機：

```bash
curl -fsS http://127.0.0.1/api/health
```

公網：

```bash
curl -fsS http://159.138.31.197/api/health
```

正常回應的重點：

```json
{
  "ok": true,
  "service": "smartpress",
  "version": "0.10.0",
  "modelArts": {"configured": true},
  "eduVlm": {"configured": true}
}
```

`eduVlm.configured` 只有在填入 `EDU_API` 後才會是 `true`。

瀏覽器打開：

```text
http://159.138.31.197
```

功能驗證順序：

1. 先測 `features`，確認 FFmpeg 壓縮、SSIM、下載及閉環重編。
2. 影片測 VMAF；圖片不適用 VMAF，`null` 不代表影片量度失敗。
3. 測 `edu-only`，確認 Edu VLM 按需呼叫。
4. 啟動 ModelArts 後測 `modelarts-only`。
5. 測 `v4-modelarts` 和 `modelarts-edu`，確認混合策略及低信心度觸發。

ModelArts 停止時，`features` 和 `edu-only` 仍可使用；三個 ModelArts 策略會因端點不可用而失敗，這是預期行為。

## 8. 停止與清理

### 只暫停，保留之後重用

在 ModelArts「在線推理」列表停止 `smartpress-resnet18-v5-r2`，然後核對：

```text
service status    = STOPPED
deployment status = STOPPED
traffic ratio     = 0.00%
running replicas  = 0
```

若 Console 的停止按鈕不可用，先重新整理或從服務列表重試。本服務曾出現 deployment-level stop 被拒絕、但 service-level stop 成功的情況；不要為此把 Cookie、Token 或 API Key 拿出瀏覽器。

重新測試時，再次啟動同一部署即可，ECS `.env` 毋須修改。

### 完全清理

只有明確授權後才刪除。刪除前確認是否還需要模型和測試證據：

1. 停止或刪除 ModelArts 線上服務。
2. 如不再需要，刪除 ModelArts 模型資產。
3. 如不再需要，刪除 OBS 模型及資料。
4. 如不再需要 MVP，刪除 ECS。
5. 分開檢查並刪除 EIP、EVS 系統碟及其他殘留資源。
6. 到費用中心核對現金支付、代金券抵扣和產品分項。

當月費用可能有延遲，應以賬單中心及月結資料為準。

## 9. 常見問題

| 問題 | 檢查方向 |
|---|---|
| ModelArts 策略不可選或回 503 | `.env` 是否設定 endpoint、認證及 Key；修改後重啟 `smartpress` |
| `fetch failed` | 服務是否 `RUNNING`；URL 是否完整；IP 端點是否需暫時設定 `MODELARTS_INSECURE_TLS=1` |
| 401／403 | API Key 是否建立、是否綁定此服務、`Authorization: Bearer` 格式是否正確 |
| 400 或找不到圖片 | multipart 欄位名必須是 `images` |
| 上傳失敗或 Nginx 413 | `MAX_UPLOAD_MB` 與 Nginx `client_max_body_size` 是否足夠 |
| Nginx 502 | `systemctl status smartpress`、Port 3000、`.env`、應用日誌 |
| FFmpeg 找不到 | `/usr/local/bin/ffmpeg` 是否存在，PATH 是否包含 `/usr/local/bin` |
| AV1 不可用 | `ffmpeg -encoders` 是否有 `libsvtav1`、`libaom-av1` 或 `librav1e` |
| VMAF 沒有結果 | 影片是否啟用 `ENABLE_VMAF=1`；圖片本來就不適用 VMAF |
| 壓縮很久 | 先確認 `QUALITY_MODE=fast`；長片完整 VMAF、AV1 或 Target Size 兩次編碼會明顯較慢；多人使用時 `MAX_CONCURRENT_JOBS=1` 會排隊 |

查看服務狀態及日誌：

```bash
systemctl status smartpress --no-pager
journalctl -u smartpress -n 100 --no-pager
nginx -t
```

日誌不應包含 API Key、Token、Cookie 或私鑰。

## 10. 本次實際部署識別資料

以下不是認證憑證，可在自己的比賽證據中記錄：

| 項目 | 值 |
|---|---|
| 區域 | `ap-southeast-1` |
| Model asset | `smartpress-resnet18-v5-r2` |
| Model asset ID | `a5e5b372ba7505bbde93023c7a3b5f38` |
| Service | `smartpress-resnet18-v5-r2` |
| Service ID | `009f4a31-d3fd-4068-997f-8d07490afb34` |
| Deployment | `smartpress-v5-r2-deploy` |
| Deployment ID | `cc52da82-fcd8-4fc8-8ae8-8d07490afb34` |
| ECS | `smartpress-ecs`，`c6.large.2` |
| EIP | `159.138.31.197` |
| 公網 MVP | `http://159.138.31.197` |

目前是 HTTP MVP，適合測試及比賽演示。正式公開服務應加上域名、HTTPS、存取控制、監控和備份。

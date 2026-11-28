# SmartPress 比賽證據摘要

- 整理日期：2026-11-27
- 目的：區分已驗證能力、開發集結果、未見集結果、synthetic Demo 同尚未完成嘅華為 ECS 證據，避免答辯時將局部結果講成普遍結論。
- 畫質門檻：SSIM ≥ 0.97；有 VMAF 分數時 VMAF ≥ 90。缺少 SSIM 視為失敗；缺少 VMAF 可忽略。
- 所有大小均為實際輸出位元組；所有 SSIM／VMAF 均為壓縮後實測，不是模型預測。

## 1. 一句話結論

SmartPress 已完整串起「內容分析 → 可解釋參數推薦 → CPU／FFmpeg 編碼 → 實際大小核對 → SSIM／VMAF 驗證 → 未達標重試」，並已用真實 ModelArts 推論做語意實驗；但現有證據唔支持「AI 普遍更細」或「ModelArts 普遍提升壓縮」。最穩固嘅賣點係可驗證嘅大小／畫質取捨、封閉式目標大小控制同誠實披露負面結果。華為 ECS 壓縮執行證據仍未完成。

## 2. 證據地圖

| 證據 | Corpus | 語意推理 | 壓縮執行 | 可支持嘅講法 | 不可支持嘅講法 |
|---|---|---|---|---|---|
| 自動回歸測試 | 本地測試素材 | 部分使用明確 mock | 本地 FFmpeg，多項真實編碼 | 程式流程、錯誤處理、閉環邏輯可用 | 語意準確率、雲端性能 |
| Target Size／Codec Auto controlled benchmark | Development corpus | 唔涉及 ModelArts | 本機 Apple M1／FFmpeg | 指定大小同 codec 自動選擇嘅開發集控制實驗 | 未見集或 ECS 泛化 |
| ModelArts development ablation | 26 條：23 real＋3 synthetic | 真實 ModelArts | 本機 FFmpeg | 三種策略嘅開發集對照 | 未見集準確率 |
| ModelArts unseen holdout | 21 條真实影片，0 synthetic | 真實 ModelArts，63 幀 | 本機 FFmpeg | 未見集語意分類及壓縮取捨 | ECS 執行、全片人工標註準確率 |
| 一鍵 Demo | 6 條 synthetic | 真實 ModelArts | 本機 FFmpeg | 端到端操作同目標大小流程 | 真實內容泛化、全部畫質合格 |
| ECS benchmark | 尚未執行 | 不適用 | **未驗證** | 只能列為待完成 | 不可聲稱華為雲壓縮已完成 |

## 3. Target Size／Codec Auto：開發集閉環證據

來源：[target-size-benchmark.md](target-size-benchmark.md)、[target-size-benchmark.json](target-size-benchmark.json)。

- 環境：本機 darwin arm64／Apple M1／FFmpeg 9.0.2，VMAF filter 可用；repetitions = 1。
- Corpus：development corpus，5 條影片、15 個 target；target 必須大於 1 MiB 且細於原片。
- 完成：30 個方法、0 失敗；15 對 closed-loop vs fixed-budget 可比對，**7 勝／8 和／0 負**。
- 0.70 ratio：4 條可跑；0.50 ratio：1 條可跑；0.30 ratio：5 條全部因 target 條件被 skip，唔可以當成成功或失敗。
- AV1 fixed-budget target hit：**0/5**；AV1 closed-loop：**5/5**。0.70 AV1 fixed 中位超出 15.4%，closed-loop 為 0%；平均 attempts 由 1.00 增至 2.00。
- 0.50 H.264／H.265 雖然 closed-loop 命中大小，但該唯一案例 SSIM 未達 0.97；**命中 target 不等於畫質合格**。
- 0.70 H.264／H.265 大部分為 tie；唔應講成 closed-loop 全面優勝。
- Two-pass 的兩次 FFmpeg pass 計為 1 個 encoding attempt；AV1 使用 single-pass fallback。

呢組係目前 Target Size 最強控制證據，但仍然屬於 **local development evidence**，唔係 unseen holdout，亦唔係 ECS evidence。

## 4. 真實 ModelArts development ablation

來源：[benchmark-summary-modelarts.json](benchmark-summary-modelarts.json)。

- 26 條素材：23 real＋3 synthetic；3 repetitions；78 次 ModelArts calls；總素材長度 134.06 秒。
- v4、Hybrid、ModelArts-only 的 balanced quality pass 均為 26/26。
- 語意 intervention：13；strict failure-to-pass rescue：0；Pareto improvement：0；both-pass tradeoff：13。
- 開發集分類：21 條有 category proxy label，accuracy **95.2%**，macro-F1 **0.951020**。
- 開發集分類標籤屬於 category-derived proxy，並非獨立人工逐幀標註。

| 方法 | 中位輸出 bytes | 中位縮減率 | 中位 SSIM | 中位 VMAF | Quality pass | 中位 analysis＋encoding ms |
|---|---:|---:|---:|---:|---:|---:|
| Preset CRF 23 | 333,884.5 | 50.847% | 0.988026 | 95.176 | 24/26 | 286.2 |
| Fixed 700 kbps ABR | 414,749.5 | 23.502% | 0.992247 | 96.106 | 18/26 | 328.5 |
| SmartPress v4 | 380,829.5 | 41.309% | 0.989961 | 95.935 | 26/26 | 379.1 |
| v4＋ModelArts | 404,475.5 | 39.148% | 0.990286 | 96.289 | 26/26 | 949.6 |
| ModelArts-only | 452,894 | 32.386% | 0.989691 | 96.216 | 26/26 | 860.9 |

開發集 95.2% 唔可以同未見集 52.4% 混為一談；兩者差距本身反映開發集結果可能過度樂觀。

## 5. 真實 ModelArts unseen holdout：21 條真实影片

來源：[benchmark-holdout-modelarts-summary.md](benchmark-holdout-modelarts-summary.md)、[benchmark-holdout-modelarts.json](benchmark-holdout-modelarts.json)、[semantic-rescue-holdout-summary.md](semantic-rescue-holdout-summary.md)。

### 5.1 Corpus 與執行來源

- 21 條真实影片，0 synthetic；source-clip-level 分離。
- 已核對 development 與 holdout 的 source URL 和 local input path 沒有重疊；holdout 的 sourceClipId 全部唯一。**沒有聲稱做過 perceptual duplicate detection**。
- 21 條全部有 source、licence、licence URL、attribution，並標記允许 evaluation 及再分發 derived clips。
- 真實 ModelArts real-time inference；每片 3 幀，共 63 幀；Hybrid 同 ModelArts-only 共用同一 inference，mismatch = 0。
- 編碼、SSIM、VMAF 均在本機 darwin arm64／Apple M1／FFmpeg 9.0.2 執行；`declaredExecutionEnvironment = local-unverified`，`cloudEvidence = null`。
- repetitions = 1；21 條屬小樣本，配對差嘅顯著性只作探索性參考。
- ModelArts 連線使用 API Key；本次 endpoint 的 TLS verification 為 **disabled**，只適用於是次測試，唔可當成生產安全設定。

### 5.2 五組方法統一比較

以下數字由五組 JSON 重新計算，不混用 baseline-only 的另一次執行。

| 方法 | n | 中位輸出 bytes | 中位縮減率 | 中位 SSIM | 中位 VMAF | Quality pass | 中位 encoding ms | 中位 analysis ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Preset CRF 23 | 21 | 1,777,938 | 58.256% | 0.984127 | 94.695421 | 21/21 | 1,302.0 | — |
| Fixed 700 kbps ABR | 21 | 806,557 | 82.920% | 0.962218 | 83.720676 | 5/21 | 1,113.3 | — |
| SmartPress v4 | 21 | 2,403,090 | 44.401% | 0.990587 | 96.288942 | 21/21 | 1,374.1 | 225.2 |
| v4＋ModelArts | 21 | 2,403,090 | 43.967% | 0.990896 | 96.375333 | 21/21 | 1,336.8 | 1,129.7 |
| ModelArts-only | 21 | 2,371,678 | 46.998% | 0.989454 | 95.439401 | 21/21 | 1,215.4 | 904.5 |

### 5.3 配對結果：大小與畫質取捨

- **SmartPress v4 vs Preset CRF 23**：0 條較細、21 條較大；中位 +629,920 bytes；中位 SSIM +0.003754、VMAF +1.300527。結論：v4 以較大輸出換取較高實測畫質，唔係普遍更細。
- **SmartPress v4 vs Fixed 700 kbps**：2 條較細、19 條較大；fixed 只有 5/21 通過畫質門檻。結論：fixed 明顯更細，但經常不符合 balanced quality gate。
- **Hybrid vs v4**：0 條較細、16 條相同、5 條較大；中位大小差 = 0。5 次改參全部是「更大但 SSIM／VMAF 更高」。
- **ModelArts-only vs v4**：13 條較細、8 條較大；中位 -20,206 bytes，但中位 SSIM -0.000271、VMAF -0.375815。探索性 two-sided exact sign test p = 0.383310；ties 排除，未做 multiple-comparison correction，唔能聲稱有統計上明確嘅普遍大小優勢。
- **Hybrid vs v4** 的探索性 sign test p = 0.0625；ties 排除，未做 multiple-comparison correction。樣本細、ties 多，只可描述為未見集內觀察到 5 次保守語意改參。

### 5.4 語意救場與 tradeoff

- Semantic intervention：**5/21（23.8%）**。
- Strict failure-to-pass rescue：**0**。
- Quality regression：**0**。
- Quality gain without size increase：**0**。
- Pareto improvement：**0**。
- Both-pass tradeoff：**5**。
- Aligned intervention：3；conflicting intervention：2；2 次 conflict 都有 quality-metric improvement，說明語意標籤同壓縮風險並非一一對應。

| Clip | Alignment | Hybrid−v4 bytes | v4 CRF initial→final | Hybrid CRF initial→final | ΔSSIM | ΔVMAF |
|---|---|---:|---|---|---:|---:|
| Traffic chaos | aligned | +569,527 | 20→19 | 20→19 | +0.002555 | +0.845332 |
| Miami International Airport June 2024 VID (0) | aligned | +421,859 | 19→18 | 19→18 | +0.000914 | +0.273898 |
| Wikimania 2026 Volunteer Union Solidarity - No Captions | aligned | +458,737 | 19→18 | 19→18 | +0.001476 | +0.140431 |
| Hunt and peck typing - Monkeytype benchmark | conflict | +202,825 | 22→21 | 22→21 | +0.002028 | +0.650007 |
| Speed typing with dvorak | conflict | +152,211 | 22→21 | 22→21 | +0.000980 | +0.767112 |

是次 21 條都沒有 quality-driven CRF refinement；上表 CRF 變化來自語意策略，不是閉環畫質重試。

### 5.5 未見集語意分類

- Accuracy：**52.4%**。
- Macro-F1：**0.533766**。
- 21 條均為 category-derived proxy label，不是人工逐幀 ground truth。
- `nature_detail` recall = 0/5；`text_screen` = 3/3；`high_motion` = 2/2；`city_motion` recall = 1/4；`crowd_motion` recall = 3/4；`low_light` recall = 2/3。
- 真實推論已證明整合可行，但未見集語意泛化弱；Hybrid 的 conservative gating 因此冇讓 conflict／low-confidence 語意覆蓋 v4 實測特徵。

## 6. Synthetic 一鍵 Demo

來源：[Demo summary.json](demo-results/2026-11-27T06-23-06-826Z-e70c126d/summary.json)。

- 6/6 jobs 完成，0 失敗；6/6 target pass；quality pass 只有 **2/6**。
- 6 條全部 synthetic，但 semantic provider 全部為真實 `huawei-modelarts`。
- 文字／PPT 的 H.264、H.265 兩條通過 SSIM 同 VMAF。
- 暗光夜景兩條 VMAF 合格，但 SSIM 分別為 0.888369、0.880988，未達 0.97。
- 高動態兩條被 ModelArts 分類為 `low_light`，SSIM 分別為 0.958669、0.960026，亦未達 0.97。
- 呢組只證明端到端流程、實際目標大小核對及真實 ModelArts 接入；唔可以隱藏 synthetic 高動態誤分類或畫質失敗。

## 7. 長影片抽樣與畫質覆蓋率

- 超過 90 秒的影片均勻抽取 12 個時間點；十分鐘影片的時間點覆蓋約 95.83%。
- 畫質驗證超過 90 秒時最多均勻取 6 段，每段最多 30 秒，指標按時長加權。
- 十分鐘影片最多量測約 180 秒，即約 **30% 時長**；唔可以講成「十分鐘全片逐幀 SSIM／VMAF 驗證」。
- 長片試驗已納入回歸測試，但本比賽摘要沒有將它混入 21 條 unseen holdout 的統計。

## 8. ECS 缺口：目前不可聲稱已完成

- 沒有已驗證的 ECS benchmark 報告。
- ECS 的登入狀態、region、public IP、security group、刪除／recycle 狀態均未由 authenticated evidence 確認。
- 所有已引用壓縮結果均明確標記為本機執行；JSON 內 `cloudEvidence = null`。
- Target Size 的 controlled benchmark 亦只在本機完成，即使 Target Size 功能強大，都唔能講成 ECS closed-loop 證據。
- 因此現階段只可講「ModelArts 真實語意推理已接入；ECS 壓縮執行待驗證」。如果比賽要求核心壓縮必須由華為 ECS 執行，呢個係參賽資格上最關鍵的缺口。

## 9. ModelArts 測試後資源狀態

- 2026-11-27 約 14:50 CST，在已登入的 cn-north-4 console 再次查詢：
  - 新版服務列表：运行中 0、暂无服务资源。
  - 新舊管理 API service list：0。
  - 新舊 service overview：`service_num = 0`、`running_num = 0`。
  - 目標服務的新舊 detail API 均返回 HTTP 404。
- 由於列表同 detail 都搵唔到資源，**沒有發出盲目的 stop write**。
- 但 0 服務／404 只能證明目前不可存取，不能證明服務是已停止、已刪除、已遷移，或位於其他 project。請用戶在 ModelArts console 或帳單確認 `smartpress-linear-probe-v4` 已停止或刪除；未確認前不可聲稱清理完成。

## 10. 答辯可以點講

可以講：

- 「SmartPress 將內容分析、可解釋調參、CPU 編碼、實際輸出量測及閉環畫質驗證整合成完整流程。」
- 「在 21 條未見真实影片上，v4、Hybrid、ModelArts-only 全部通過 balanced quality gate；固定 700 kbps 只有 5/21。」
- 「Target Size closed-loop 在開發集 15 對控制實驗中取得 7 勝／8 和／0 負；AV1 target hit 由 fixed-budget 的 0/5 提升至 5/5。」
- 「真實 ModelArts 已執行 63 幀未見集推論，但分類準確率只有 52.4%，所以採用保守 hybrid gating，並誠實報告 0 次 strict rescue。」
- 「AI 的價值不是保證更細，而是將內容風險、用戶目標、可解釋參數及壓縮後實測結果連結起來。」

唔可以講：

- 「AI 推薦一定比 CRF 23 更細。」
- 「ModelArts 普遍提升壓縮質素或大小。」
- 「ModelArts 未見集準確率有 95.2%。」開發集同未見集必須分開。
- 「Target Size 已有未見集或 ECS 驗證。」
- 「十分鐘影片已做全片 SSIM／VMAF 量測。」
- 「華為 ECS 壓縮已完成。」
- 「Target hit 就等於 quality pass。」

## 11. 驗證紀錄

- `npm test`：**71 passed／0 failed／0 skipped**，包含真实 H.264／H.265／AV1 編碼、Target Size 閉環、ModelArts normalization／failure／credential redaction、長影片均勻抽樣等測試。
- Holdout source separation：development 21 條與 holdout 21 條的 source URL、local input path 均無重疊；holdout sourceClipId 全部唯一。
- Holdout provenance：21/21 有 evaluation permission、derived-clip redistribution permission、licence URL 同 attribution。
- 五組中位數及配對差已由 `benchmark-holdout-modelarts.json` 重新計算。
- 新比賽摘要已檢查不含 API Key、token、cookie、Authorization header、Access Key／Secret Key 或帳號識別資料。

## 12. 相關檔案

- [Target Size benchmark Markdown](target-size-benchmark.md)
- [Target Size benchmark JSON](target-size-benchmark.json)
- [ModelArts development ablation JSON](benchmark-summary-modelarts.json)
- [ModelArts unseen holdout Markdown](benchmark-holdout-modelarts-summary.md)
- [ModelArts unseen holdout JSON](benchmark-holdout-modelarts.json)
- [Semantic rescue holdout Markdown](semantic-rescue-holdout-summary.md)
- [Semantic rescue holdout JSON](semantic-rescue-holdout-summary.json)
- [Synthetic real-ModelArts Demo summary](demo-results/2026-11-27T06-23-06-826Z-e70c126d/summary.json)
- [Baseline-only holdout summary](benchmark-holdout-summary.md)
- [ECS benchmark launcher](../scripts/run-ecs-benchmark.mjs)

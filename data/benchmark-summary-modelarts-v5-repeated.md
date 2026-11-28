# SmartPress v5 多次 ModelArts 對照實驗

- 產生時間：2026-11-27T16:04:54.993Z
- 獨立程序運行：3 次；每次 26 條素材、repetitions=1
- 推論來源：Huawei ModelArts real-time inference
- ModelArts service ID：91c2edc2-919c-41fa-a028-e9cdeb2ecdfe
- 驗證：通過（同服務、同模型、同素材、同語料、真實推論）

> 注意：這是 development corpus，不是最終 unseen holdout；包含合成壓力測試及用戶提供素材，不可當作最終泛化證據。

## 每次運行摘要

| Run | 策略 | 素材數 | 壓縮後大小中位數 | 畫質達標率 | 重編率 | 分析 ms 中位數 | 編碼 ms 中位數 |
|---|---:|---|---:|---:|---:|---:|---:|
| 1 | SmartPress v4 | 26 | 372 KB | 100.0% | 7.7% | 98.2 | 283.4 |
| 1 | v4＋ModelArts | 26 | 395 KB | 100.0% | 3.8% | 613.6 | 317.5 |
| 1 | ModelArts-only | 26 | 442 KB | 100.0% | 3.8% | 508.7 | 329.0 |
| 2 | SmartPress v4 | 26 | 372 KB | 100.0% | 7.7% | 95.9 | 330.3 |
| 2 | v4＋ModelArts | 26 | 395 KB | 100.0% | 3.8% | 602.8 | 310.4 |
| 2 | ModelArts-only | 26 | 442 KB | 100.0% | 3.8% | 500.3 | 321.3 |
| 3 | SmartPress v4 | 26 | 372 KB | 100.0% | 7.7% | 97.8 | 313.9 |
| 3 | v4＋ModelArts | 26 | 395 KB | 100.0% | 3.8% | 623.7 | 317.0 |
| 3 | ModelArts-only | 26 | 442 KB | 100.0% | 3.8% | 532.2 | 328.5 |

## 跨运行穩定性（中位數；括號為最小值–最大值）

| 策略 | 大小中位數 | 大小縮減率 | SSIM | VMAF | 畫質達標率 | 重編率 | 分析 ms | 編碼 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| SmartPress v4 | 372 KB | 41.31% | 0.989961 | 95.9349 | 100.0% | 7.7% | 97.8（95.9–98.2） | 313.9（283.4–330.3） |
| v4＋ModelArts | 395 KB | 39.15% | 0.990156 | 96.0983 | 100.0% | 3.8% | 613.6（602.8–623.7） | 317.0（310.4–317.5） |
| ModelArts-only | 442 KB | 33.15% | 0.989261 | 96.1614 | 100.0% | 3.8% | 508.7（500.3–532.2） | 328.5（321.3–329.0） |

## 配對比較跨运行結果

| 比較 | 中位體積差 | 較細／較大／相同（各 run） | 中位 SSIM 差 | 中位 VMAF 差 | sign-test p 值範圍 |
|---|---:|---|---:|---:|---:|
| Hybrid vs v4 | 0 B | 4/8/14；4/8/14；4/8/14 | 0.000000 | 0.0000 | 0.3877 |
| ModelArts-only vs v4 | +10.0 KB | 10/15/1；10/15/1；10/15/1 | 0.000218 | 0.0998 | 0.4244 |
| Hybrid vs ModelArts-only | -2.4 KB | 14/8/4；14/8/4；14/8/4 | 0.000000 | 0.0000 | 0.2863 |

Sign test 屬探索性分析，未作多重比較校正，並假設 source clip 獨立；重複運行亦不代表新增獨立素材。

## ModelArts 語意分類

| Run | 有標籤素材 | Accuracy | Macro-F1 |
|---|---:|---:|---:|
| 1 | 21 | 85.7% | 0.8449 |
| 2 | 21 | 85.7% | 0.8449 |
| 3 | 21 | 85.7% | 0.8449 |
| 跨 run 中位數 | 21 | 85.7% | 0.8449 |

| 類別 | Precision 中位數 | Recall 中位數 | F1 中位數 | Support/run |
|---|---:|---:|---:|---:|
| nature_detail | 0.7500 | 1.0000 | 0.8571 | 3 |
| city_motion | 0.7500 | 1.0000 | 0.8571 | 3 |
| portrait | 1.0000 | 1.0000 | 1.0000 | 3 |
| high_motion | 1.0000 | 1.0000 | 1.0000 | 3 |
| low_light | 1.0000 | 0.6667 | 0.8000 | 3 |
| crowd_motion | 0.5000 | 0.3333 | 0.4000 | 3 |
| text_screen | 1.0000 | 1.0000 | 1.0000 | 3 |

## 逐條素材重複性

| 策略 | 輸出完全一致 | 壓縮大小一致 | 參數一致 | SSIM 一致 | VMAF 一致 | 單條最大編碼時間範圍 ms |
|---|---:|---:|---:|---:|---:|---:|
| SmartPress v4 | 26/26 | 26/26 | 26/26 | 26/26 | 26/26 | 373.0 |
| v4＋ModelArts | 26/26 | 26/26 | 26/26 | 26/26 | 26/26 | 1197.6 |
| ModelArts-only | 26/26 | 26/26 | 26/26 | 26/26 | 26/26 | 805.2 |

語意標籤跨 run 完全一致：26/26；最大信心分數範圍：0.00000000；最大幀一致度範圍：0.00000000。

## 歷史 v4 ModelArts 報告參考

- 來源：data/benchmark-results-modelarts.json
- 產生時間：2026-11-26T13:42:34.281Z
- Service ID：5f787046-b597-41b1-89ca-37378c62e96a

| 策略 | 歷史大小中位數 | v5 跨 run 大小中位數 | 歷史畫質達標率 | v5 跨 run 畫質達標率 |
|---|---:|---:|---:|---:|
| SmartPress v4 | 371.9 KB | 371.9 KB | 100.0% | 100.0% |
| v4＋ModelArts | 395.0 KB | 395.0 KB | 100.0% | 100.0% |
| ModelArts-only | 442.3 KB | 442.3 KB | 100.0% | 100.0% |

歷史語意分類：21 條，accuracy 95.2%，macro-F1 0.9510。

儲存預測描述性比較：歷史 v4 正確 20/21，v5 正確 18/21；改善 1 條、退化 3 條、標籤改動 4 條。

| 素材 | 期望類別 | 歷史 v4 預測 | v5 預測 | 歷史正確 | v5 正確 |
|---|---|---|---|---|---|
| nature_detail_waterfall_2213 | nature_detail | crowd_motion | nature_detail | 否 | 是 |
| night_tokyo_street_4451 | low_light | low_light | crowd_motion | 是 | 否 |
| water_crowds_rocky_coast_51502 | crowd_motion | crowd_motion | nature_detail | 是 | 否 |
| water_crowds_street_junction_4401 | crowd_motion | crowd_motion | city_motion | 是 | 否 |

此歷史報告並非與 v5 同批配對重跑，只可作背景參考，不可直接宣稱顯著提升或退化。

## 結果解讀

- 三次獨立程序的壓縮輸出、參數及畫質指標會先檢查是否完全一致；若一致，表示在相同本地 FFmpeg 環境下結果可重現，而非三次獨立素材實驗。
- Hybrid 沿用 v4 特徵作為基底，只對高信心且幀一致的語意結果做保守修正，因此預期有相當比例素材與 v4 完全相同。
- ModelArts-only 完全依賴語意先驗，需同時看分類準確率、每類 F1、壓縮大小及畫質，不可只憑單一 median 判斷優劣。
- 編碼時間包含一次閉環修正時會上升；分析時間則包含抽幀、網路推論及語意聚合。

## 限制

- Development corpus only; not final unseen-holdout evidence.
- The 26 clips include synthetic stress cases, one user-provided clip, one CC0 clip, and 21 licensed real-world clips.
- Only the 21 real-manifest clips have benchmark category labels for semantic accuracy and macro-F1.
- The same development sources informed model and policy development; source-clip-level independence is not established for this benchmark report.
- Three independent processes reduce process-level confounding but do not create 78 independent source clips.
- Encoding and analysis timings are local-machine measurements and are expected to vary with system load.
- Historical v4 ModelArts results are contextual and were not rerun in parallel with v5.

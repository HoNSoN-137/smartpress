# SmartPress 語義校正與壓縮敏感度實驗摘要

- 生成時間：2026-11-28T10:03:16.196Z
- 開發集：70 條唯一 source clips；最終 holdout：21 條。
- 其中 20 條開發素材加入已保存的真實 ModelArts 分數，不重複計入樣本。
- 模型選擇只使用開發集；holdout 不用於訓練、正則化、融合權重、CRF offset 或模型變體選擇。
- 所有新增輸出均由本機 FFmpeg 實際編碼，並計算實際位元組、SSIM 與 VMAF。
- qualityFloor 依既有閉環規則最多進行一次 CRF−2 重編；equalSize 不重編，以保留固定 v4 大小上限的意義。

## 1. ModelArts 錯例與泛化差距

| 集合 | 樣本 | Accuracy | 七類 Macro-F1 | 有支援類別 Macro-F1 | 缺席類別 |
|---|---:|---:|---:|---:|---|
| v5 development benchmark | 21 | 85.7% | 0.8449 | 0.8449 | — |
| 原始 ModelArts holdout | 21 | 52.4% | 0.4575 | 0.5338 | portrait |

錯例分析重點是 crowd_motion 與 low_light 的混淆，以及七選一場景標籤無法完整描述壓縮風險。因此新增 measured-features 屬性層；未獨立觀測的 faces、crowd、water、foliage、screenContent 等保持 unknown，不以類別先驗冒充實測。

## 2. 語義校正：實測特徵 softmax + ModelArts 分數融合

- 開發集選擇：5 折 source-clip out-of-fold；L2 = 0.01；融合權重 = 0。
- 最終模型在 70 條唯一開發素材上重新擬合，再對 holdout 評估一次。

| Holdout 方法 | 樣本 | Accuracy | 七類 Macro-F1 | 有支援類別 Macro-F1 | 缺席類別 |
|---|---:|---:|---:|---:|---|
| 原始 ModelArts | 21 | 52.4% | 0.4575 | 0.5338 | portrait |
| 實測特徵 only | 21 | 28.6% | 0.2619 | 0.3056 | portrait |
| 校正融合 | 21 | 52.4% | 0.4575 | 0.5338 | portrait |

本次開發集選擇的融合權重為 **0**。權重為 0 代表未選出優於原始 ModelArts 的融合；因此不能宣稱語義校正已提升分類效果。

## 3. 壓縮敏感度模型：開發集選擇

| 目標 | 變體 | Alpha | Offset | CRF MAE | 完全命中 | 安全違反 |
|---|---|---:|---:|---:|---:|---:|
| qualityFloor | measured | 1 | +0 | 0.86 | 71.4% | 4 failures |
| qualityFloor | learned-semantic | 100 | +0 | 1.14 | 50.0% | 4 failures |
| equalSize | measured | 100 | +0 | 0.14 | 92.9% | 1 violation |
| equalSize | learned-semantic | 10 | +0 | 0.43 | 78.6% | 2 violations |

- qualityFloor 最終選擇：**measured**。
- equalSize 最終選擇：**measured**。
- learned-semantic 變體在訓練與推論均使用 feature-only softmax 分數，避免開發資料缺少 ModelArts 分數造成 train/serve 不一致。
- qualityFloor CRF 分佈：16: 0，18: 0，20: 1，22: 2，24: 7，26: 26，28: 34；其中 34 條在最大格點 CRF 28，屬於格點內右側截尾。
- equalSize CRF 分佈：16: 0，18: 0，20: 21，22: 46，24: 3，26: 0，28: 0；未命中大小上限 0 條。
- qualityFloor 目標：同時滿足 SSIM ≥ 0.97、VMAF ≥ 90 的最高 CRF。
- equalSize 目標：輸出不大於 v4 baseline 的最低 CRF。

## 4. 最終 holdout：大小與畫質必須分開講

| 策略 | N | 平均輸出 | 平均縮減 | 平均 SSIM | 平均 VMAF | 畫質達標 |
|---|---:|---:|---:|---:|---:|---:|
| v4 | 21 | 3,062,190 B | 42.47% | 0.989878 | 96.328 | 21 / 21 |
| hybrid | 21 | 3,148,150 B | 40.63% | 0.990257 | 96.456 | 21 / 21 |
| modelArtsOnly | 21 | 2,697,670 B | 45.10% | 0.988904 | 96.156 | 21 / 21 |
| sensitivityQualityFloor | 21 | 1,872,689 B | 67.05% | 0.980698 | 92.641 | 18 / 21 |
| sensitivityEqualSize | 21 | 2,653,844 B | 49.39% | 0.988142 | 95.830 | 21 / 21 |

### 固定畫質門檻下比較 v4

- v4 達標 21 / 21；sensitivity qualityFloor 達標 18 / 21。
- qualityFloor 有 12 條觸發一次 CRF−2 重編；equalSize 不重編。
- qualityFloor 未達標案例：Cascade de Syratu；Waterfall in Huascaran National Park - Peru；Front view video of Kawaida Waterfall。
- 兩者均達標時，sensitivity 更小 18 條、相同 0 條、更大 0 條。
- 平均大小差 -42.95%；平均 SSIM 差 -0.009180；平均 VMAF 差 -3.688。

### 固定 v4 大小上限下比較畫質

- 大小上限命中 21 / 21（100.0%）；違反 0 條。
- 上限內至少一項畫質更高 2 條；SSIM 與 VMAF 兩項都更高 0 條；兩項都更低 13 條；兩項完全相同 6 條。
- 平均大小差 -11.35%；平均 SSIM 差 -0.001737；平均 VMAF 差 -0.498。

## 5. 結論口徑

本次配對結果：固定畫質門檻下更小 **18 / 21**；固定大小上限下兩項畫質都更高 **0 / 21**。這只能支持帶分母、帶失敗案例的描述，不能直接推成「AI 訓練令所有影片大小與畫質都提升」。
- qualityFloor 只有 18 / 21 通過，未滿足全量畫質門檻，不能稱為可行的固定畫質方案。
- equalSize 雖命中大小上限，但沒有影片同時提高 SSIM 與 VMAF，不能稱為「同尺寸更高畫質」。
- 因全量畫質與配對畫質收益均未成立，sensitivity 只保留為實驗模組，不接入線上 production strategy。

證據限制：21 條 source clips 樣本仍小；重複編碼不是獨立樣本；語義標籤是 category-derived proxy；本機 FFmpeg/CPU 結果不能直接外推到 ECS 或其他硬體。

## 6. 可重現命令

```bash
npm run analyze:semantic-errors
npm run build:sensitivity-data
npm run train:semantic-calibration
npm run train:sensitivity
npm run benchmark:sensitivity-holdout
node scripts/summarize-sensitivity-results.mjs
```

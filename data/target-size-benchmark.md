## SmartPress Target Size / Codec Auto Benchmark

- Corpus：**development corpus**；本機同 ECS 都唔係 unseen test。--full 加入完整 real-manifest 後仍屬 development corpus。
- 環境：**本機**（darwin arm64；Node v26.9.0）。
- FFmpeg：`ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers`；VMAF filter：available。
- 素材：`data/benchmark/flower.mp4`（MDN，CC0）；`data/benchmark/real-manifest.json`（Mixkit，3/21 條）；另有 1 條本腳本生成嘅 synthetic audio fixture。逐條 URL／license 見 JSON。
- 設定：ratios=0.7,0.5,0.3；repetitions=1；skip-av1=false；target 必須 >1 MiB 且 <原片。
- 畫質門檻：balanced SSIM≥0.97、VMAF≥90（有 VMAF 分數時；缺少 VMAF 沿用現有 SSIM 邏輯）。
- Cases：5 條影片／15 個 target；ready 5、skipped 10、failed 0。

| Cap | Codec arm | n F/C | 命中率 F/C | 中位超出比例 F/C | 中位 SSIM F/C | 中位 VMAF F/C | 平均 attempts F/C | Closed vs Fixed W/T/L |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 0.70 | compatibility-auto | 4/4 (skip 1 input) | 100.0%/100.0% | 0.0%/0.0% | 0.9815/0.9815 | 99.25/99.26 | 1.00/1.00 | 0/4/0 |
| 0.70 | storage-auto | 4/4 (skip 1 input) | 100.0%/100.0% | 0.0%/0.0% | 0.9784/0.9784 | 98.93/98.93 | 1.00/1.00 | 0/4/0 |
| 0.70 | storage-av1 | 4/4 (skip 1 input) | 0.0%/100.0% | 15.4%/0.0% | 0.9850/0.9783 | 99.58/99.13 | 1.00/2.00 | 4/0/0 |
| 0.50 | compatibility-auto | 1/1 (skip 4 input) | 100.0%/100.0% | 0.0%/0.0% | 0.9635/0.9652 | 97.74/97.95 | 1.00/2.00 | 1/0/0 |
| 0.50 | storage-auto | 1/1 (skip 4 input) | 100.0%/100.0% | 0.0%/0.0% | 0.9604/0.9624 | 97.43/97.71 | 1.00/2.00 | 1/0/0 |
| 0.50 | storage-av1 | 1/1 (skip 4 input) | 0.0%/100.0% | 28.7%/0.0% | 0.9748/0.9616 | 99.10/97.43 | 1.00/2.00 | 1/0/0 |
| 0.30 | compatibility-auto | 0/0 (skip 5 input) | —/— | —/— | —/— | —/— | —/— | 0/0/0 |
| 0.30 | storage-auto | 0/0 (skip 5 input) | —/— | —/— | —/— | —/— | —/— | 0/0/0 |
| 0.30 | storage-av1 | 0/0 (skip 5 input) | —/— | —/— | —/— | —/— | —/— | 0/0/0 |

- 結果：30 個方法完成、0 個方法失敗；closed-loop vs fixed 可比對 15 對。
- 命中率分母：成功完成嘅 runs。超出比例：max(0, actual-target)/target。Two-pass 嘅兩次 FFmpeg pass 計為 1 個 encoding attempt。
- W/T/L 規則：先看 target 是否命中；兩者都未命中時較小 overshoot 勝；兩者都命中時先看 balanced quality pass，再以 VMAF（欠缺則 SSIM）較高者勝；VMAF 差≤0.1 或 SSIM 差≤0.0005 視平。
- JSON：`data/target-size-benchmark.json`
- Markdown：`data/target-size-benchmark.md`

# 四样片四臂对照（本机实测）

测量时间：2026-11-29
代码版本：`v0.10.1`（含 expansion guard、preset 中性化、hybrid 分歧修复、target 画质重编）
测试环境：macOS / Node v24.21.0 / FFmpeg 9.0.2（libx264、libx265、libsvtav1、libvmaf）
参数：`goal=balanced`、`resolution=original`、`qualityMode=fast`、`codecProfile=compatibility`、`codec=auto`、`enableVmaf=true`

> ModelArts 与 Edu VLM 用**实测得到的真实标签回放**（label / confidence / frameAgreement 均取自 2026-11-28 公网 ECS 实测结果），因此本表可离线复现，不依赖云端服务状态。

## 样片

| 文件 | 原始大小 | 内容特征 |
|---|---|---|
| `bars8` | 12,782 B | 彩条，极低复杂度 |
| `h264-compat` | 80,507 B | 官方样片，320×180 |
| `mandel8` | 8,029,507 B | 1280×720 Mandelbrot，无限细节 |
| `notes8` | 1,238,065 B | 1280×720 暗底近平面（darkRatio 0.746、contrast 0.0018、entropy 0.116） |

## 结果

| 样片 | 策略 | 输出字节 | CRF | Preset | SSIM | VMAF | 画质门槛 | 体积增大 | 耗时 s |
|---|---|---|---|---|---|---|---|---|---|
| `bars8` | `features` | 12,768 | 23 | medium | 0.99992 | 97.92 | PASS | 否 | 1.8 |
| `bars8` | `v4-modelarts` | 12,768 | 23 | medium | 0.99992 | 97.92 | PASS | 否 | 1.7 |
| `bars8` | `modelarts-only` | 12,812 | 22 | medium | 0.99994 | 97.67 | PASS | **是** | 1.9 |
| `h264-compat` | `features` | 58,503 | 22 | medium | 0.99372 | 97.85 | PASS | 否 | 0.2 |
| `h264-compat` | `v4-modelarts` | 63,081 | 21 | medium | 0.99475 | 98.34 | PASS | 否 | 0.3 |
| `h264-compat` | `modelarts-only` | 63,081 | 21 | medium | 0.99475 | 98.34 | PASS | 否 | 0.3 |
| `mandel8` | `features` | 5,383,093 | 22 | medium | 0.99164 | 93.19 | PASS | 否 | 3.8 |
| `mandel8` | `v4-modelarts` | 5,383,093 | 22 | medium | 0.99164 | 93.19 | PASS | 否 | 4.0 |
| `mandel8` | `modelarts-only` | 5,383,093 | 22 | medium | 0.99164 | 93.19 | PASS | 是 | 4.0 |
| `notes8` | `features` | 992,823 | 21 | medium | 0.99324 | 87.04 | **FAIL** | 否 | 4.4 |
| `notes8` | `v4-modelarts` | 992,823 | 21 | medium | 0.99324 | 87.04 | **FAIL** | 否 | 4.9 |
| `notes8` | `modelarts-only` | 1,580,240 | 19 | medium | 0.99306 | 88.10 | **FAIL** | **是** | 5.5 |

## 字典序裁决（先过 gate → 再择小 → 平手归 `features`）

| 样片 | 胜出策略 | 相对 `features` | 翻转 |
|---|---|---|---|
| `bars8` | `features` | +0.00% | 否 |
| `h264-compat` | `features` | +0.00% | 否 |
| `mandel8` | `features` | +0.00% | 否 |
| `notes8` | `features` | +0.00% | 否 |

翻转率 0/4，净收益 0.00%。**本语料上第二臂没有收益，因此不实现双臂并行。**

## 关键结论

1. **`v4-modelarts` 在 4 条样片上有 3 条与 `features` 逐字节相同**（`bars8`、`mandel8`、`notes8`），仅在 `h264-compat` 上产生 −1 CRF 的差异（体积反而 +7.8%）。
   修复前为 4/4 完全相同（Δ 全部 = 0.00%）；修复后 `h264-compat` 已能分歧，但方向是「更保守→更大」，属于 5 次语义干预全为「更大但画质更高」的既定分布。
2. **`modelarts-only` 在本语料上全部劣于或不优于 `features`**：`bars8` 体积增大、`h264-compat` +7.8%、`notes8` +59.2%。
   修复后 preset 不再掉到 `fast`（原先是由语义标签的 motion 旗标触发），但纯语义路径仍缺少 v4 的复杂度判断，效果上限有限。
3. **`notes8` 三臂全部未过 balanced 门槛**（VMAF 87.0–88.1 < 90）。这是「暗部＋低对比／低细节」内容的固有边界，CRF 由 23 降到 21 只把 VMAF 从 85.3 拉到 87.0，边际收益接近零。系统已自动输出对应 limitation。
4. **`bars8` + `modelarts-only` 输出 12,812 B 大于原片 12,782 B**，已被 expansion guard 判为不可交付（`deliverablePassed: false`、`sizeGrowth: true`、UI 显示「文件变大，不建议采用」）。

## 复现方式

```bash
node test/semantic-divergence.test.mjs   # 语义分歧与 preset 中性化
node test/expansion-guard.test.mjs       # 体积增长拦截
node test/target-size-refine.test.mjs    # 目标大小下的画质重编
```

完整四臂脚本见本文件同目录生成逻辑：以 `CompressionQueue` 直接驱动 `features` / `v4-modelarts` / `modelarts-only` 三条策略，`modelArtsClient` 回放上表的 label / confidence / frameAgreement。

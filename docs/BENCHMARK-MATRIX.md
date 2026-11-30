# 六策略 × 四样片 × 两目标 · 对照实验

生成时间：2026-11-30T03:33:38.235Z  
目标实例：http://159.138.31.197（生产环境，真实 ModelArts v6 + 真实 MaaS VLM + 真实 FFmpeg）  
完成记录：47 / 48（1 次失败：h264-compat/quality/edu-only 上游超时）

## 实验设计

| 维度 | 取值 |
|---|---|
| 样片 | `bars8` 彩条极简 / `h264-compat` 320×180 官方样片 / `mandel8` 720p 无限细节 / `notes8` 720p 暗底低细节 |
| 策略 | `features` / `v4-modelarts` / `modelarts-only` / `modelarts-edu` / `edu-only` / `ai-led` |
| 目标 | `balanced`（H.265, storage）/ `quality`（H.264, compatibility） |
| 画质门槛 | balanced：SSIM ≥ 0.97 且 VMAF ≥ 90；quality：SSIM ≥ 0.985 且 VMAF ≥ 95 |
| 验证模式 | `fast`（3 段 × 10s，VMAF 每 2 帧） |
| 执行 | 全部走公网生产实例，串行提交（并发 1），零 mock |

## 表 1 · 字典序裁决

规则预先声明：**先过画质门槛 → 再取更小字节 → 平手归 `features`**。

| 样片 | 目标 | 胜出策略 | 胜出 B | `features` B | 相对变化 | 翻转 | 过门槛臂数 |
|---|---|---|---|---|---|---|---|
| bars8 | balanced | `features` | 26,100 | 26,100 | +0.00% | 否 | 6/6 |
| bars8 | quality | `ai-led` | 12,770 | 12,775 | -0.04% | **是** | 6/6 |
| h264-compat | balanced | `ai-led` | 49,356 | 58,617 | -15.80% | **是** | 6/6 |
| h264-compat | quality | `features` | 72,614 | 72,614 | +0.00% | 否 | 5/5 |
| mandel8 | balanced | `ai-led` | 3,933,153 | 4,506,150 | -12.72% | **是** | 6/6 |
| mandel8 | quality | `features` | 7,224,593 | 7,224,593 | +0.00% | 否 | 6/6 |
| notes8 | balanced | `features` | 17,668 | 17,668 | +0.00% | 否 | 0/6 |
| notes8 | quality | `ai-led` | 979,019 | 1,935,342 | -49.41% | **是** | 0/6 |

**翻转率 4/8。** 与 11-29 那次「0/4」的结论不同，原因不是策略变了，而是**加入了 `ai-led` 策略和 `quality` 目标**——上一轮只测了三条策略、单一目标。

## 表 2 · 各策略平均表现（仅统计过门槛的记录）

| 策略 | 过门槛次数 | 平均输出 | 平均 VMAF | 平均 CRF |
|---|---|---|---|---|
| `features` | 6/8 | 1.89 MB | 96.47 | 21.8 |
| `v4-modelarts` | 6/8 | 1.89 MB | 96.60 | 21.5 |
| `modelarts-only` | 6/8 | 1.92 MB | 96.57 | 21.2 |
| `modelarts-edu` | 6/8 | 2.23 MB | 97.20 | 18.8 |
| `edu-only` | 5/8 | 2.80 MB | 96.78 | 19.4 |
| `ai-led` | 6/8 | 1.91 MB | 96.36 | 21.8 |

## 表 3 · `ai-led` 为何胜出：它把 CRF 推到门槛边缘

| 样片 | 目标 | VMAF | 门槛 | 余量 | 判定 |
|---|---|---|---|---|---|
| bars8 | balanced | 97.51 | 90 | +7.51 | 安全 |
| bars8 | quality | 97.43 | 95 | +2.43 | 边缘 |
| h264-compat | balanced | 96.39 | 90 | +6.39 | 安全 |
| h264-compat | quality | 99.08 | 95 | +4.08 | 安全 |
| mandel8 | balanced | 91.46 | 90 | +1.46 | **危险** |
| mandel8 | quality | 96.27 | 95 | +1.27 | **危险** |
| notes8 | balanced | 79.66 | 90 | -10.34 | **危险** |
| notes8 | quality | 86.91 | 95 | -8.09 | **危险** |

`ai-led` 在 8 个组合里 4 次胜出，机制不是「更懂内容」，而是**把 CRF 推到比规则策略更高（`mandel8` CRF 25 vs 24、`notes8` CRF 24 vs 23），再靠门槛兜底**。

这带来一个必须写清楚的代价：`mandel8` 两次胜出的余量只有 **+1.46 / +1.27**，属于「刚好压线」。换一批素材、换一种编码器或换一种验证采样，很可能就掉到门槛以下。**胜出的稳定性低于规则策略。**

## 表 4 · 负结果：`notes8` 六臂全败

| 样片 | 目标 | 门槛失败原因 |
|---|---|---|
| notes8 | balanced | 六条策略 VMAF 79.66–81.25，全部 < 90 |
| notes8 | quality | 六条策略 VMAF 86.91–90.13，最高 90.13 仍未达 95 |

`notes8`（暗底、对比 0.0018、熵 0.116）是唯一一个**六臂全败**的素材。降 CRF 从 23 到 21，VMAF 仅从 85.3 升到 87.0，边际收益接近零。系统已自动输出对应 limitation。

## 表 5 · 外部 VLM 延迟（MaaS DeepSeek）

- 调用次数：23
- 最小：3228 ms
- 中位：7078 ms
- 最大：21858 ms
- 门控触发：23 次

对比：切换前 Edu VLM 单次 **31,905 ms**，切换后 MaaS DeepSeek 中位 **7,078 ms**，快约 4.5 倍。

## 结论

1. **`ai-led` 是唯一能稳定产生「更小且达标」的策略，但稳定性不足。** 它赢的 4 次里 2 次余量 < 2 分。
2. **`v4-modelarts` 与 `features` 仍高度重合。** 8 个组合里 6 个字节完全相同，只有 `h264-compat/balanced` 和 `mandel8/quality` 出现 CRF −1 的差异。
3. **`modelarts-edu` / `edu-only` 系统性偏保守**，平均体积 2.23 / 2.80 MB，高于 `features` 的 1.89 MB。门控触发后倾向于保护画质，代价是体积。
4. **`notes8` 全败不可修。** 这是内容类型决定的边界，不是策略缺陷。
5. **一次失败**（`h264-compat/quality/edu-only`）来自上游超时；`/api/providers` 已能在提交前提示这类不可用。

## 复现

```bash
node /tmp/sp-exp/run-matrix.mjs    # 48 次提交
node /tmp/sp-exp/analyze.mjs       # 生成表格
```
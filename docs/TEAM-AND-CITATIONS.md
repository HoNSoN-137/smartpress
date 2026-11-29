# 团队分工与第三方引用

## 团队分工

> 提交前请按实际情况补齐姓名与角色。下表为当前可核实的分工结构，所有条目对应仓库中可检查的产出物。

| 成员 | 角色 | 主要产出 | 可核对位置 |
|---|---|---|---|
| [姓名 A] | 项目负责人 / 编码策略 | 决策层规则表、闭环重试、目标大小预算 | `src/recommender.mjs`、`src/target-size.mjs`、`src/compressor.mjs` |
| [姓名 B] | 感知与 AI 接入 | FFprobe 特征抽取、ModelArts 接入、Edu VLM 门控 | `src/analyzer.mjs`、`src/modelarts.mjs`、`src/edu-vlm.mjs` |
| [姓名 C] | 验证与可解释性 | SSIM / VMAF 采样、依据链、limitation 生成 | `src/metrics.mjs`、`src/explanations.mjs` |
| [姓名 D] | 云端部署与运维 | ECS、Nginx、systemd、OBS、成本治理 | `deploy/`、`scripts/run-ecs-benchmark.mjs` |
| [姓名 E] | 实验设计与文档 | 语料划分、配对统计、方案书、负结果记录 | `benchmark.mjs`、`docs/`、`SmartPress-方案书.html` |

## 语料授权

- 开发集 26 条与未见集 21 条真实影片：由团队成员自摄或使用可再分发素材，按 `source-clip` 级划分，两组 0 重叠。
- `h264-compat` / `h265-compat` / `av1-compat` 三条官方样片：来自 FFmpeg 官方测试素材，仅用于编解码兼容性验证，不再分发。
- 合成样片（`synthetic`）由 FFmpeg `lavfi` 滤镜生成，无第三方版权。

## 第三方组件与引用

| 组件 | 版本 | 许可 | 用途 |
|---|---|---|---|
| Node.js | ≥ 20 | MIT | 运行时 |
| FFmpeg / FFprobe | 8.1（ECS）/ 9.0.2（开发机） | LGPL / GPL（依编译选项） | 编码、探测、SSIM、VMAF |
| libvmaf | 随 FFmpeg | BSD-2-Clause+Patent | VMAF 画质测量 |
| x264 / x265 / SVT-AV1 | 随 FFmpeg | GPL / BSD | H.264 / H.265 / AV1 编码器 |
| 华为云 ModelArts | — | 商业服务 | 七类内容语义推理 |
| Nginx | 随 EulerOS | BSD-2-Clause | 反向代理、不缓冲下载 |

## 方法学引用

| 主题 | 来源 | 本项目如何使用 |
|---|---|---|
| VMAF 感知画质指标 | Netflix Technology Blog, *Toward a Practical Perceptual Video Quality Metric* | 作为画质门槛之一，与 SSIM 并列 |
| 内容自适应 / per-title 编码 | Netflix TechBlog, *Per-Title Encode Optimization* | 作为「内容驱动参数」的方法学来源；本项目不实现凸包搜索，差异见方案书 P2 |
| QVBR 品质定义码率 | AWS Elemental MediaConvert 文档 | 作为「品质锚 vs 字节锚」的对照；本项目选择字节锚并量化其代价 |
| 样本搜索 + 全片编码 | `ab-av1`（MIT） | 承认其 `crf-search` 已具备抽样搜索能力；本项目差异在解释链与失败判定，不在搜索算法 |
| SSIM | Wang et al., *Image Quality Assessment: From Error Visibility to Structural Similarity*, IEEE TIP 2004 | 结构相似度测量 |
| 配对统计与 sign test | 常规非参数检验 | 15 对可比实验采用配对比较，ties 排除，未做多重比较校正（已在方案书声明） |

## 许可

本项目代码以 [MIT](../LICENSE) 发布。FFmpeg 及其编码器的许可取决于编译选项，分发二进制时须一并遵守其 LGPL / GPL 条款。

# SmartPress 报名表直填文字

## 作品名称

SmartPress 智压

## 一句话简介

AI 看懂内容，FFmpeg 压到目标大小，并用 SSIM / VMAF 验证画质。

## 要解决的问题与目标用户

内容创作者、学校社团和中小企业运营人员经常需要把图片或视频压到平台大小限制内，但多数人不理解 CRF、码率、preset 与编码器，只能凭经验反复试错。固定参数又难以同时处理暗光纹理、高速运动、文字屏幕和人像等不同内容，容易出现“文件变小了，但画面明显变差”的情况。

SmartPress 面向这些非专业用户，也服务需要精细控制存储与兼容性的开发者。它在上传、社交媒体发布、活动归档、营销素材交付和媒体工具链集成等场景中，帮助用户选择合适参数、控制文件大小，并验证压缩后的实际画质。

## 作品介绍

SmartPress 是面向内容创作者、学校社团和中小企业运营人员的 AI 媒体压缩工具。用户上传图片或视频后，系统通过 FFprobe 读取媒体信息，使用内容特征、华为云 ModelArts 七类语义分类，以及按需调用外部 Edu VLM 生成结构化内容画像；规则引擎据此推荐编码器、CRF 或码率、分辨率和 preset，并解释原因。随后，部署在华为云 ECS 上的 FFmpeg 使用 CPU 真正执行 H.264、H.265、AV1 或图片压缩。系统核对实际输出字节，并计算 SSIM 和 VMAF；若未达到质量门槛，会自动调整参数重编。Target Size Mode 通过码率预算、5% 安全边际和闭环重编控制文件大小，Codec Auto 可兼顾兼容性与存储效率。前端支持简体中文和英文、桌面与手机自适应，压缩结果、参数依据和编码试播分页展示。

项目已完成真实 ModelArts 接入、公网 MVP 部署、26 条开发素材的重复对照、21 条未见真实影片对照，以及 Target Size 控制实验。另用 21 条未见影片验证低信心门控：7 条触发 Edu VLM、14 条跳过；VLM 修正 2 条代理标签误判，但触发子集多为文件略大以换取更高 SSIM / VMAF，因此定位为按需增强。现有证据表明，AI 的可靠价值在于内容风险感知、可解释调参和压缩后验证，而不是保证所有文件都更小。方案书同时披露开发集与未见集、快速与完整验证、本机与 ECS、真实推论与 mock 的证据边界。

补充 AI 训练实验：70 条唯一开发素材（56 训练 / 14 验证）完成 490 次真实 CRF 候选编码，21 条 holdout 只做最终评估。实测特征 softmax 与 ModelArts 的开发集融合权重为 0，holdout 分类准确率未提升；两个压缩敏感度头均选择实测特征 Ridge。最终 holdout 中，qualityFloor 在一次 CRF−2 重编后 18/21 达到 SSIM ≥ 0.97、VMAF ≥ 90，且这 18 条均比 v4 更小；equalSize 21/21 遵守 v4 大小上限，但无条目同时提高 SSIM 与 VMAF。因此该策略只保留为实验模块，不接入线上生产，也不宣称“AI 训练令大小与画质都提升”。

## 使用的华为平台

- ModelArts：ResNet18 七类图像分类模型的训练、模型管理与在线推理。
- ECS：部署 Node.js SmartPress、Nginx、FFmpeg / FFprobe，提供公网 MVP 并执行真实 CPU 压缩。
- OBS：保存训练代码、数据集、指标、日志和模型文件。
- EIP：提供公网访问入口。

未使用 MaaS、CodeArts、昇腾、盘古大模型或 MindSpore，不应在报名表中勾选为已使用。

## 华为平台使用说明

ModelArts 使用 source-clip 级数据划分训练 ResNet18，对 city_motion、crowd_motion、high_motion、low_light、nature_detail、portrait、text_screen 七类内容进行分类。v5-r2 采用 partial fine-tuning，解冻 layer4 并冻结 BatchNorm。模型文件和训练产物保存在 OBS，在线服务部署在 ModelArts。SmartPress 后端对视频均匀抽取 JPEG 帧，调用在线推理并聚合语义标签、信心和帧一致度；v4 + ModelArts 与 ModelArts-only 复用同一次推理。

ECS 承载公网 MVP。浏览器通过 EIP 访问 Nginx 80 端口，Nginx 反向代理到本机 127.0.0.1:3000 的 Node.js 服务。Node.js 调用 FFprobe 读取元数据，调用 ModelArts 和按需 Edu VLM 分析内容，再由规则引擎生成参数，最后交给 FFmpeg 在 CPU 上完成 H.264、H.265、AV1 或图片压缩，并计算实际输出字节、SSIM 和 VMAF。ModelArts 服务运行期间持续计费，因此使用最小可用规格并设置自动停止，测试结束后需在控制台确认状态。

## AI 工具使用说明

开发中使用 AI 编程助手 Qoder 辅助需求拆解、代码起草、测试用例、部署脚本、界面国际化和文档整理；所有代码、实验和云端配置均由团队复核，未让 AI 编造 benchmark 结果。

运行期中，华为云 ModelArts 承担七类图像语义分类；外部 Edu VLM API（qwen3.8-27b）仅在 ModelArts 信心低于 55%、帧一致度低于 67% 或用户选择深度分析时按需调用，输出结构化语义 schema 2.0。所有压缩后大小、SSIM 和 VMAF 均由 FFmpeg 实际计算，不使用模型预测值代替。

## 在线体验地址

http://159.138.31.197

## 可选材料

- 源码仓库地址：待补充，不虚构。
- 演示视频链接：待补充，不虚构；视频需控制在 3 分钟以内。
- 华为平台使用截图：建议提交 ModelArts 训练作业、在线服务调用记录、ECS 服务状态三张截图。
- 封面图：可使用方案书封面或 SmartPress 实际上传界面。

## 提交前检查

- 作品名称不超过 20 字，一句话简介不超过 50 字，作品介绍不超过 1000 字。
- 方案书 PDF 不超过 10 页、20 MB。
- 不在截图、视频、前端代码或日志中出现 API Key、Token、Cookie、账号或私钥。
- 如使用真实用户素材，确认已获授权；benchmark 素材保留来源、许可和 attribution。
- 演示前确认 ModelArts 服务状态；configured 不等于 RUNNING。
- 正式提交前确认平台显示“已提交”。

# SmartPress 智压

AI 内容感知压缩与闭环验证平台。华为 ICT 大赛 · 题目二 · 开放脑洞题参赛作品。

**让参数有依据，让画质有验证。**

AI 负责内容风险感知与参数解释，CPU 负责真实编码，SSIM / VMAF 与目标大小闭环负责验证。
不宣称「AI 一定压得更小」，而是让每一次压缩都有依据、有结果、有边界。

在线体验：`http://159.138.31.197`（HTTP，暂无账号体系，仅供评审演示）

---

## 一条闭环 · 五个环节

```
感知 FFprobe 特征 + ModelArts 七类语义
  → 解释 Edu VLM 按需门控 · schema 2.0 画像
    → 决策 CRF / 码率 / preset / 分辨率
      → 执行 FFmpeg CPU 真实字节
        → 验证 SSIM / VMAF + 目标大小核验
```

未达门槛或字节超限 → 回到决策重编（画质未达标最多重编 1 次，大小超标最多修正 1 次）；仍不达标则如实标注失败，不假装成功。

---

## 快速开始（本机零依赖）

要求：Node.js ≥ 20、FFmpeg 8+（含 libx264 / libx265 / libsvtav1 / libvmaf）。

```bash
git clone https://github.com/HoNSoN-137/smartpress.git
cd smartpress
cp .env.example .env      # 按需填入自己的凭据，不要提交
npm start                 # http://127.0.0.1:3000
npm test                  # 129 项自动化测试
```

18 个源模块零第三方依赖，Node.js ≥ 20 ESM，`npm start` 即可运行。

### 不接云端也能跑

`features` 策略是线上默认值，只用 FFprobe 实测特征与规则引擎，不需要任何云端凭据：

```bash
curl -X POST "http://127.0.0.1:3000/api/jobs?goal=balanced&resolution=original&strategy=features&codecProfile=compatibility&codec=auto" \
  -H "Content-Type: video/mp4" -H "X-File-Name: sample.mp4" --data-binary @sample.mp4
```

---

## 支持的策略

| 策略 | 内容画像来源 | 定位 |
|---|---|---|
| `features` | 本机 FFprobe 特征 | 线上默认：最快、无云依赖 |
| `v4-modelarts` | v4 规则 + 加权语义偏移 | 保守增强：语义与实测一致才改参 |
| `modelarts-only` | 仅 ModelArts 标签 | 消融：语义单独能走多远 |
| `modelarts-edu` | ModelArts + 门控 Edu VLM | 低信心时的按需增强 |
| `edu-only` | 仅 Edu VLM | 上限实验：延迟与成本最高 |
| `ai-led` | 外部 VLM 直出数值参数 | 上限实验：参数经白名单与范围校验 |

---

## 实验与复现

```bash
npm run benchmark:holdout              # 未见集 21 条真实影片
npm run benchmark:modelarts            # 接真实 ModelArts
npm run benchmark:target-size          # 目标大小闭环
npm run benchmark:ecs                  # ECS 端到端
npm run demo                           # 3 分钟演示脚本
```

证据分级：`development` / `holdout` / `synthetic` / `mock` / `local` / `ECS` 分开报告，不混用。

---

## 已验证的边界（负结果照实写）

- 未见集 21 条真实影片三种 AI 策略全部通过 balanced 门槛；固定 700 kbps 只有 5/21。
- 但 `ffmpeg -crf 23` 在无目标约束时体积比 SmartPress v4 小约 26%（中位 1.78 MB vs 2.40 MB）。**SmartPress 的价值不在「更小」，而在「目标字节可控、依据可追问、失败可判定」。**
- 本机四样片四臂对照：`v4-modelarts` 与 `features` 在部分素材上输出相同，`modelarts-only` 在中高复杂度素材上体积更差。详见 [docs/BENCHMARK-4CLIP.md](docs/BENCHMARK-4CLIP.md)。
- 0 次 strict rescue，0 次把失败救成成功。
- synthetic demo 6 条全部命中目标大小，但画质仅 2/6 通过。

---

## 云端边界

AI 只回答「内容哪里有风险」，规则引擎负责「因此用什么参数」，FFmpeg 负责「实际压出多大、画质如何」。三层职责不重叠，任何一层都不代替实测。

`configured=true` 只代表环境变量存在，**演示前必须到控制台确认服务状态为「运行中」**。

---

## 许可与引用

- 代码：[MIT](LICENSE)
- 团队分工与第三方引用：[docs/TEAM-AND-CITATIONS.md](docs/TEAM-AND-CITATIONS.md)
- AI 工具使用说明：[docs/AI-TOOL-USAGE.md](docs/AI-TOOL-USAGE.md)
- 华为云部署：[deploy/DEPLOYMENT-GUIDE.md](deploy/DEPLOYMENT-GUIDE.md)

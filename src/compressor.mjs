import { spawn } from 'node:child_process';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { analyzeMedia, detectEncoders, probeMedia } from './analyzer.mjs';
import { redactForLog, sanitizeErrorMessage } from './error-sanitizer.mjs';
import { buildGroundedExplanation } from './explanations.mjs';
import { calculateMetrics } from './metrics.mjs';
import { recommendHybridParameters } from './hybrid-recommender.mjs';
import { inferMediaWithModelArts } from './modelarts.mjs';
import { inferMediaWithEduVlm, shouldTriggerEduVlm } from './edu-vlm.mjs';
import { recommendModelArtsParameters } from './modelarts-recommender.mjs';
import { recommendParameters } from './recommender.mjs';
import { adjustTargetSizeRecommendation, minimumFeasibleTargetBytes, recommendTargetSizeParameters, targetSizeResult } from './target-size.mjs';
import { applyCodecPolicy, selectCodecPolicy } from './codec-policy.mjs';
import { recommendAiLedParameters } from './ai-led-recommender.mjs';

export const QUALITY_TARGETS = {
  smallest: { ssim: 0.94, vmaf: 78, crfStep: 1 },
  balanced: { ssim: 0.97, vmaf: 90, crfStep: 2 },
  quality: { ssim: 0.985, vmaf: 95, crfStep: 2 },
  // 极速模式：只压一次、不重编。门槛归零使 needsQualityRefinement 恒为 false。
  turbo: { ssim: 0, vmaf: 0, crfStep: 1 }
};

export function needsQualityRefinement(metrics, goal, targets = QUALITY_TARGETS) {
  const target = targets[goal];
  if (!target || !metrics) return false;
  return metrics.ssim === null || metrics.ssim < target.ssim ||
    (metrics.vmaf !== null && metrics.vmaf < target.vmaf);
}

export function refineVideoRecommendation(recommendation, goal, targets = QUALITY_TARGETS) {
  const target = targets[goal];
  const goalLabel = goal === 'quality' ? '高' : goal === 'smallest' ? '精简' : goal === 'turbo' ? '极限' : '平衡';
  const refined = {
    ...recommendation,
    crf: Math.max(16, recommendation.crf - target.crfStep),
    reasons: [
      ...recommendation.reasons,
      `首次编码未达${goalLabel}画质门槛，CRF 由 ${recommendation.crf} 降至 ${Math.max(16, recommendation.crf - target.crfStep)} 后重编。`
    ]
  };
  return refined;
}

function externalVlmInfo(client = null, options = {}) {
  return {
    provider: client?.provider || options.provider || 'edu-qwen-vlm',
    providerLabel: client?.providerLabel || options.providerLabel || 'Edu VLM',
    modelId: client?.model || options.modelId || null,
    credentialName: client?.credentialName || options.credentialName || 'EDU_API'
  };
}

function imageArguments(job, recommendation, outputPath = job.outputPath) {
  const codecArguments = recommendation.format === 'webp'
    ? ['-c:v', 'libwebp', '-quality', String(recommendation.quality), '-method', String(recommendation.method), '-compression_level', '6']
    : ['-c:v', 'mjpeg', '-q:v', String(Math.round(31 - recommendation.quality * 0.3))];
  return [
    '-i', job.inputPath,
    '-map', '0:v:0',
    '-frames:v', '1',
    ...(recommendation.scale ? ['-vf', recommendation.scale] : []),
    ...codecArguments,
    outputPath
  ];
}

function videoArguments(job, recommendation, outputPath = job.outputPath) {
  const args = [
    '-i', job.inputPath,
    '-map', '0:v:0'
  ];
  if (job.analysis.metadata.hasAudio) args.push('-map', '0:a:0?');
  args.push(
    '-c:v', recommendation.codec,
    '-crf', String(recommendation.crf),
    '-preset', recommendation.preset,
    '-pix_fmt', recommendation.pixelFormat
  );
  if (recommendation.codec === 'libx265') args.push('-tag:v', 'hvc1');
  if (recommendation.scale) args.push('-vf', recommendation.scale);
  if (recommendation.audioBitrate) args.push('-c:a', 'aac', '-b:a', `${recommendation.audioBitrate}k`);
  args.push('-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', outputPath);
  return args;
}

function targetVideoArguments(job, recommendation, { pass, passLog, outputPath }) {
  const args = [
    '-i', job.inputPath,
    '-map', '0:v:0',
    '-c:v', recommendation.codec,
    '-b:v', `${recommendation.bitrateKbps}k`,
    ...(recommendation.vbvSupported !== false ? [
      '-maxrate', `${recommendation.maxrateKbps}k`,
      '-bufsize', `${recommendation.bufsizeKbps}k`
    ] : []),
    '-preset', String(recommendation.preset),
    '-pix_fmt', recommendation.pixelFormat
  ];
  if (recommendation.codec === 'libx265') args.push('-tag:v', 'hvc1');
  if (recommendation.rateControl === 'two-pass-abr') {
    args.push('-pass', String(pass), '-passlogfile', passLog);
  }
  if (recommendation.scale) args.push('-vf', recommendation.scale);
  if (pass === 1) {
    args.push('-an', '-f', 'null', '-');
    return args;
  }
  if (job.analysis.metadata.hasAudio) args.push('-map', '0:a:0?');
  if (recommendation.audioBitrate) args.push('-c:a', 'aac', '-b:a', `${recommendation.audioBitrate}k`);
  args.push('-shortest', '-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', outputPath);
  return args;
}

function encode(file, args, { onProgress, onStart, shouldCancel }) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
      stdio: ['ignore', 'pipe', 'pipe']
    });
    onStart(child);
    const stderr = [];
    let buffer = '';
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const match = line.match(/^out_time_us=(\d+)/);
        if (match) onProgress(Number(match[1]));
      }
    });
    child.stderr.on('data', (chunk) => stderr.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else if (shouldCancel()) reject(new Error('CANCELLED'));
      else reject(new Error(Buffer.concat(stderr).toString('utf8').trim() || `FFmpeg exited with code ${code}`));
    });
  });
}

async function encodeTargetVideo(job, recommendation, outputPath, { onProgress, onStart, shouldCancel }) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-target-2pass-'));
  const passLog = path.join(directory, 'ffmpeg2pass');
  try {
    await encode(job.inputPath, targetVideoArguments(job, recommendation, { pass: 1, passLog }), {
      onProgress: (elapsedMicroseconds) => onProgress(1, elapsedMicroseconds),
      onStart,
      shouldCancel
    });
    await encode(job.inputPath, targetVideoArguments(job, recommendation, { pass: 2, passLog, outputPath }), {
      onProgress: (elapsedMicroseconds) => onProgress(2, elapsedMicroseconds),
      onStart,
      shouldCancel
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export class CompressionQueue {
  constructor({
    store,
    maxConcurrent = 1,
    enableVmaf = true,
    qualityMode = 'fast',
    vmafThreads = 2,
    qualityTargets = QUALITY_TARGETS,
    modelArtsClient = null,
    modelArtsOptions = {},
    eduVlmClient = null,
    eduVlmOptions = {},
    vlmClient = null,
    vlmOptions = null
  }) {
    this.store = store;
    this.maxConcurrent = maxConcurrent;
    this.enableVmaf = enableVmaf;
    this.qualityMode = qualityMode === 'full' ? 'full' : 'fast';
    this.vmafThreads = Number.isFinite(Number(vmafThreads)) && Number(vmafThreads) >= 1
      ? Math.min(8, Math.trunc(Number(vmafThreads)))
      : 2;
    this.qualityTargets = qualityTargets;
    this.modelArtsClient = modelArtsClient;
    this.modelArtsOptions = modelArtsOptions;
    this.eduVlmClient = eduVlmClient;
    this.eduVlmOptions = eduVlmOptions;
    this.vlmClient = vlmClient ?? eduVlmClient;
    this.vlmOptions = vlmOptions ?? eduVlmOptions;
    this.pending = [];
    this.active = new Map();
    this.inferenceControllers = new Map();
    this.runningCount = 0;
  }

  enqueue(job) {
    this.pending.push(job);
    void this.pump();
  }

  cancel(id) {
    const job = this.store.get(id);
    if (!job) return false;
    if (job.status === 'queued') {
      this.pending = this.pending.filter((item) => item.id !== id);
      void this.store.update(id, { status: 'cancelled', stage: 'cancelled', progress: 0 });
      return true;
    }
    if (this.inferenceControllers.has(id)) {
      job.cancelRequested = true;
      this.inferenceControllers.get(id).abort();
      return true;
    }
    if (this.active.has(id)) {
      job.cancelRequested = true;
      this.active.get(id).kill('SIGTERM');
      return true;
    }
    return false;
  }

  async pump() {
    while (this.runningCount < this.maxConcurrent && this.pending.length) {
      const job = this.pending.shift();
      this.runningCount += 1;
      void this.process(job).finally(() => {
        this.runningCount -= 1;
        void this.pump();
      });
    }
  }

  async process(job) {
    const startedAt = Date.now();
    try {
      await this.store.update(job.id, { status: 'analyzing', stage: 'analyzing', progress: 5 });
      const strategy = job.strategy || 'features';
      const qualityMode = (job.qualityMode || this.qualityMode) === 'full' ? 'full' : 'fast';
      const targetSizeMode = job.goal === 'target';
      const policyGoal = targetSizeMode ? 'balanced' : job.goal;
      if (!['features', 'modelarts-only', 'v4-modelarts', 'modelarts-edu', 'edu-only', 'ai-led'].includes(strategy)) throw new Error('不支持的分析策略。');
      const vlmInfo = externalVlmInfo(this.vlmClient, this.vlmOptions);
      if (targetSizeMode && job.kind !== 'video') throw new Error('指定文件大小模式目前只支持影片。');
      if (targetSizeMode && (!Number.isFinite(Number(job.targetSizeBytes)) || Number(job.targetSizeBytes) <= 0)) {
        throw new Error('目标文件大小不正确。');
      }
      if (['modelarts-only', 'edu-only', 'ai-led'].includes(strategy)) {
        const metadata = await probeMedia(job.inputPath);
        job.analysis = {
          metadata,
          sampleCount: 0,
          sampleIntervalSeconds: 0,
          segmentCount: 0,
          segments: [],
          features: null,
          strategy
        };
      } else {
        job.analysis = await analyzeMedia(job.inputPath, job.kind);
        job.analysis.strategy = strategy;
      }
      if (targetSizeMode && job.analysis.metadata.size && Number(job.targetSizeBytes) >= job.analysis.metadata.size) {
        throw new Error('目标大小必须小于原片；原片已经符合指定上限。');
      }
      await this.store.update(job.id, { analysis: job.analysis, progress: 18 });

      if (!['features', 'edu-only', 'ai-led'].includes(strategy)) {
        await this.store.update(job.id, { status: 'inferencing', stage: 'inferencing', progress: 22 });
        const controller = new AbortController();
        this.inferenceControllers.set(job.id, controller);
        try {
          job.modelArts = await inferMediaWithModelArts({
            file: job.inputPath,
            kind: job.kind,
            metadata: job.analysis.metadata,
            client: this.modelArtsClient,
            signal: controller.signal,
            ...this.modelArtsOptions
          });
        } finally {
          this.inferenceControllers.delete(job.id);
        }
        await this.store.update(job.id, { modelArts: job.modelArts, progress: 29 });
      }

      if (strategy === 'edu-only' || strategy === 'ai-led') {
        if (!this.vlmClient) throw new Error(`${vlmInfo.providerLabel} 策略未设定 ${vlmInfo.credentialName}。`);
        await this.store.update(job.id, { status: 'inferencing', stage: 'inferencing', progress: 29 });
        const controller = new AbortController();
        this.inferenceControllers.set(job.id, controller);
        try {
          const eduResult = await inferMediaWithEduVlm({
            file: job.inputPath,
            kind: job.kind,
            metadata: job.analysis.metadata,
            client: this.vlmClient,
            signal: controller.signal,
            sampleCount: this.vlmOptions.sampleCount || 3,
            decisionMode: strategy === 'ai-led' ? 'parameters' : 'semantic',
            goal: policyGoal,
            resolution: job.resolution,
            targetSizeMb: targetSizeMode ? Number(job.targetSizeBytes) / 1024 / 1024 : null,
            ...(strategy === 'ai-led' ? { availableEncoders: await detectEncoders() } : {})
          });
          job.eduVlm = {
            triggered: true,
            status: 'completed',
            reason: strategy === 'ai-led'
              ? `用户选择 ${vlmInfo.providerLabel} AI 主导决策策略；本次按需调用外部 API。`
              : `用户选择 ${vlmInfo.providerLabel} 语义策略；本次按需调用外部 API。`,
            providerLabel: vlmInfo.providerLabel,
            ...eduResult
          };
        } finally {
          this.inferenceControllers.delete(job.id);
        }
        await this.store.update(job.id, { eduVlm: job.eduVlm, progress: 30 });
      }

      if (strategy === 'modelarts-edu') {
        const trigger = shouldTriggerEduVlm(job.modelArts, {
          force: Boolean(job.deepAnalysis),
          triggerConfidence: this.vlmOptions.triggerConfidence,
          triggerAgreement: this.vlmOptions.triggerAgreement
        });
        if (!trigger.triggered) {
          job.eduVlm = {
            triggered: false,
            status: 'skipped',
            reason: trigger.reason,
            provider: vlmInfo.provider,
            providerLabel: vlmInfo.providerLabel,
            modelId: vlmInfo.modelId
          };
        } else if (!this.vlmClient) {
          job.eduVlm = {
            triggered: true,
            status: 'unavailable',
            reason: trigger.reason,
            error: `未设定 ${vlmInfo.credentialName}，已沿用 ModelArts 结果。`,
            provider: vlmInfo.provider,
            providerLabel: vlmInfo.providerLabel,
            modelId: vlmInfo.modelId
          };
        } else {
          const controller = new AbortController();
          this.inferenceControllers.set(job.id, controller);
          try {
            const eduResult = await inferMediaWithEduVlm({
              file: job.inputPath,
              kind: job.kind,
              metadata: job.analysis.metadata,
              client: this.vlmClient,
              signal: controller.signal,
              sampleCount: this.vlmOptions.sampleCount || this.modelArtsOptions.sampleCount || 3
            });
            job.eduVlm = {
              triggered: true,
              status: 'completed',
              reason: trigger.reason,
              providerLabel: vlmInfo.providerLabel,
              ...eduResult
            };
          } catch (error) {
            job.eduVlm = {
              triggered: true,
              status: error.message === 'CANCELLED' ? 'cancelled' : 'fallback',
              reason: trigger.reason,
              error: error.message === 'CANCELLED' ? null : redactForLog(error.message),
              provider: vlmInfo.provider,
              providerLabel: vlmInfo.providerLabel,
              modelId: vlmInfo.modelId
            };
            if (error.message === 'CANCELLED') throw error;
          } finally {
            this.inferenceControllers.delete(job.id);
          }
        }
        await this.store.update(job.id, { eduVlm: job.eduVlm, progress: 30 });
      }

      await this.store.update(job.id, { status: 'recommending', stage: 'recommending', progress: 31 });
      const activeVlmInfo = job.eduVlm?.status === 'completed'
        ? {
            ...vlmInfo,
            provider: job.eduVlm.provider || vlmInfo.provider,
            providerLabel: job.eduVlm.providerLabel || vlmInfo.providerLabel,
            modelId: job.eduVlm.modelId || vlmInfo.modelId
          }
        : vlmInfo;
      const recommendationInference = job.eduVlm?.status === 'completed'
        ? strategy === 'edu-only' || strategy === 'ai-led'
          ? job.eduVlm
          : {
              ...job.modelArts,
              label: job.eduVlm.label,
              scenarioLabel: job.eduVlm.scenarioLabel,
              confidence: job.eduVlm.confidence,
              semanticProfile: job.eduVlm.semanticProfile,
              provider: `huawei-modelarts+${job.eduVlm.provider}`
            }
        : job.modelArts;
      const usesMaasVlm = activeVlmInfo.provider.includes('maas');
      if (strategy === 'ai-led') {
        try {
          job.recommendation = recommendAiLedParameters({
            kind: job.kind,
            inference: job.eduVlm,
            metadata: job.analysis.metadata,
            goal: policyGoal,
            resolution: job.resolution,
            strategy,
            providerLabel: activeVlmInfo.providerLabel
          });
          job.aiDecision = {
            status: 'completed',
            schemaVersion: job.recommendation.decision.schemaVersion,
            numericAuthority: 'external-vlm-constrained',
            provider: activeVlmInfo.provider,
            providerLabel: activeVlmInfo.providerLabel,
            modelId: activeVlmInfo.modelId,
            fallbackUsed: false
          };
        } catch (error) {
          job.aiDecision = {
            status: 'fallback',
            numericAuthority: 'rule-engine-fallback',
            provider: activeVlmInfo.provider,
            providerLabel: activeVlmInfo.providerLabel,
            modelId: activeVlmInfo.modelId,
            fallbackUsed: true,
            reason: error.message
          };
          job.recommendation = recommendModelArtsParameters({
            kind: job.kind,
            inference: recommendationInference,
            metadata: job.analysis.metadata,
            goal: policyGoal,
            resolution: job.resolution,
            strategy,
            providerLabel: activeVlmInfo.providerLabel,
            model: 'smartpress-ai-led-fallback-v1'
          });
          job.recommendation.decision = {
            ...job.recommendation.decision,
            numericAuthority: 'rule-engine-fallback',
            fallbackUsed: true,
            fallbackReason: error.message
          };
          job.recommendation.reasons = [
            `AI 决策未通过安全校验，已回退到语义规则策略：${error.message}`,
            ...job.recommendation.reasons
          ];
        }
      } else if (strategy === 'modelarts-only' || strategy === 'modelarts-edu' || strategy === 'edu-only') {
        job.recommendation = recommendModelArtsParameters({
          kind: job.kind,
          inference: recommendationInference,
          metadata: job.analysis.metadata,
          goal: policyGoal,
          resolution: job.resolution,
          strategy,
          providerLabel: strategy === 'edu-only'
            ? activeVlmInfo.providerLabel
            : strategy === 'modelarts-edu' && job.eduVlm?.status === 'completed'
              ? `ModelArts＋${activeVlmInfo.providerLabel}`
              : 'ModelArts',
          model: strategy === 'edu-only'
            ? usesMaasVlm ? 'smartpress-maas-vlm-v1' : 'smartpress-edu-vlm-v1'
            : strategy === 'modelarts-edu'
              ? usesMaasVlm ? 'smartpress-modelarts-maas-v1' : 'smartpress-modelarts-edu-v1'
              : 'smartpress-modelarts-only-v2'
        });
      } else if (strategy === 'v4-modelarts') {
        job.recommendation = recommendHybridParameters({
          kind: job.kind,
          features: job.analysis.features,
          metadata: job.analysis.metadata,
          goal: policyGoal,
          resolution: job.resolution,
          segments: job.analysis.segments,
          inference: job.modelArts
        });
      } else {
        job.recommendation = recommendParameters({
          kind: job.kind,
          features: job.analysis.features,
          metadata: job.analysis.metadata,
          goal: policyGoal,
          resolution: job.resolution,
          segments: job.analysis.segments
        });
      }
      if (job.kind === 'video') {
        const aiCodec = strategy === 'ai-led' && job.aiDecision?.status === 'completed'
          ? job.eduVlm.decision.video.codec
          : null;
        const aiSelectsCodec = Boolean(aiCodec && job.codecChoice === 'auto');
        const codecPolicy = selectCodecPolicy({
          profile: job.codecProfile || 'compatibility',
          requestedCodec: aiSelectsCodec ? aiCodec : job.codecChoice || 'auto',
          requestedBy: aiSelectsCodec ? 'ai' : 'user',
          metadata: job.analysis.metadata,
          features: job.analysis.features,
          targetSizeMode,
          availableEncoders: await detectEncoders()
        });
        if (!targetSizeMode) {
          job.recommendation = applyCodecPolicy(job.recommendation, codecPolicy, {
            preserveAiDecision: strategy === 'ai-led' && job.aiDecision?.status === 'completed' && job.codecChoice === 'auto'
          });
        } else {
          const requestedTargetBytes = Number(job.targetSizeBytes);
          const targetSizeArguments = {
            baseRecommendation: job.recommendation,
            metadata: job.analysis.metadata,
            targetSizeBytes: requestedTargetBytes,
            codecPolicy
          };
          try {
            job.recommendation = recommendTargetSizeParameters(targetSizeArguments);
          } catch (targetSizeError) {
            // 「目标大小」可以小到物理上放不下最低影片码率（例如 4 分钟片要 1 MB
            // ≈ 32 kbps）。这不是编码出错，所以与其报失败，不如放宽到该素材可达成的
            // 下限，并在 reasons 与作业记录里写清楚改了什么。
            if (!/目标文件太小|无法维持最低/.test(String(targetSizeError?.message ?? ''))) throw targetSizeError;
            const minimumTargetBytes = minimumFeasibleTargetBytes({
              durationSeconds: job.analysis.metadata.duration,
              hasAudio: job.analysis.metadata.hasAudio
            });
            // 下限本身已经不小于原片时，放宽就失去意义（输出反而更大），保持原错误。
            const originalBytes = Number(job.analysis.metadata.size);
            if (Number.isFinite(originalBytes) && originalBytes > 0 && minimumTargetBytes >= originalBytes) throw targetSizeError;
            job.targetSizeBytes = minimumTargetBytes;
            job.targetSizeRelaxedFromBytes = requestedTargetBytes;
            job.recommendation = recommendTargetSizeParameters({ ...targetSizeArguments, targetSizeBytes: minimumTargetBytes });
            job.recommendation.reasons.push(
              `原目标 ${(requestedTargetBytes / 1024 / 1024).toFixed(2)} MB 对 ${Math.round(job.analysis.metadata.duration)} 秒的素材无法达成（连最低影片码率都放不下）；已自动放宽到可达成的下限 ${(minimumTargetBytes / 1024 / 1024).toFixed(2)} MB。`
            );
          }
        }
      }
      if (job.kind === 'image') {
        const encoders = await detectEncoders();
        if (job.recommendation.format === 'webp' && !encoders.has('libwebp')) {
          job.recommendation.format = 'jpeg';
          job.recommendation.reasons.push('当前 FFmpeg 未启用 WebP 编码器，已自动改用 JPEG；AI 提出的其他参数保持不变。');
          if (job.aiDecision) {
            job.aiDecision.runtimeAdjustments = ['webp-encoder-unavailable->jpeg'];
            job.recommendation.decision.runtimeAdjustments = ['webp-encoder-unavailable->jpeg'];
          }
        }
      }
      const outputExtension = job.kind === 'image' ? job.recommendation.format : job.recommendation.container;
      job.outputPath = path.join(this.store.directories.outputs, `${job.id}.${outputExtension}`);
      await this.store.update(job.id, {
        recommendation: job.recommendation,
        outputPath: job.outputPath,
        ...(job.aiDecision ? { aiDecision: job.aiDecision } : {}),
        ...(targetSizeMode ? {
          targetSizeBytes: job.targetSizeBytes,
          ...(job.targetSizeRelaxedFromBytes ? { targetSizeRelaxedFromBytes: job.targetSizeRelaxedFromBytes } : {})
        } : {}),
        progress: 32
      });

      const encodeOutput = async (recommendation, outputPath, progressStart, progressSpan) => {
        const durationMicroseconds = job.analysis.metadata.duration * 1_000_000;
        const progressFor = (elapsedMicroseconds, start, span) => {
          const ratio = durationMicroseconds ? Math.min(1, elapsedMicroseconds / durationMicroseconds) : 0.5;
          void this.store.update(job.id, { progress: Math.round(start + ratio * span) });
        };
        try {
          if (job.kind === 'video' && recommendation.rateControl === 'two-pass-abr') {
            const passOneSpan = progressSpan * 0.45;
            const passTwoStart = progressStart + passOneSpan;
            const passTwoSpan = progressSpan - passOneSpan;
            await encodeTargetVideo(job, recommendation, outputPath, {
              onStart: (child) => this.active.set(job.id, child),
              onProgress: (pass, elapsedMicroseconds) => progressFor(
                elapsedMicroseconds,
                pass === 1 ? progressStart : passTwoStart,
                pass === 1 ? passOneSpan : passTwoSpan
              ),
              shouldCancel: () => Boolean(job.cancelRequested)
            });
          } else if (job.kind === 'video' && recommendation.rateControl === 'single-pass-abr') {
            await encode(job.inputPath, targetVideoArguments(job, recommendation, { pass: null, outputPath }), {
              onStart: (child) => this.active.set(job.id, child),
              onProgress: (elapsedMicroseconds) => progressFor(elapsedMicroseconds, progressStart, progressSpan),
              shouldCancel: () => Boolean(job.cancelRequested)
            });
          } else {
            const args = job.kind === 'image'
              ? imageArguments(job, recommendation, outputPath)
              : videoArguments(job, recommendation, outputPath);
            await encode(job.inputPath, args, {
              onStart: (child) => this.active.set(job.id, child),
              onProgress: (elapsedMicroseconds) => progressFor(elapsedMicroseconds, progressStart, progressSpan),
              shouldCancel: () => Boolean(job.cancelRequested)
            });
          }
        } finally {
          this.active.delete(job.id);
        }
      };

      const verifyOutput = async (outputPath) => {
        const compressedProbe = await probeMedia(outputPath);
        return calculateMetrics({
          original: job.inputPath,
          compressed: outputPath,
          originalProbe: job.analysis.metadata,
          compressedProbe,
          mediaKind: job.kind,
          enableVmaf: this.enableVmaf,
          qualityMode,
          vmafThreads: this.vmafThreads
        });
      };

      const qualityLoop = {
        mode: qualityMode,
        target: targetSizeMode
          ? this.qualityTargets.balanced || null
          : this.qualityTargets[job.goal] || null,
        attempts: 0,
        adjusted: false,
        history: []
      };
      const sizeLoop = targetSizeMode
        ? {
            targetBytes: Number(job.targetSizeBytes),
            attempts: 0,
            adjusted: false,
            met: false,
            qualityPassed: false,
            history: []
          }
        : null;
      let totalEncodingSeconds = 0;

      await this.store.update(job.id, {
        status: 'encoding',
        stage: 'encoding',
        progress: 35,
        qualityLoop,
        ...(sizeLoop ? { sizeLoop } : {})
      });
      const encodingStartedAt = Date.now();
      await encodeOutput(job.recommendation, job.outputPath, 35, 50);
      totalEncodingSeconds += (Date.now() - encodingStartedAt) / 1000;

      await this.store.update(job.id, { status: 'verifying', stage: 'verifying', progress: 90 });
      job.metrics = await verifyOutput(job.outputPath);
      job.metrics.encodingSeconds = totalEncodingSeconds;
      qualityLoop.attempts = 1;
      qualityLoop.history.push({
        attempt: 1,
        crf: job.recommendation.crf ?? null,
        bitrateKbps: job.recommendation.bitrateKbps ?? null,
        metrics: { ...job.metrics }
      });

      if (targetSizeMode) {
        const firstSizeResult = targetSizeResult(job.metrics, sizeLoop.targetBytes);
        const qualityPassed = !needsQualityRefinement(job.metrics, 'balanced', this.qualityTargets);
        sizeLoop.attempts = 1;
        sizeLoop.met = firstSizeResult.passed;
        sizeLoop.qualityPassed = qualityPassed;
        sizeLoop.history.push({
          attempt: 1,
          bitrateKbps: job.recommendation.bitrateKbps,
          sizePassed: firstSizeResult.passed,
          qualityPassed,
          metrics: { ...job.metrics }
        });
        sizeLoop.reason = firstSizeResult.passed && qualityPassed
          ? '首次编码已符合目标大小及画质门槛。'
          : firstSizeResult.passed
            ? '首次编码已小于目标，但画质未达门槛。'
            : '首次编码超出目标文件大小。';
        await this.store.update(job.id, { metrics: job.metrics, qualityLoop, sizeLoop });

        const adjusted = firstSizeResult.passed && qualityPassed
          ? null
          : adjustTargetSizeRecommendation(job.recommendation, job.metrics, { improveQuality: firstSizeResult.passed });
        if (adjusted) {
          job.initialRecommendation = structuredClone(job.recommendation);
          qualityLoop.adjusted = true;
          sizeLoop.adjusted = true;
          sizeLoop.reason = adjusted.reasons.at(-1);
          qualityLoop.reason = sizeLoop.reason;
          await this.store.update(job.id, {
            status: 'refining',
            stage: 'refining',
            progress: 91,
            initialRecommendation: job.initialRecommendation,
            qualityLoop,
            sizeLoop
          });

          job.recommendation = adjusted;
          const retryPath = path.join(this.store.directories.outputs, `${job.id}.retry.${job.recommendation.container}`);
          await this.store.update(job.id, { recommendation: job.recommendation, qualityLoop, sizeLoop });
          try {
            const retryStartedAt = Date.now();
            await encodeOutput(job.recommendation, retryPath, 92, 6);
            totalEncodingSeconds += (Date.now() - retryStartedAt) / 1000;
            const retryMetrics = await verifyOutput(retryPath);
            retryMetrics.encodingSeconds = totalEncodingSeconds;
            await rename(retryPath, job.outputPath);
            job.metrics = retryMetrics;
            const retrySizeResult = targetSizeResult(job.metrics, sizeLoop.targetBytes);
            const retryQualityPassed = !needsQualityRefinement(job.metrics, 'balanced', this.qualityTargets);
            qualityLoop.attempts = 2;
            qualityLoop.history.push({
              attempt: 2,
              crf: null,
              bitrateKbps: job.recommendation.bitrateKbps,
              metrics: { ...job.metrics }
            });
            sizeLoop.attempts = 2;
            sizeLoop.met = retrySizeResult.passed;
            sizeLoop.qualityPassed = retryQualityPassed;
            sizeLoop.history.push({
              attempt: 2,
              bitrateKbps: job.recommendation.bitrateKbps,
              sizePassed: retrySizeResult.passed,
              qualityPassed: retryQualityPassed,
              metrics: { ...job.metrics }
            });
            if (!retrySizeResult.passed) sizeLoop.reason += ' 第二次编码后仍未达到目标大小。';
            if (!retryQualityPassed) {
              sizeLoop.reason += retrySizeResult.passed
                ? ' 第二次编码后画质仍未达标：目标大小与画质门槛在此素材上无法同时满足。'
                : ' 第二次编码后画质仍未达标。';
            }
          } catch (error) {
            await rm(retryPath, { force: true });
            throw error;
          }
        } else if (!firstSizeResult.passed) {
          sizeLoop.reason = '已到达最低影片码率，无法再缩小；最终文件仍超过目标。';
        } else if (!qualityPassed) {
          sizeLoop.reason = '首次编码已小于目标，但可用码率余量不足以再提升画质。';
        }
      } else {
        await this.store.update(job.id, { metrics: job.metrics, qualityLoop });
        if (job.kind === 'video' && job.recommendation.crf > 16 && needsQualityRefinement(job.metrics, job.goal, this.qualityTargets)) {
          job.initialRecommendation = structuredClone(job.recommendation);
          qualityLoop.adjusted = true;
          qualityLoop.reason = '首次编码未达到用户目标的画质门槛，已自动降低 CRF 并重编一次。';
          await this.store.update(job.id, {
            status: 'refining',
            stage: 'refining',
            progress: 91,
            initialRecommendation: job.initialRecommendation,
            qualityLoop
          });

          job.recommendation = refineVideoRecommendation(job.recommendation, job.goal, this.qualityTargets);
          const retryPath = path.join(this.store.directories.outputs, `${job.id}.retry.${job.recommendation.container}`);
          await this.store.update(job.id, { recommendation: job.recommendation, qualityLoop });
          try {
            const retryStartedAt = Date.now();
            await encodeOutput(job.recommendation, retryPath, 92, 6);
            totalEncodingSeconds += (Date.now() - retryStartedAt) / 1000;
            const retryMetrics = await verifyOutput(retryPath);
            retryMetrics.encodingSeconds = totalEncodingSeconds;
            await rename(retryPath, job.outputPath);
            job.metrics = retryMetrics;
            qualityLoop.attempts = 2;
            qualityLoop.history.push({
              attempt: 2,
              crf: job.recommendation.crf,
              metrics: { ...job.metrics }
            });
          } catch (error) {
            await rm(retryPath, { force: true });
            throw error;
          }
        }
      }

      job.totalSeconds = (Date.now() - startedAt) / 1000;
      job.explanation = buildGroundedExplanation(job);
      await this.store.update(job.id, {
        status: 'completed',
        stage: 'completed',
        progress: 100,
        recommendation: job.recommendation,
        metrics: job.metrics,
        qualityLoop,
        ...(sizeLoop ? { sizeLoop } : {}),
        ...(job.eduVlm ? { eduVlm: job.eduVlm } : {}),
        ...(job.aiDecision ? { aiDecision: job.aiDecision } : {}),
        explanation: job.explanation,
        completedAt: new Date().toISOString()
      });
    } catch (error) {
      if (error.message === 'CANCELLED' || job.cancelRequested) {
        await this.store.update(job.id, { status: 'cancelled', stage: 'cancelled', error: null });
      } else {
        await this.store.update(job.id, {
          status: 'failed',
          stage: 'failed',
          // 对外只给可理解的说明；原始信息脱敏后同时写进作业记录与 stderr（journald），
          // 否则运维只能逐个翻 data/jobs/*.json 才知道失败原因。
          error: sanitizeErrorMessage(error.message),
          errorDetail: redactForLog(error.message),
          failedAt: new Date().toISOString()
        });
        console.error(`[smartpress] 任务 ${job.id} 失败于 ${job.stage || job.status}：${redactForLog(error.message)}`);
      }
    } finally {
      // 每个任务收尾后做一次机会式清理，避免磁盘单向增长。
      // 清理失败不影响任务结果，只记录到控制台。
      try {
        await this.store.pruneJobs?.();
      } catch (error) {
        console.error('[smartpress] 任务清理失败：', error.message);
      }
    }
  }
}

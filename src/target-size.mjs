import { selectCodecPolicy } from './codec-policy.mjs';

export const TARGET_SIZE_SAFETY_MARGIN = 0.95;
export const MIN_TARGET_VIDEO_BITRATE_KBPS = 80;

function targetMegabytes(targetSizeBytes) {
  return Number((targetSizeBytes / 1024 / 1024).toFixed(2));
}

// 对一段指定时长的素材，「目标大小」模式能达成的体积下限：
// 影片要吃满 MIN_TARGET_VIDEO_BITRATE_KBPS，音轨按下面 budget 的最低档（48 kbps）计，
// 再除以安全边际还原成目标值。低于这个数，目标大小在物理上就容不下最低码率。
export function minimumFeasibleTargetBytes({
  durationSeconds,
  hasAudio = false,
  safetyMargin = TARGET_SIZE_SAFETY_MARGIN
}) {
  const duration = Number(durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('影片长度不足，无法计算目标码率。');
  const audioBitrateKbps = hasAudio ? 48 : 0;
  const totalBitrateKbps = MIN_TARGET_VIDEO_BITRATE_KBPS + audioBitrateKbps;
  const workingSizeBytes = Math.ceil((totalBitrateKbps * 1000 / 8) * duration);
  return Math.ceil(workingSizeBytes / Number(safetyMargin));
}

function rateLimits(videoBitrateKbps) {
  return {
    maxrateKbps: Math.ceil(videoBitrateKbps * 1.25),
    bufsizeKbps: Math.ceil(videoBitrateKbps * 2)
  };
}

export function calculateTargetSizeBudget({
  durationSeconds,
  targetSizeBytes,
  hasAudio = false,
  safetyMargin = TARGET_SIZE_SAFETY_MARGIN
}) {
  const duration = Number(durationSeconds);
  const targetBytes = Number(targetSizeBytes);
  const margin = Number(safetyMargin);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('影片长度不足，无法计算目标码率。');
  if (!Number.isFinite(targetBytes) || targetBytes <= 0) throw new Error('目标文件大小不正确。');
  if (!Number.isFinite(margin) || margin <= 0 || margin >= 1) throw new Error('目标大小安全边际不正确。');

  const workingSizeBytes = Math.floor(targetBytes * margin);
  const totalBitrateKbps = workingSizeBytes * 8 / duration / 1000;
  let audioBitrateKbps = 0;
  if (hasAudio) {
    audioBitrateKbps = totalBitrateKbps >= 240 ? 96 : totalBitrateKbps >= 160 ? 64 : 48;
  }
  const videoBitrateKbps = Math.floor(totalBitrateKbps - audioBitrateKbps);
  if (videoBitrateKbps < MIN_TARGET_VIDEO_BITRATE_KBPS) {
    throw new Error('目标文件太小，无法维持最低影片码率；请提高目标大小或降低输出分辨率。');
  }

  return {
    targetSizeBytes: targetBytes,
    workingSizeBytes,
    totalBitrateKbps,
    audioBitrateKbps,
    videoBitrateKbps,
    ...rateLimits(videoBitrateKbps)
  };
}

export function recommendTargetSizeParameters({
  baseRecommendation,
  metadata,
  targetSizeBytes,
  codecPolicy = null,
  safetyMargin = TARGET_SIZE_SAFETY_MARGIN
}) {
  if (baseRecommendation?.mediaKind !== 'video') throw new Error('指定文件大小模式目前只支持影片。');
  const budget = calculateTargetSizeBudget({
    durationSeconds: metadata.duration,
    targetSizeBytes,
    hasAudio: metadata.hasAudio,
    safetyMargin
  });
  const policy = codecPolicy || selectCodecPolicy({
    profile: 'compatibility',
    requestedCodec: 'auto',
    metadata,
    targetSizeMode: true,
    availableEncoders: new Set(['libx264'])
  });
  const { crf, ...videoRecommendation } = baseRecommendation;
  const targetMb = targetMegabytes(targetSizeBytes);
  const audioDescription = budget.audioBitrateKbps
    ? `AAC ${budget.audioBitrateKbps} kbps`
    : '原片没有音轨';
  const contentReasons = (baseRecommendation.reasons || []).filter((reason) => (
    !/\bCRF\b|音轨|AAC|码率/.test(reason)
  ));
  const rateControlLabel = policy.rateControl === 'two-pass-abr'
    ? 'Two-pass ABR'
    : policy.vbvSupported
      ? '单次 ABR＋VBV'
      : '单次 ABR（编码后核对实际大小）';
  const vbvSupported = policy.vbvSupported !== false;
  const preserveAiPreset = policy.requestedBy === 'ai'
    && policy.codec !== 'av1'
    && baseRecommendation.decision?.numericAuthority === 'external-vlm-constrained';
  const preset = preserveAiPreset ? baseRecommendation.preset : policy.preset;
  const presetLabel = preserveAiPreset ? String(baseRecommendation.preset) : policy.presetLabel;

  return {
    ...videoRecommendation,
    codec: policy.encoder,
    codecChoice: policy.codec,
    codecLabel: policy.codecLabel,
    codecProfile: policy.profile,
    codecAuto: policy.auto,
    codecRequestedBy: policy.requestedBy || 'auto',
    codecReason: policy.reason,
    container: policy.container,
    pixelFormat: policy.pixelFormat,
    rateControl: policy.rateControl,
    bitrateKbps: budget.videoBitrateKbps,
    maxrateKbps: vbvSupported ? budget.maxrateKbps : null,
    bufsizeKbps: vbvSupported ? budget.bufsizeKbps : null,
    vbvSupported,
    targetSizeBytes,
    targetSizeMb: targetMb,
    safetyMargin,
    preset,
    presetLabel,
    audioBitrate: budget.audioBitrateKbps || null,
    model: 'smartpress-target-size-v1',
    reasons: [
      ...contentReasons,
      `编码偏好：${policy.profileLabel}。${policy.reason}`,
      `用户设定最大目标 ${targetMb} MB；编码预算预留 ${Math.round((1 - safetyMargin) * 100)}% 安全空间。`,
      `以 ${policy.codecLabel} ${rateControlLabel} 控制大小：影片 ${budget.videoBitrateKbps} kbps、${audioDescription}。`,
      '完成后会核对实际文件大小；超出目标会降低影片码率并重编一次。'
    ]
  };
}

export function adjustTargetSizeRecommendation(recommendation, metrics, { improveQuality = false } = {}) {
  if (!['two-pass-abr', 'single-pass-abr'].includes(recommendation?.rateControl) || !metrics?.compressedSize) return null;
  const currentBitrate = Number(recommendation.bitrateKbps);
  const targetSizeBytes = Number(recommendation.targetSizeBytes);
  if (!Number.isFinite(currentBitrate) || !Number.isFinite(targetSizeBytes)) return null;

  let nextBitrate;
  let reason;
  if (improveQuality) {
    // 画质未达门槛而体积已达标时，可用的余量必须按「用户真实目标」计算。
    // 旧实现拿 targetSizeBytes × safetyMargin 当上限，实测 1 MiB 目标编码出 1,000,036 B 时
    // （已达标但超过 95% 预算）直接判为无余量，导致画质失败却一次都不重编。
    const userTarget = targetSizeBytes;
    const headroomRatio = userTarget / Number(metrics.compressedSize);
    // 留 2% 缓冲，避免为了提升画质把文件推过用户上限。
    if (!Number.isFinite(headroomRatio) || headroomRatio < 1.02) {
      return null;
    }
    nextBitrate = Math.max(currentBitrate, Math.floor(currentBitrate * Math.min(1.25, headroomRatio * 0.98)));
    if (nextBitrate <= currentBitrate) return null;
    reason = `首次编码 ${Math.round(metrics.compressedSize / 1024)} KB 已小于目标但画质未达门槛；目标仍有余量（可用 ${Math.round((headroomRatio - 1) * 100)}%），影片码率由 ${currentBitrate} 提升至 ${nextBitrate} kbps 后重编。`;
  } else {
    const safetyMargin = Number(recommendation.safetyMargin) || TARGET_SIZE_SAFETY_MARGIN;
    const correctionRatio = targetSizeBytes * safetyMargin / metrics.compressedSize;
    nextBitrate = Math.max(MIN_TARGET_VIDEO_BITRATE_KBPS, Math.floor(currentBitrate * correctionRatio * 0.9));
    if (nextBitrate >= currentBitrate || currentBitrate <= MIN_TARGET_VIDEO_BITRATE_KBPS) return null;
    reason = `首次编码 ${Math.round(metrics.compressedSize / 1024)} KB 超出目标 ${targetMegabytes(targetSizeBytes)} MB；按 ${Math.round(safetyMargin * 100)}% 安全预算将影片码率由 ${currentBitrate} 降至 ${nextBitrate} kbps 后重编。`;
  }

  return {
    ...recommendation,
    bitrateKbps: nextBitrate,
    ...(recommendation.vbvSupported !== false
      ? rateLimits(nextBitrate)
      : { maxrateKbps: null, bufsizeKbps: null }),
    reasons: [...recommendation.reasons, reason]
  };
}

export function targetSizeResult(metrics, targetSizeBytes) {
  if (!metrics || !Number.isFinite(Number(targetSizeBytes))) return null;
  const actualSize = Number(metrics.compressedSize);
  const target = Number(targetSizeBytes);
  return {
    passed: actualSize <= target,
    targetBytes: target,
    actualBytes: actualSize,
    remainingBytes: target - actualSize
  };
}

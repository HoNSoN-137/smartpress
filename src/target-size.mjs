import { selectCodecPolicy } from './codec-policy.mjs';

export const TARGET_SIZE_SAFETY_MARGIN = 0.95;
export const MIN_TARGET_VIDEO_BITRATE_KBPS = 80;

function targetMegabytes(targetSizeBytes) {
  return Number((targetSizeBytes / 1024 / 1024).toFixed(2));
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
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('影片長度不足，無法計算目標碼率。');
  if (!Number.isFinite(targetBytes) || targetBytes <= 0) throw new Error('目標檔案大小不正確。');
  if (!Number.isFinite(margin) || margin <= 0 || margin >= 1) throw new Error('目標大小安全邊際不正確。');

  const workingSizeBytes = Math.floor(targetBytes * margin);
  const totalBitrateKbps = workingSizeBytes * 8 / duration / 1000;
  let audioBitrateKbps = 0;
  if (hasAudio) {
    audioBitrateKbps = totalBitrateKbps >= 240 ? 96 : totalBitrateKbps >= 160 ? 64 : 48;
  }
  const videoBitrateKbps = Math.floor(totalBitrateKbps - audioBitrateKbps);
  if (videoBitrateKbps < MIN_TARGET_VIDEO_BITRATE_KBPS) {
    throw new Error('目標檔案太小，無法維持最低影片碼率；請提高目標大小或降低輸出解析度。');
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
  if (baseRecommendation?.mediaKind !== 'video') throw new Error('指定檔案大小模式目前只支援影片。');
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
    : '原片沒有音軌';
  const contentReasons = (baseRecommendation.reasons || []).filter((reason) => (
    !/\bCRF\b|音軌|AAC|碼率/.test(reason)
  ));
  const rateControlLabel = policy.rateControl === 'two-pass-abr'
    ? 'Two-pass ABR'
    : policy.vbvSupported
      ? '單次 ABR＋VBV'
      : '單次 ABR（編碼後核對實際大小）';
  const vbvSupported = policy.vbvSupported !== false;

  return {
    ...videoRecommendation,
    codec: policy.encoder,
    codecChoice: policy.codec,
    codecLabel: policy.codecLabel,
    codecProfile: policy.profile,
    codecAuto: policy.auto,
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
    preset: policy.preset,
    presetLabel: policy.presetLabel,
    audioBitrate: budget.audioBitrateKbps || null,
    model: 'smartpress-target-size-v1',
    reasons: [
      ...contentReasons,
      `編碼取向：${policy.profileLabel}。${policy.reason}`,
      `用戶設定最大目標 ${targetMb} MB；編碼預算預留 ${Math.round((1 - safetyMargin) * 100)}% 安全空間。`,
      `以 ${policy.codecLabel} ${rateControlLabel} 控制大小：影片 ${budget.videoBitrateKbps} kbps、${audioDescription}。`,
      '完成後會核對實際檔案大小；超出目標會降低影片碼率並重編一次。'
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
    if (metrics.compressedSize >= targetSizeBytes * recommendation.safetyMargin) return null;
    const headroomRatio = targetSizeBytes * recommendation.safetyMargin / metrics.compressedSize;
    nextBitrate = Math.max(currentBitrate, Math.floor(currentBitrate * Math.min(1.25, headroomRatio)));
    if (nextBitrate <= currentBitrate) return null;
    reason = `首次編碼已細過目標，但畫質未達門檻；影片碼率由 ${currentBitrate} 提升至 ${nextBitrate} kbps 後重編。`;
  } else {
    const safetyMargin = Number(recommendation.safetyMargin) || TARGET_SIZE_SAFETY_MARGIN;
    const correctionRatio = targetSizeBytes * safetyMargin / metrics.compressedSize;
    nextBitrate = Math.max(MIN_TARGET_VIDEO_BITRATE_KBPS, Math.floor(currentBitrate * correctionRatio * 0.9));
    if (nextBitrate >= currentBitrate || currentBitrate <= MIN_TARGET_VIDEO_BITRATE_KBPS) return null;
    reason = `首次編碼 ${Math.round(metrics.compressedSize / 1024)} KB 超出目標 ${targetMegabytes(targetSizeBytes)} MB；按 ${Math.round(safetyMargin * 100)}% 安全預算將影片碼率由 ${currentBitrate} 降至 ${nextBitrate} kbps 後重編。`;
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

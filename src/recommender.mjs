const GOALS = new Set(['smallest', 'balanced', 'quality', 'turbo']);
const RESOLUTIONS = new Set(['original', '1080', '720', '480']);
const BASE_CRF = { smallest: 25, balanced: 22, quality: 19, turbo: 32 };
// 极速模式：只求小，不追求画质门槛。CRF 上限放宽，供自托管/归档等「能看就行」的场景。
const TURBO_CRF_RANGE = { min: 16, max: 40 };

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function percentile(values, quantile) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * quantile;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

function averageFeature(featureSets, key) {
  if (!featureSets.length) return 0;
  return featureSets.reduce((sum, features) => sum + (features[key] || 0), 0) / featureSets.length;
}

function contentProfile(features) {
  const motion = features.motion || 0;
  const complexity = features.complexity || 0;
  const textRisk = features.textRisk || 0;
  const darkRatio = features.darkRatio || 0;
  const noise = features.noise || 0;
  const sceneCutRatio = features.sceneCutRatio || 0;
  const highMotion = motion > 0.065;
  const highDetail = complexity > 0.09 || (features.edgeRatio || 0) > 0.25 || textRisk > 0.7;
  const dark = darkRatio > 0.65;
  const grainy = noise > 0.15;

  if (sceneCutRatio > 0.15) return { id: 'fast_cuts', label: '频繁切换／高动态' };
  if (highMotion && highDetail) return { id: 'detail_motion', label: '高细节＋高动态' };
  if (highMotion && dark) return { id: 'dark_motion', label: '暗部＋高动态' };
  if (highMotion) return { id: 'high_motion', label: '高动态内容' };
  if (highDetail && dark) return { id: 'dark_detail', label: '暗部＋高细节' };
  if (highDetail) return { id: 'high_detail', label: '高细节／锐利边缘' };
  if (dark) return { id: 'dark', label: '暗部内容' };
  if (grainy) return { id: 'grain', label: '高颗粒内容' };
  if (motion < 0.03) return { id: 'low_motion', label: '低动态内容' };
  return { id: 'general', label: '一般内容' };
}

function classifySegments(segments) {
  const classified = (segments || []).map((segment) => ({
    ...segment,
    profile: contentProfile(segment.features)
  }));
  const counts = new Map();
  for (const segment of classified) {
    counts.set(segment.profile.id, (counts.get(segment.profile.id) || 0) + segment.frameCount);
  }
  const distribution = [...counts.entries()].map(([id, frameCount]) => ({
    profile: classified.find((segment) => segment.profile.id === id).profile,
    frameCount
  })).sort((a, b) => b.frameCount - a.frameCount);
  const distinctProfiles = distribution.length;
  const totalFrames = distribution.reduce((sum, item) => sum + item.frameCount, 0);
  const dominantShare = totalFrames ? distribution[0].frameCount / totalFrames : 1;

  let policyFeatures = null;
  if (distinctProfiles > 1) {
    const segmentFeatures = classified.map((segment) => segment.features);
    policyFeatures = {
      motion: percentile(segmentFeatures.map((features) => features.motion), 0.8),
      sceneCutRatio: percentile(segmentFeatures.map((features) => features.sceneCutRatio), 0.8),
      complexity: percentile(segmentFeatures.map((features) => features.complexity), 0.8),
      edgeRatio: percentile(segmentFeatures.map((features) => features.edgeRatio), 0.8),
      textRisk: percentile(segmentFeatures.map((features) => features.textRisk), 0.8),
      darkRatio: percentile(segmentFeatures.map((features) => features.darkRatio), 0.8),
      noise: percentile(segmentFeatures.map((features) => features.noise), 0.8),
      contrast: averageFeature(segmentFeatures, 'contrast'),
      entropy: averageFeature(segmentFeatures, 'entropy')
    };
  }

  return { classified, distribution, distinctProfiles, totalFrames, dominantShare, policyFeatures };
}

function contentDecision(features, segments) {
  const classification = classifySegments(segments);
  const effectiveFeatures = classification.policyFeatures || features;
  const profile = contentProfile(effectiveFeatures);
  const sampleCount = classification.totalFrames || 12;
  const samplingConfidence = clamp(60 + Math.min(sampleCount, 12) * 2.5, 60, 90);
  const confidence = Math.round(clamp(
    classification.distinctProfiles > 1
      ? samplingConfidence * 0.75 + classification.dominantShare * 0.25
      : samplingConfidence,
    35,
    96
  ));

  return {
    profile,
    features: effectiveFeatures,
    confidence,
    mixedContent: classification.distinctProfiles > 1,
    segmentCount: classification.classified.length || 1,
    sampleCount,
    dominantShare: classification.dominantShare,
    profileDistribution: classification.distribution.map((item) => ({
      profile: item.profile.id,
      label: item.profile.label,
      frameCount: item.frameCount
    }))
  };
}

function targetScale(metadata, resolution) {
  if (resolution === 'original' || metadata.height <= Number(resolution)) return null;
  return `scale=-2:${resolution}`;
}

function imageRecommendation(features, goal, resolution, metadata) {
  const useWebp = goal !== 'quality';
  let quality = goal === 'turbo' ? 55 : goal === 'smallest' ? 68 : goal === 'quality' ? 88 : 80;
  const profile = contentProfile(features);
  const reasons = [`图片内容画像为「${profile.label}」。`];
  if (features.textRisk > 0.5) {
    quality += 5;
    reasons.push(`文字／边缘比例较高（${Math.round(features.textRisk * 100)}%），提高品质参数保护边缘。`);
  }
  if (features.noise > 0.28 && goal === 'smallest') {
    quality -= 4;
    reasons.push('画面颗粒较明显，适度降低品质以换取更大文件缩减。');
  }
  quality = clamp(quality, 55, 95);
  const scale = targetScale(metadata, resolution);
  if (scale) reasons.push(`输出高度限制为 ${resolution}p，减少不必要的像素运算。`);
  if (reasons.length === 1) reasons.push(goal === 'quality' ? '以高品质编码优先，保留更多原始细节。' : '内容复杂度适中，采用平衡编码参数。');

  return {
    mediaKind: 'image',
    format: useWebp ? 'webp' : 'jpeg',
    quality,
    method: goal === 'quality' ? 6 : 4,
    scale,
    model: 'smartpress-content-policy-v4',
    scenario: profile.id,
    scenarioLabel: profile.label,
    confidence: 85,
    mixedContent: false,
    segmentCount: 1,
    scenarioDistribution: [],
    reasons
  };
}

function videoRecommendation(features, goal, resolution, metadata, decision) {
  let crf = BASE_CRF[goal];
  const reasons = [`已从 ${decision.sampleCount} 帧均匀抽样建立内容画像：「${decision.profile.label}」。`];

  if (decision.mixedContent) {
    reasons.push(`检测到 ${decision.segmentCount} 个内容片段、${decision.profileDistribution.length} 种特征画像，已采用偏保守的特征分位数，避免高风险片段被平均盖过。`);
  }
  reasons.push(`抽样完整度 ${decision.confidence}%。`);

  if (features.textRisk > 0.7) {
    crf -= 2;
    reasons.push('文字或锐利边缘较多，降低 CRF 减少边缘涂抹。');
  } else if (features.textRisk > 0.5) {
    crf -= 1;
    reasons.push('边缘细节比例偏高，轻微降低 CRF 保护细节。');
  }
  if (features.complexity > 0.09) {
    crf -= 1;
    reasons.push('纹理复杂度较高，降低 CRF 保留细碎细节。');
  }
  if (features.darkRatio > 0.65) {
    crf -= 1;
    reasons.push('暗部比例较高，降低 CRF 以减低色带风险。');
  }
  if (features.noise > 0.15) {
    crf += goal === 'smallest' || goal === 'turbo' ? 2 : -1;
    reasons.push(goal === 'smallest' ? '颗粒讯号较多，提高 CRF 优先移除难以压缩的噪点。' : '需要保留颗粒细节，因此采用较保守 CRF。');
  }
  if (features.motion > 0.12 && goal === 'smallest') {
    crf += 1;
    reasons.push('运动幅度较高，适度提高 CRF 换取更大文件缩减。');
  }
  if (features.sceneCutRatio > 0.2) {
    crf -= 1;
    reasons.push('场景切换频繁，轻微降低 CRF 保护转场帧。');
  }
  if (features.motion < 0.02 && features.complexity < 0.04 && goal !== 'smallest') {
    crf += 1;
    reasons.push('画面静态且细节较少，适度提高 CRF 减少空间浪费。');
  }

  const crfCeiling = goal === 'turbo' ? TURBO_CRF_RANGE.max : 30;
  crf = clamp(crf, 16, crfCeiling);
  let preset = 'medium';
  if (goal === 'turbo') preset = features.motion > 0.04 ? 'veryfast' : 'fast';
  else if (goal === 'smallest') preset = features.motion > 0.08 ? 'fast' : 'veryfast';
  else if (goal === 'quality') preset = features.complexity < 0.08 && features.motion < 0.08 ? 'slow' : 'medium';
  else if (features.motion > 0.08) preset = 'fast';

  const audioBitrate = metadata.hasAudio ? (goal === 'turbo' ? 64 : goal === 'smallest' ? 96 : goal === 'quality' ? 192 : 128) : null;
  const scale = targetScale(metadata, resolution);
  if (scale) reasons.push(`输出高度限制为 ${resolution}p。`);
  if (audioBitrate) reasons.push(`音轨采用 AAC ${audioBitrate} kbps，配合${goal === 'quality' ? '高' : goal === 'smallest' ? '精简' : '平衡'}媒体目标。`);

  return {
    mediaKind: 'video',
    codec: 'libx264',
    container: 'mp4',
    crf,
    preset,
    pixelFormat: 'yuv420p',
    audioBitrate,
    scale,
    faststart: true,
    model: 'smartpress-content-policy-v4',
    scenario: decision.profile.id,
    scenarioLabel: decision.profile.label,
    confidence: decision.confidence,
    mixedContent: decision.mixedContent,
    segmentCount: decision.segmentCount,
    scenarioDistribution: decision.profileDistribution,
    policyFeatures: decision.features,
    reasons
  };
}

export function recommendParameters({ kind, features, metadata, goal = 'balanced', resolution = 'original', segments = [] }) {
  if (!GOALS.has(goal)) throw new Error('不支持的压缩目标。');
  if (!RESOLUTIONS.has(resolution)) throw new Error('不支持的输出分辨率。');
  if (kind === 'image') return imageRecommendation(features, goal, resolution, metadata);
  const decision = contentDecision(features, segments);
  return videoRecommendation(decision.features, goal, resolution, metadata, decision);
}

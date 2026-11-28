const GOALS = new Set(['smallest', 'balanced', 'quality']);
const RESOLUTIONS = new Set(['original', '1080', '720', '480']);
const BASE_CRF = { smallest: 25, balanced: 22, quality: 19 };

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

  if (sceneCutRatio > 0.15) return { id: 'fast_cuts', label: '頻繁切換／高動態' };
  if (highMotion && highDetail) return { id: 'detail_motion', label: '高細節＋高動態' };
  if (highMotion && dark) return { id: 'dark_motion', label: '暗部＋高動態' };
  if (highMotion) return { id: 'high_motion', label: '高動態內容' };
  if (highDetail && dark) return { id: 'dark_detail', label: '暗部＋高細節' };
  if (highDetail) return { id: 'high_detail', label: '高細節／銳利邊緣' };
  if (dark) return { id: 'dark', label: '暗部內容' };
  if (grainy) return { id: 'grain', label: '高顆粒內容' };
  if (motion < 0.03) return { id: 'low_motion', label: '低動態內容' };
  return { id: 'general', label: '一般內容' };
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
  let quality = goal === 'smallest' ? 68 : goal === 'quality' ? 88 : 80;
  const profile = contentProfile(features);
  const reasons = [`圖片內容畫像為「${profile.label}」。`];
  if (features.textRisk > 0.5) {
    quality += 5;
    reasons.push(`文字／邊緣比例較高（${Math.round(features.textRisk * 100)}%），提高品質參數保護邊緣。`);
  }
  if (features.noise > 0.28 && goal === 'smallest') {
    quality -= 4;
    reasons.push('畫面顆粒較明顯，適度降低品質以換取更大檔案縮減。');
  }
  quality = clamp(quality, 55, 95);
  const scale = targetScale(metadata, resolution);
  if (scale) reasons.push(`輸出高度限制為 ${resolution}p，減少不必要的像素運算。`);
  if (reasons.length === 1) reasons.push(goal === 'quality' ? '以高品質編碼優先，保留更多原始細節。' : '內容複雜度適中，採用平衡編碼參數。');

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
  const reasons = [`已從 ${decision.sampleCount} 幀均勻抽樣建立內容畫像：「${decision.profile.label}」。`];

  if (decision.mixedContent) {
    reasons.push(`檢測到 ${decision.segmentCount} 個內容片段、${decision.profileDistribution.length} 種特徵畫像，已採用偏保守嘅特徵分位數，避免高風險片段被平均蓋過。`);
  }
  reasons.push(`抽樣完整度 ${decision.confidence}%。`);

  if (features.textRisk > 0.7) {
    crf -= 2;
    reasons.push('文字或銳利邊緣較多，降低 CRF 減少邊緣涂抹。');
  } else if (features.textRisk > 0.5) {
    crf -= 1;
    reasons.push('邊緣細節比例偏高，輕微降低 CRF 保護細節。');
  }
  if (features.complexity > 0.09) {
    crf -= 1;
    reasons.push('紋理複雜度較高，降低 CRF 保留細碎細節。');
  }
  if (features.darkRatio > 0.65) {
    crf -= 1;
    reasons.push('暗部比例較高，降低 CRF 以減低色帶風險。');
  }
  if (features.noise > 0.15) {
    crf += goal === 'smallest' ? 2 : -1;
    reasons.push(goal === 'smallest' ? '顆粒訊號較多，提高 CRF 優先移除難以壓縮嘅噪點。' : '需要保留顆粒細節，因此採用較保守 CRF。');
  }
  if (features.motion > 0.12 && goal === 'smallest') {
    crf += 1;
    reasons.push('運動幅度較高，適度提高 CRF 換取更大檔案縮減。');
  }
  if (features.sceneCutRatio > 0.2) {
    crf -= 1;
    reasons.push('場景切換頻繁，輕微降低 CRF 保護轉場幀。');
  }
  if (features.motion < 0.02 && features.complexity < 0.04 && goal !== 'smallest') {
    crf += 1;
    reasons.push('畫面靜態且細節較少，適度提高 CRF 減少空間浪費。');
  }

  crf = clamp(crf, 16, 30);
  let preset = 'medium';
  if (goal === 'smallest') preset = features.motion > 0.08 ? 'fast' : 'veryfast';
  else if (goal === 'quality') preset = features.complexity < 0.08 && features.motion < 0.08 ? 'slow' : 'medium';
  else if (features.motion > 0.08) preset = 'fast';

  const audioBitrate = metadata.hasAudio ? (goal === 'smallest' ? 96 : goal === 'quality' ? 192 : 128) : null;
  const scale = targetScale(metadata, resolution);
  if (scale) reasons.push(`輸出高度限制為 ${resolution}p。`);
  if (audioBitrate) reasons.push(`音軌採用 AAC ${audioBitrate} kbps，配合${goal === 'quality' ? '高' : goal === 'smallest' ? '精簡' : '平衡'}媒體目標。`);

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
  if (!GOALS.has(goal)) throw new Error('不支援嘅壓縮目標。');
  if (!RESOLUTIONS.has(resolution)) throw new Error('不支援嘅輸出解析度。');
  if (kind === 'image') return imageRecommendation(features, goal, resolution, metadata);
  const decision = contentDecision(features, segments);
  return videoRecommendation(decision.features, goal, resolution, metadata, decision);
}

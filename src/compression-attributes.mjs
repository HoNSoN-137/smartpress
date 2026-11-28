const LEVELS = ['low', 'moderate', 'high'];

function clamp01(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : 0;
}

function level(value, moderate, high) {
  if (value >= high) return 'high';
  if (value >= moderate) return 'moderate';
  return 'low';
}

function observed(value, confidence, evidence) {
  return { value, confidence, source: 'measured-features', evidence };
}

/**
 * Compression-relevant attributes derived from measured v4 features.
 * They deliberately do not pretend to identify faces, crowds, foliage or water;
 * those remain semantic-provider observations when available.
 */
export function deriveCompressionAttributes(features = {}) {
  const motion = clamp01(features.motion);
  const sceneCutRatio = clamp01(features.sceneCutRatio);
  const complexity = clamp01(features.complexity);
  const edgeRatio = clamp01(features.edgeRatio);
  const textRisk = clamp01(features.textRisk);
  const darkRatio = clamp01(features.darkRatio);
  const noise = clamp01(features.noise);
  const contrast = clamp01(features.contrast);
  const entropy = clamp01(features.entropy);
  const detail = Math.max(complexity, edgeRatio, textRisk);
  const banding = darkRatio * (1 - contrast);

  return {
    schemaVersion: '2.0',
    source: 'measured-features',
    provider: 'smartpress-v4-features',
    attributes: {
      textDetail: observed(level(textRisk, 0.3, 0.55), textRisk, [`实测文字／锐边风险 ${(textRisk * 100).toFixed(1)}%`]),
      fineTexture: observed(level(detail, 0.12, 0.25), detail, [`实测细节指标 ${(detail * 100).toFixed(1)}%`]),
      motion: observed(level(motion, 0.03, 0.08), motion, [`实测运动指标 ${(motion * 100).toFixed(1)}%`]),
      cameraShake: { value: 'unknown', confidence: 0, source: 'unobserved', evidence: ['普通运动指标不能区分镜头抖动与主体运动'] },
      sceneCuts: observed(level(sceneCutRatio, 0.05, 0.15), sceneCutRatio, [`实测场景切换比例 ${(sceneCutRatio * 100).toFixed(1)}%`]),
      flicker: { value: 'unknown', confidence: 0, source: 'unobserved', evidence: ['当前特征不含独立闪烁测量'] },
      darkGradients: observed(level(darkRatio, 0.35, 0.65), darkRatio, [`实测暗部比例 ${(darkRatio * 100).toFixed(1)}%`]),
      noiseGrain: observed(level(noise, 0.05, 0.15), noise, [`实测颗粒指标 ${(noise * 100).toFixed(1)}%`]),
      faces: { value: 'unknown', confidence: 0, source: 'unobserved', evidence: ['需要语义提供者或人脸检测证据'] },
      crowd: { value: 'unknown', confidence: 0, source: 'unobserved', evidence: ['需要语义提供者证据；运动高不等于人群密集'] },
      foliage: { value: 'unknown', confidence: 0, source: 'unobserved', evidence: ['需要语义提供者证据'] },
      water: { value: 'unknown', confidence: 0, source: 'unobserved', evidence: ['需要语义提供者证据'] },
      screenContent: { value: 'unknown', confidence: 0, source: 'unobserved', evidence: ['文字风险不等同于屏幕内容检测'] },
      bandingRisk: observed(level(banding, 0.12, 0.28), banding, [`暗部与低对比组合指标 ${(banding * 100).toFixed(1)}%`]),
      blockingRisk: observed(level(motion * detail, 0.015, 0.05), motion * detail, [`运动与细节组合指标 ${((motion * detail) * 100).toFixed(1)}%`])
    },
    evidence: ['属性来自 v4 实测特征；unknown 项未被猜测。']
  };
}

export function measuredAttributeSummary(features = {}) {
  const profile = deriveCompressionAttributes(features);
  return Object.entries(profile.attributes)
    .filter(([, attribute]) => attribute.source === 'measured-features' && attribute.value !== 'low')
    .map(([name, attribute]) => `${name}:${attribute.value}`)
    .join(', ') || 'all-measured-attributes-low';
}

export const COMPRESSION_ATTRIBUTE_LEVELS = Object.freeze(LEVELS);

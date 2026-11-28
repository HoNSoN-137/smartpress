import { getSemanticPolicy } from './modelarts-recommender.mjs';
import { recommendParameters } from './recommender.mjs';
import { SEMANTIC_SCHEMA_VERSION } from './semantic-schema.mjs';

const PROFILE_LABELS = {
  fast_cuts: ['high_motion', 'city_motion', 'crowd_motion'],
  detail_motion: ['nature_detail', 'high_motion', 'city_motion', 'crowd_motion'],
  dark_motion: ['low_light', 'high_motion', 'city_motion', 'crowd_motion'],
  high_motion: ['high_motion', 'city_motion', 'crowd_motion'],
  high_detail: ['text_screen', 'nature_detail'],
  dark_detail: ['low_light', 'nature_detail', 'text_screen'],
  dark: ['low_light'],
  grain: ['general', 'nature_detail'],
  low_motion: ['portrait', 'general'],
  general: ['general', 'portrait', 'nature_detail']
};

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function semanticAlignment(base, semantic) {
  if (semantic.confidence < 0.35 || semantic.frameAgreement < 0.5) {
    return { id: 'low_confidence', factor: 0.2, reason: '模型信心或幀一致度偏低，語意只作很輕微修正。' };
  }
  if (PROFILE_LABELS[base.scenario]?.includes(semantic.label)) {
    return { id: 'aligned', factor: 0.75, reason: '語意標籤與 v4 特徵畫像一致，採用較完整嘅語意修正。' };
  }
  if (base.mixedContent) {
    return { id: 'mixed', factor: 0.35, reason: 'v4 已檢測到混合片段，語意與主畫像差異只作有限修正。' };
  }
  return { id: 'conflict', factor: 0.2, reason: '語意標籤與 v4 特徵畫像不完全一致，只作保守修正，避免覆蓋實測特徵。' };
}

export function recommendHybridParameters({
  kind,
  features,
  metadata,
  goal = 'balanced',
  resolution = 'original',
  segments = [],
  inference
}) {
  const base = recommendParameters({ kind, features, metadata, goal, resolution, segments });
  const semantic = getSemanticPolicy(inference, goal);
  const alignment = semanticAlignment(base, semantic);
  const weight = semantic.confidence * semantic.frameAgreement * alignment.factor;
  const reasons = [...base.reasons];
  reasons.push(`ModelArts 辨識為「${semantic.scenarioLabel}」，信心 ${(semantic.confidence * 100).toFixed(1)}%，${inference.frameCount || 1} 幀一致度 ${(semantic.frameAgreement * 100).toFixed(0)}%。`);
  reasons.push(alignment.reason);
  reasons.push(semantic.semanticProfile.source === 'label-prior'
    ? '多標籤風險屬七類先驗，用作解釋，不覆蓋 v4 實測特徵。'
    : '結構化語意屬性只提供有限修正，最終數值仍受 v4 特徵同信心權重約束。');
  reasons.push(...semantic.attributeAdjustments.reasons);

  const common = {
    ...base,
    model: 'smartpress-v4-modelarts-v2',
    strategy: 'v4-modelarts',
    featureConfidence: base.confidence,
    semanticConfidence: semantic.confidence,
    semanticLabel: semantic.label,
    semanticScenarioLabel: semantic.scenarioLabel,
    semanticAlignment: alignment.id,
    semanticSchemaVersion: SEMANTIC_SCHEMA_VERSION,
    semanticProfile: semantic.semanticProfile,
    semanticRisks: semantic.semanticProfile.risks,
    decision: {
      numericAuthority: 'rule-engine',
      featurePolicy: 'smartpress-content-policy-v4',
      semanticWeight: weight,
      structuredAttributeAdjustments: semantic.attributeAdjustments
    },
    frameAgreement: semantic.frameAgreement,
    inferenceFrameCount: inference.frameCount || 1,
    modelId: inference.modelId || semantic.semanticProfile.modelId || null,
    serviceId: inference.serviceId || null,
    reasons
  };

  if (kind === 'image') {
    const qualityDelta = Math.round((semantic.policy.imageDelta + semantic.attributeAdjustments.imageDelta) * weight);
    const quality = clamp(base.quality + qualityDelta, 55, 95);
    common.reasons.push(qualityDelta
      ? `結合語意後，圖片品質由 ${base.quality} 調整為 ${quality}。`
      : '語意證據不足以改變 v4 圖片品質，保留原參數。');
    return { ...common, quality, semanticQualityDelta: qualityDelta };
  }

  const crfDelta = Math.round((semantic.policy.crfDelta + semantic.attributeAdjustments.crfDelta) * weight);
  const crf = clamp(base.crf + crfDelta, 16, 30);
  common.reasons.push(crfDelta
    ? `結合語意後，CRF 由 ${base.crf} 調整為 ${crf}；Preset 保留 v4 嘅 ${base.preset}。`
    : '語意證據不足以改變 v4 CRF，保留原參數。');
  return { ...common, crf, semanticCrfDelta: crfDelta };
}

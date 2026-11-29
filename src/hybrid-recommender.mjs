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
    return { id: 'low_confidence', factor: 0.2, reason: '模型置信度或帧一致度偏低，语义只作很轻微修正。' };
  }
  if (PROFILE_LABELS[base.scenario]?.includes(semantic.label)) {
    return { id: 'aligned', factor: 0.75, reason: '语义标签与 v4 特征画像一致，采用较完整的语义修正。' };
  }
  if (base.mixedContent) {
    return { id: 'mixed', factor: 0.35, reason: 'v4 已检测到混合片段，语义与主画像差异只作有限修正。' };
  }
  // 0.5 而不是 0.2：0.2 会让加权偏移恒小于半个 CRF 步长，实测表现为恒等函数。
  return { id: 'conflict', factor: 0.5, reason: '语义标签与 v4 特征画像不完全一致，只按最小可用步长修正，不覆盖实测特征。' };
}

// CRF 是整数档位，加权偏移落在 0.2~0.8 时四舍五入恒为 0，语义层实测表现为恒等函数
// （四臂对照 Δ 全部 = 0.00%）。改为两级杠杆：
//   1) 偏移足以跨越整数档位时，直接调 CRF；
//   2) 不足以跨越时，改用编码效率杠杆（preset 升降一档），不再浪费语义证据，也不会虚改 CRF。
const MIN_SEMANTIC_STEP = 0.35;
const PRESET_LADDER = ['ultrafast', 'superfast', 'veryfast', 'faster', 'fast', 'medium', 'slow', 'slower', 'veryslow'];

function weightedStep(weightedDelta) {
  if (!Number.isFinite(weightedDelta)) return 0;
  return Math.round(weightedDelta);
}

function shiftPreset(preset, steps) {
  const index = PRESET_LADDER.indexOf(String(preset));
  if (index === -1) return null;
  const next = index + steps;
  if (next < 0 || next >= PRESET_LADDER.length) return null;
  return PRESET_LADDER[next];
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
  reasons.push(`ModelArts 辨识为「${semantic.scenarioLabel}」，信心 ${(semantic.confidence * 100).toFixed(1)}%，${inference.frameCount || 1} 帧一致度 ${(semantic.frameAgreement * 100).toFixed(0)}%。`);
  reasons.push(alignment.reason);
  reasons.push(semantic.semanticProfile.source === 'label-prior'
    ? '多标签风险属七类先验，用作解释，不覆盖 v4 实测特征。'
    : '结构化语义属性只提供有限修正，最终数值仍受 v4 特征和信心权重约束。');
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
    const qualityDelta = weightedStep((semantic.policy.imageDelta + semantic.attributeAdjustments.imageDelta) * weight);
    const quality = clamp(base.quality + qualityDelta, 55, 95);
    common.reasons.push(qualityDelta
      ? `结合语义后，图片品质由 ${base.quality} 调整为 ${quality}。`
      : '语义证据不足以改变 v4 图片品质，保留原参数。');
    return { ...common, quality, semanticQualityDelta: qualityDelta };
  }

  const rawDelta = (semantic.policy.crfDelta + semantic.attributeAdjustments.crfDelta) * weight;
  const crfDelta = weightedStep(rawDelta);
  const crf = clamp(base.crf + crfDelta, 16, 30);
  // 只有「语义方向要求保护画质」（rawDelta 为负）且证据达标时，才用 preset 承接证据：
  // 加一档编码努力，文件不会因此变大，也不会逆着 v4 的省码率判断走。
  const presetDelta = crfDelta === 0 && rawDelta <= -MIN_SEMANTIC_STEP ? 1 : 0;
  const shiftedPreset = presetDelta ? shiftPreset(base.preset, presetDelta) : null;
  const preset = shiftedPreset || base.preset;
  common.reasons.push(crfDelta
    ? `结合语义后，CRF 由 ${base.crf} 调整为 ${crf}；Preset 保留 v4 的 ${base.preset}。`
    : shiftedPreset
      ? `语义偏移不足以跨越一个 CRF 档位，改以 Preset ${base.preset} → ${shiftedPreset} 承接同样的画质取向，CRF 保留 ${base.crf}。`
      : '语义证据不足以改变 v4 参数，保留原 CRF 与 Preset。');
  return { ...common, crf, preset, semanticCrfDelta: crfDelta, semanticPresetDelta: presetDelta };
}

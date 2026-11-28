import {
  buildLabelPriorSemantics,
  SEMANTIC_LABELS,
  SEMANTIC_SCHEMA_VERSION
} from './semantic-schema.mjs';

export { SEMANTIC_LABELS } from './semantic-schema.mjs';

const GOALS = new Set(['smallest', 'balanced', 'quality']);
const RESOLUTIONS = new Set(['original', '1080', '720', '480']);
const BASE_CRF = { smallest: 25, balanced: 22, quality: 19 };
const BASE_IMAGE_QUALITY = { smallest: 68, balanced: 80, quality: 88 };

const LABEL_POLICY = {
  text_screen: { crfDelta: -3, imageDelta: 6, motion: false },
  portrait: { crfDelta: 1, imageDelta: -2, motion: false },
  nature_detail: { crfDelta: -2, imageDelta: 4, motion: false },
  high_motion: { crfDelta: -1, imageDelta: 0, motion: true },
  low_light: { crfDelta: -2, imageDelta: 3, motion: false },
  city_motion: { crfDelta: -1, imageDelta: 0, motion: true },
  crowd_motion: { crfDelta: -1, imageDelta: 0, motion: true },
  general: { crfDelta: 0, imageDelta: 0, motion: false }
};

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function targetScale(metadata, resolution) {
  if (resolution === 'original' || metadata.height <= Number(resolution)) return null;
  return `scale=-2:${resolution}`;
}

function presetFor(goal, policy) {
  if (goal === 'quality') return policy.motion ? 'medium' : 'slow';
  if (goal === 'balanced') return policy.motion ? 'fast' : 'medium';
  return policy.motion ? 'fast' : 'veryfast';
}

function structuredAttributeAdjustments(profile, goal) {
  const empty = { crfDelta: 0, imageDelta: 0, applied: false, reasons: [] };
  if (profile?.source !== 'provider-structured') return empty;
  let crfDelta = 0;
  let imageDelta = 0;
  const reasons = [];
  const attributes = profile.attributes || {};
  const is = (key, value) => attributes[key]?.value === value;

  if (is('textDetail', 'high')) {
    crfDelta -= 1;
    imageDelta += 4;
    reasons.push('結構化文字密度高，輕微降低 CRF／提高圖片品質以保護字邊。');
  }
  if (is('fineTexture', 'high')) {
    crfDelta -= 1;
    imageDelta += 2;
    reasons.push('結構化細緻紋理高，保留更多高頻細節。');
  }
  if (is('darkGradients', 'high') || is('bandingRisk', 'high')) {
    crfDelta -= 1;
    imageDelta += 2;
    reasons.push('結構化暗部漸層／色帶風險高，採用較保守畫質參數。');
  }
  if (is('motion', 'high')) {
    crfDelta -= 1;
    reasons.push('結構化運動強度高，降低 CRF 以減少動態方塊。');
  }
  if (is('noiseGrain', 'high')) {
    if (goal === 'smallest') {
      crfDelta += 1;
      reasons.push('結構化噪點高且以檔案最小為目標，適度提高 CRF。');
    } else {
      crfDelta -= 1;
      imageDelta += 1;
      reasons.push('結構化噪點高，避免過度平滑造成顆粒細節流失。');
    }
  }
  if (is('sceneCuts', 'high')) {
    crfDelta -= 1;
    reasons.push('結構化場景切換頻繁，輕微降低 CRF 保護轉場幀。');
  }

  crfDelta = clamp(crfDelta, -2, 1);
  imageDelta = clamp(imageDelta, 0, 6);
  return {
    crfDelta,
    imageDelta,
    applied: crfDelta !== 0 || imageDelta !== 0,
    reasons
  };
}

export function getSemanticPolicy(inference, goal = 'balanced') {
  if (!inference?.label || !LABEL_POLICY[inference.label]) throw new Error('語意提供者未返回支援嘅語意標籤。');
  const semanticProfile = inference.semanticProfile || buildLabelPriorSemantics(inference);
  return {
    label: inference.label,
    scenarioLabel: SEMANTIC_LABELS[inference.label],
    policy: LABEL_POLICY[inference.label],
    confidence: clamp(Number(inference.confidence) || 0, 0, 1),
    frameAgreement: clamp(Number(inference.frameAgreement ?? 1), 0, 1),
    semanticProfile,
    attributeAdjustments: structuredAttributeAdjustments(semanticProfile, goal)
  };
}

function commonRecommendation({ kind, inference, goal, resolution, metadata, strategy = 'modelarts-only', providerLabel = 'ModelArts', model = 'smartpress-modelarts-only-v2' }) {
  if (!GOALS.has(goal)) throw new Error('不支援嘅壓縮目標。');
  if (!RESOLUTIONS.has(resolution)) throw new Error('不支援嘅輸出解析度。');
  const semantic = getSemanticPolicy(inference, goal);
  const { policy, confidence, scenarioLabel, semanticProfile, attributeAdjustments } = semantic;
  const scale = targetScale(metadata, resolution);
  const reasons = [
    `${providerLabel} 將內容辨識為「${scenarioLabel}」，信心 ${(confidence * 100).toFixed(1)}%。`,
    `本策略只使用語意標籤、模型信心、用戶目標及輸出解析度，不使用 v4 紋理／運動特徵。`
  ];
  if (inference.frameCount > 1) {
    if (Number.isFinite(inference.frameAgreement)) {
      reasons.push(`已合併 ${inference.frameCount} 個全片抽樣幀，標籤一致度 ${(inference.frameAgreement * 100).toFixed(0)}%。`);
    } else {
      reasons.push(`外部 VLM 同時分析 ${inference.frameCount} 個全片抽樣幀；不提供逐幀分類一致度。`);
    }
  }
  if (confidence < 0.45) reasons.push('模型信心偏低，已相應收窄語意標籤對 CRF 的調整幅度。');
  if (scale) reasons.push(`輸出高度限制為 ${resolution}p。`);
  reasons.push(semanticProfile.source === 'label-prior'
    ? '多標籤風險由七類先驗推導，只作解釋依據，唔當作獨立影像量測。'
    : '已接收 provider 嘅結構化語意屬性；數值參數仍由規則引擎決定。');
  reasons.push(...attributeAdjustments.reasons);

  return {
    mediaKind: kind,
    scale,
    model,
    strategy,
    scenario: inference.label,
    scenarioLabel,
    confidence: Math.round(confidence * 100),
    semanticConfidence: confidence,
    frameAgreement: inference.frameAgreement ?? 1,
    inferenceFrameCount: inference.frameCount || 1,
    modelId: inference.modelId || semanticProfile.modelId || null,
    serviceId: inference.serviceId || null,
    semanticSchemaVersion: SEMANTIC_SCHEMA_VERSION,
    semanticProfile,
    semanticRisks: semanticProfile.risks,
    decision: {
      numericAuthority: 'rule-engine',
      labelPolicy: LABEL_POLICY[inference.label],
      structuredAttributeAdjustments: attributeAdjustments
    },
    reasons
  };
}

export function recommendModelArtsParameters({
  kind,
  inference,
  metadata,
  goal = 'balanced',
  resolution = 'original',
  strategy = 'modelarts-only',
  providerLabel = 'ModelArts',
  model = 'smartpress-modelarts-only-v2'
}) {
  const common = commonRecommendation({ kind, inference, goal, resolution, metadata, strategy, providerLabel, model });
  const policy = LABEL_POLICY[inference.label];
  const confidence = common.semanticConfidence;
  const adjustments = common.decision.structuredAttributeAdjustments;

  if (kind === 'image') {
    const quality = clamp(Math.round(BASE_IMAGE_QUALITY[goal] + policy.imageDelta * confidence + adjustments.imageDelta), 55, 95);
    return {
      ...common,
      format: goal === 'quality' ? 'jpeg' : 'webp',
      quality,
      method: goal === 'quality' ? 6 : 4
    };
  }

  const crf = clamp(Math.round(BASE_CRF[goal] + policy.crfDelta * confidence + adjustments.crfDelta), 16, 30);
  const preset = presetFor(goal, policy);
  const audioBitrate = metadata.hasAudio ? (goal === 'smallest' ? 96 : goal === 'quality' ? 192 : 128) : null;
  common.reasons.push(`語意策略表將 CRF 設為 ${crf}、Preset 設為 ${preset}。`);
  if (audioBitrate) common.reasons.push(`音軌採用 AAC ${audioBitrate} kbps。`);

  return {
    ...common,
    codec: 'libx264',
    container: 'mp4',
    crf,
    preset,
    pixelFormat: 'yuv420p',
    audioBitrate,
    faststart: true
  };
}

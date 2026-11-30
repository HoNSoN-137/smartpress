import {
  buildLabelPriorSemantics,
  SEMANTIC_LABELS,
  SEMANTIC_SCHEMA_VERSION
} from './semantic-schema.mjs';

export { SEMANTIC_LABELS } from './semantic-schema.mjs';

const GOALS = new Set(['smallest', 'balanced', 'quality', 'turbo']);
const RESOLUTIONS = new Set(['original', '1080', '720', '480']);
const BASE_CRF = { smallest: 25, balanced: 22, quality: 19, turbo: 32 };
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

// 实测结论：纯语义路径若用标签的 motion 旗标去挑 preset，会在高动态标签上掉到 fast，
// 额外损失远超 CRF ±1 的收益（实测 notes8 +65.7%、mandel8 +3.8%）。
// preset 属编码效率参数，不是内容风险参数，因此语义路径改为取中性默认值，不猜。
function presetFor(goal) {
  if (goal === 'turbo') return 'veryfast';
  return goal === 'smallest' ? 'veryfast' : 'medium';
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
    reasons.push('结构化文字密度高，轻微降低 CRF／提高图片品质以保护字边。');
  }
  if (is('fineTexture', 'high')) {
    crfDelta -= 1;
    imageDelta += 2;
    reasons.push('结构化细致纹理高，保留更多高频细节。');
  }
  if (is('darkGradients', 'high') || is('bandingRisk', 'high')) {
    crfDelta -= 1;
    imageDelta += 2;
    reasons.push('结构化暗部渐变／色带风险高，采用较保守画质参数。');
  }
  if (is('motion', 'high')) {
    crfDelta -= 1;
    reasons.push('结构化运动强度高，降低 CRF 以减少动态方块。');
  }
  if (is('noiseGrain', 'high')) {
    if (goal === 'smallest') {
      crfDelta += 1;
      reasons.push('结构化噪点高且以文件最小为目标，适度提高 CRF。');
    } else {
      crfDelta -= 1;
      imageDelta += 1;
      reasons.push('结构化噪点高，避免过度平滑造成颗粒细节流失。');
    }
  }
  if (is('sceneCuts', 'high')) {
    crfDelta -= 1;
    reasons.push('结构化场景切换频繁，轻微降低 CRF 保护转场帧。');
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
  if (!inference?.label || !LABEL_POLICY[inference.label]) throw new Error('语义提供者未返回支持的语义标签。');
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
  if (!GOALS.has(goal)) throw new Error('不支持的压缩目标。');
  if (!RESOLUTIONS.has(resolution)) throw new Error('不支持的输出分辨率。');
  const semantic = getSemanticPolicy(inference, goal);
  const { policy, confidence, scenarioLabel, semanticProfile, attributeAdjustments } = semantic;
  const scale = targetScale(metadata, resolution);
  const reasons = [
    `${providerLabel} 将内容辨识为「${scenarioLabel}」，信心 ${(confidence * 100).toFixed(1)}%。`,
    `本策略只使用语义标签、模型置信度、用户目标及输出分辨率，不使用 v4 纹理／运动特征。`
  ];
  if (inference.frameCount > 1) {
    if (Number.isFinite(inference.frameAgreement)) {
      reasons.push(`已合并 ${inference.frameCount} 个全片抽样帧，标签一致度 ${(inference.frameAgreement * 100).toFixed(0)}%。`);
    } else {
      reasons.push(`外部 VLM 同时分析 ${inference.frameCount} 个全片抽样帧；不提供逐帧分类一致度。`);
    }
  }
  if (confidence < 0.45) reasons.push('模型置信度偏低，已相应收窄语义标签对 CRF 的调整幅度。');
  if (scale) reasons.push(`输出高度限制为 ${resolution}p。`);
  reasons.push(semanticProfile.source === 'label-prior'
    ? '多标签风险由七类先验推导，只作解释依据，不当作独立图像测量。'
    : '已接收 provider 的结构化语义属性；数值参数仍由规则引擎决定。');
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
  const preset = presetFor(goal);
  const audioBitrate = metadata.hasAudio ? (goal === 'turbo' ? 64 : goal === 'smallest' ? 96 : goal === 'quality' ? 192 : 128) : null;
  common.reasons.push(`语义策略表将 CRF 设为 ${crf}、Preset 设为 ${preset}。`);
  common.reasons.push('Preset 采用目标档位的中性默认值：preset 属编码效率参数，不随语义标签变动，避免为语义猜测额外付出体积代价。');
  if (audioBitrate) common.reasons.push(`音轨采用 AAC ${audioBitrate} kbps。`);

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

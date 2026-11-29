export const SEMANTIC_SCHEMA_VERSION = '2.0';

export const SEMANTIC_LABELS = {
  text_screen: '文字／屏幕内容',
  portrait: '人物／访谈',
  nature_detail: '高细节自然景物',
  high_motion: '高动态运动',
  low_light: '暗光／夜景',
  city_motion: '城市／交通',
  crowd_motion: '人群／群体动态',
  general: '一般内容'
};

const LABEL_ALIASES = {
  text: 'text_screen',
  screen: 'text_screen',
  text_screens: 'text_screen',
  people: 'portrait',
  talking_head: 'portrait',
  people_talking_head: 'portrait',
  nature: 'nature_detail',
  sports: 'high_motion',
  sports_high_motion: 'high_motion',
  night: 'low_light',
  night_low_light: 'low_light',
  city: 'city_motion',
  city_traffic: 'city_motion',
  crowds: 'crowd_motion',
  water_crowds: 'crowd_motion'
};

export function normalizeSemanticLabel(value) {
  const normalized = String(value || '').trim().toLowerCase().replace(/[\s/-]+/g, '_');
  return LABEL_ALIASES[normalized] || normalized;
}

const LEVEL_VALUES = ['none', 'low', 'moderate', 'high'];
const COUNT_VALUES = ['none', 'few', 'many'];
const SCREEN_VALUES = ['none', 'slides', 'code', 'ui', 'document', 'video', 'unknown'];

export const SEMANTIC_ATTRIBUTE_DEFINITIONS = {
  textDetail: { label: '文字密度', type: 'level', values: LEVEL_VALUES },
  fineTexture: { label: '细致纹理', type: 'level', values: LEVEL_VALUES },
  motion: { label: '运动强度', type: 'level', values: LEVEL_VALUES },
  cameraShake: { label: '镜头晃动', type: 'boolean', values: [false, true] },
  sceneCuts: { label: '场景切换', type: 'level', values: LEVEL_VALUES },
  flicker: { label: '闪烁风险', type: 'level', values: LEVEL_VALUES },
  darkGradients: { label: '暗部渐变', type: 'level', values: LEVEL_VALUES },
  noiseGrain: { label: '噪点／颗粒', type: 'level', values: LEVEL_VALUES },
  faces: { label: '人物数量', type: 'count', values: COUNT_VALUES },
  crowd: { label: '人群密度', type: 'count', values: COUNT_VALUES },
  foliage: { label: '植被细节', type: 'level', values: LEVEL_VALUES },
  water: { label: '水面细节', type: 'level', values: LEVEL_VALUES },
  screenContent: { label: '屏幕内容类型', type: 'screen', values: SCREEN_VALUES },
  bandingRisk: { label: '色带风险', type: 'level', values: LEVEL_VALUES },
  blockingRisk: { label: '方块风险', type: 'level', values: LEVEL_VALUES }
};

export const SEMANTIC_RISK_DEFINITIONS = {
  text_edge_bleed: '文字／边缘涂抹',
  texture_smearing: '细致纹理被抹平',
  motion_blocking: '动态方块／残影',
  transition_quality: '转场帧品质',
  dark_banding: '暗部色带',
  noise_cost: '噪点造成压缩成本',
  face_detail: '脸部细节',
  crowd_texture: '人群细碎纹理',
  foliage_water_detail: '植被／水面细节',
  flicker_instability: '闪烁不稳定'
};

const LABEL_PRIORS = {
  text_screen: { textDetail: 'high', fineTexture: 'moderate', screenContent: 'unknown' },
  portrait: { faces: 'few', motion: 'low' },
  nature_detail: { fineTexture: 'high' },
  high_motion: { motion: 'high' },
  low_light: { darkGradients: 'high' },
  city_motion: { motion: 'moderate' },
  crowd_motion: { motion: 'moderate', crowd: 'many' },
  general: {}
};

const LEVEL_ALIASES = {
  minimal: 'low',
  medium: 'moderate',
  med: 'moderate',
  severe: 'high'
};

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function normalizeConfidence(value, fallback = 0) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return clamp(fallback, 0, 1);
  return clamp(numeric > 1 && numeric <= 100 ? numeric / 100 : numeric, 0, 1);
}

function cleanText(value, maximumLength = 180) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.length > maximumLength ? `${text.slice(0, maximumLength - 1)}…` : text;
}

export function sanitizeSemanticEvidence(value) {
  return cleanText(value)
    .replace(/\b(?:CRF|GOP)\s*[:=]?\s*\d+\b/gi, '[编码参数建议已忽略]')
    .replace(/\b(?:bitrate|bit rate)\s*[:=]?\s*\d+(?:\.\d+)?\s*(?:kbps|mbps|bps)?\b/gi, '[比特率建议已忽略]');
}

function normalizeEvidence(value) {
  const entries = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(entries.map(sanitizeSemanticEvidence).filter(Boolean))].slice(0, 6);
}

function normalizeAttributeValue(key, rawValue, { strict }) {
  const definition = SEMANTIC_ATTRIBUTE_DEFINITIONS[key];
  const value = rawValue && typeof rawValue === 'object' ? rawValue.value : rawValue;
  if (value === undefined || value === null || value === '' || value === 'unknown') return 'unknown';

  if (definition.type === 'boolean') {
    if (value === true || value === 1 || value === 'true' || value === 'yes') return true;
    if (value === false || value === 0 || value === 'false' || value === 'no') return false;
  } else {
    const normalized = String(value).trim().toLowerCase();
    const aliased = LEVEL_ALIASES[normalized] || normalized;
    if (definition.values.includes(aliased)) return aliased;
  }

  if (strict) throw new Error(`不支持的语义属性值：${key}`);
  return 'unknown';
}

function emptyAttributes(source, confidence) {
  return Object.fromEntries(Object.keys(SEMANTIC_ATTRIBUTE_DEFINITIONS).map((key) => [key, {
    value: 'unknown',
    confidence: 0,
    source,
    evidence: []
  }]));
}

export function normalizeSemanticAttributes(rawAttributes = {}, { source = 'provider-structured', confidence = 0, strict = false } = {}) {
  if (rawAttributes === null || typeof rawAttributes !== 'object' || Array.isArray(rawAttributes)) {
    if (strict) throw new Error('语义属性必须是物件。');
    return emptyAttributes(source, confidence);
  }

  const attributes = emptyAttributes(source, confidence);
  for (const key of Object.keys(SEMANTIC_ATTRIBUTE_DEFINITIONS)) {
    const raw = rawAttributes[key];
    if (raw === undefined) continue;
    const details = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    attributes[key] = {
      value: normalizeAttributeValue(key, raw, { strict }),
      confidence: normalizeConfidence(details.confidence, confidence),
      source,
      evidence: normalizeEvidence(details.evidence)
    };
  }
  return attributes;
}

function severityRank(value) {
  return { low: 1, medium: 2, high: 3 }[value] || 0;
}

function attributeRank(key, value) {
  if (value === 'unknown') return -1;
  const definition = SEMANTIC_ATTRIBUTE_DEFINITIONS[key];
  if (definition.type === 'boolean') return value ? 1 : 0;
  const order = definition.type === 'count'
    ? ['none', 'few', 'many']
    : definition.type === 'screen'
      ? ['none', 'slides', 'code', 'ui', 'document', 'video']
      : ['none', 'low', 'moderate', 'high'];
  return Math.max(0, order.indexOf(value));
}

function riskFromAttribute(id, severity, evidence, source) {
  return {
    id,
    label: SEMANTIC_RISK_DEFINITIONS[id],
    severity,
    basis: source,
    evidence: normalizeEvidence(evidence)
  };
}

function deriveRisks(attributes, source) {
  const risks = [];
  const add = (id, severity, keys) => {
    const evidence = keys.flatMap((key) => attributes[key]?.evidence || []);
    risks.push(riskFromAttribute(id, severity, evidence, source));
  };

  if (['moderate', 'high'].includes(attributes.textDetail.value)) add('text_edge_bleed', attributes.textDetail.value === 'high' ? 'high' : 'medium', ['textDetail']);
  if (['moderate', 'high'].includes(attributes.fineTexture.value)) add('texture_smearing', attributes.fineTexture.value === 'high' ? 'high' : 'medium', ['fineTexture']);
  if (['moderate', 'high'].includes(attributes.motion.value)) add('motion_blocking', attributes.motion.value === 'high' ? 'high' : 'medium', ['motion']);
  if (['moderate', 'high'].includes(attributes.sceneCuts.value)) add('transition_quality', attributes.sceneCuts.value === 'high' ? 'high' : 'medium', ['sceneCuts']);
  if (['moderate', 'high'].includes(attributes.darkGradients.value) || ['moderate', 'high'].includes(attributes.bandingRisk.value)) {
    const dark = attributes.darkGradients.value;
    const banding = attributes.bandingRisk.value;
    add('dark_banding', severityRank(banding) > severityRank(dark) ? banding : dark, ['darkGradients', 'bandingRisk']);
  }
  if (['moderate', 'high'].includes(attributes.noiseGrain.value)) add('noise_cost', attributes.noiseGrain.value === 'high' ? 'high' : 'medium', ['noiseGrain']);
  if (attributes.faces.value === 'many') add('face_detail', 'medium', ['faces']);
  if (attributes.crowd.value === 'many') add('crowd_texture', 'medium', ['crowd']);
  if (['moderate', 'high'].includes(attributes.foliage.value) || ['moderate', 'high'].includes(attributes.water.value)) {
    add('foliage_water_detail', 'medium', ['foliage', 'water']);
  }
  if (['moderate', 'high'].includes(attributes.flicker.value)) add('flicker_instability', attributes.flicker.value === 'high' ? 'high' : 'medium', ['flicker']);
  return risks;
}

function mergeRisks(riskSets) {
  const merged = new Map();
  for (const risks of riskSets) {
    for (const risk of risks) {
      const previous = merged.get(risk.id);
      if (!previous || severityRank(risk.severity) > severityRank(previous.severity)) {
        merged.set(risk.id, risk);
      } else if (previous) {
        previous.evidence = [...new Set([...previous.evidence, ...risk.evidence])].slice(0, 6);
      }
    }
  }
  return [...merged.values()];
}

export function normalizeSemanticRisks(rawRisks, attributes, { source = 'provider-structured', strict = false } = {}) {
  const derived = deriveRisks(attributes, source);
  if (!Array.isArray(rawRisks)) return derived;
  const normalized = [];
  for (const raw of rawRisks) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || '').trim();
    if (!SEMANTIC_RISK_DEFINITIONS[id]) {
      if (strict) throw new Error(`不支持的语义风险：${id}`);
      continue;
    }
    const severity = String(raw.severity || '').trim().toLowerCase();
    if (!['low', 'medium', 'high'].includes(severity)) {
      if (strict) throw new Error(`不支持的语义风险等级：${id}`);
      continue;
    }
    normalized.push({
      id,
      label: SEMANTIC_RISK_DEFINITIONS[id],
      severity,
      basis: source,
      evidence: normalizeEvidence(raw.evidence)
    });
  }
  return mergeRisks([derived, normalized]);
}

export function buildLabelPriorSemantics(inference, { provider = 'huawei-modelarts', modelId = null } = {}) {
  if (!inference?.label || !SEMANTIC_LABELS[inference.label]) throw new Error('未返回支持的语义标签。');
  const confidence = normalizeConfidence(inference.confidence);
  const source = 'label-prior';
  const rawAttributes = Object.fromEntries(Object.entries(LABEL_PRIORS[inference.label]).map(([key, value]) => [key, {
    value,
    confidence,
    evidence: [`由顶层类别「${SEMANTIC_LABELS[inference.label]}」推导；属风险先验，并非独立观测。`]
  }]));
  const attributes = normalizeSemanticAttributes(rawAttributes, { source, confidence });
  return {
    schemaVersion: SEMANTIC_SCHEMA_VERSION,
    label: inference.label,
    source,
    provider,
    modelId,
    attributes,
    risks: deriveRisks(attributes, source),
    evidence: [`顶层语义类别：${SEMANTIC_LABELS[inference.label]}；细项属性由类别先验补全。`]
  };
}

export function normalizeStructuredSemantics(payload, { label, confidence, provider = 'external-multimodal', modelId = null, strict = true } = {}) {
  if (!label || !SEMANTIC_LABELS[label]) throw new Error('结构化语义回应缺少支持的顶层标签。');
  const source = 'provider-structured';
  const normalizedConfidence = normalizeConfidence(confidence);
  const attributes = normalizeSemanticAttributes(payload?.attributes || {}, { source, confidence: normalizedConfidence, strict });
  return {
    schemaVersion: SEMANTIC_SCHEMA_VERSION,
    label,
    source,
    provider: cleanText(provider, 80) || 'external-multimodal',
    modelId: modelId ? cleanText(modelId, 120) : null,
    attributes,
    risks: normalizeSemanticRisks(payload?.risks, attributes, { source, strict }),
    evidence: normalizeEvidence(payload?.evidence)
  };
}

function mostCommon(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || values.indexOf(a[0]) - values.indexOf(b[0]))[0]?.[0] || 'unknown';
}

export function aggregateSemanticProfiles(predictions, { label, confidence, provider = 'huawei-modelarts', modelId = null } = {}) {
  const structured = predictions.map((prediction) => prediction.semanticProfile).filter((profile) => profile?.source === 'provider-structured');
  if (!structured.length) return buildLabelPriorSemantics({ label, confidence }, { provider, modelId });

  const source = 'provider-structured';
  const attributes = emptyAttributes(source, normalizeConfidence(confidence));
  for (const key of Object.keys(SEMANTIC_ATTRIBUTE_DEFINITIONS)) {
    const entries = structured.map((profile) => profile.attributes?.[key]).filter((attribute) => attribute && attribute.value !== 'unknown');
    if (!entries.length) continue;
    const definition = SEMANTIC_ATTRIBUTE_DEFINITIONS[key];
    const values = entries.map((entry) => entry.value);
    const value = definition.type === 'screen'
      ? mostCommon(values)
      : values.reduce((best, current) => attributeRank(key, current) > attributeRank(key, best) ? current : best, values[0]);
    const matching = entries.filter((entry) => entry.value === value);
    attributes[key] = {
      value,
      confidence: matching.reduce((sum, entry) => sum + normalizeConfidence(entry.confidence), 0) / matching.length,
      source,
      evidence: [...new Set(matching.flatMap((entry) => entry.evidence || []))].slice(0, 6)
    };
  }

  return {
    schemaVersion: SEMANTIC_SCHEMA_VERSION,
    label,
    source,
    provider: structured[0].provider || provider,
    modelId: structured[0].modelId || modelId,
    attributes,
    risks: mergeRisks(structured.map((profile) => profile.risks || [])),
    evidence: [...new Set(structured.flatMap((profile) => profile.evidence || []))].slice(0, 6)
  };
}

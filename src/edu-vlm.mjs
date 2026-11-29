import { performance } from 'node:perf_hooks';
import { extractInferenceFrames } from './analyzer.mjs';
import { buildAiLedPrompt, normalizeAiDecision } from './ai-led-recommender.mjs';
import {
  normalizeSemanticLabel,
  normalizeStructuredSemantics,
  sanitizeSemanticEvidence,
  SEMANTIC_LABELS
} from './semantic-schema.mjs';

const DEFAULT_ENDPOINT = 'https://w2.edu101.com/v1/chat/model';
const DEFAULT_MODEL = 'qwen3.8-27b';
const DEFAULT_TIMEOUT_MS = 45000;
const DEFAULT_TRIGGER_CONFIDENCE = 0.55;
const DEFAULT_TRIGGER_AGREEMENT = 0.67;

const RISK_IDS = [
  'text_edge_bleed',
  'texture_smearing',
  'motion_blocking',
  'transition_quality',
  'dark_banding',
  'noise_cost',
  'face_detail',
  'crowd_texture',
  'foliage_water_detail',
  'flicker_instability'
];

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function normalizeConfidence(value, fallback = 0) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return clamp(fallback, 0, 1);
  return clamp(numeric > 1 && numeric <= 100 ? numeric / 100 : numeric, 0, 1);
}

function requestSignal(signal, timeoutMs) {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function redact(value, apiKey) {
  let text = String(value || '');
  if (apiKey) text = text.replaceAll(apiKey, '[redacted]');
  return text;
}

function extractMessageContent(payload) {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((item) => typeof item === 'string' ? item : item?.text || '')
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

function parseJsonObject(content, providerLabel = 'Edu VLM') {
  const text = String(content || '').trim();
  if (!text) throw new Error(`${providerLabel} 回应内容为空。`);
  const unfenced = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(unfenced);
  } catch {
    const start = unfenced.indexOf('{');
    const end = unfenced.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error(`${providerLabel} 回应并非有效 JSON。`);
    try {
      return JSON.parse(unfenced.slice(start, end + 1));
    } catch {
      throw new Error(`${providerLabel} 回应并非有效 JSON。`);
    }
  }
}

function cleanEvidence(value) {
  const entries = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(entries.map(sanitizeSemanticEvidence).filter(Boolean))].slice(0, 8);
}

export function buildEduVlmPrompt() {
  return `You are a visual quality analyst for image and video compression. Analyze all supplied frames as one media item. Return ONLY one valid JSON object, with no markdown and no extra text.

Use exactly this JSON shape:
{
  "label": "text_screen|portrait|nature_detail|high_motion|low_light|city_motion|crowd_motion|general",
  "confidence": 0.0,
  "summary": "one concise sentence describing the visible content",
  "attributes": {
    "textDetail": {"value": "none|low|moderate|high|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "fineTexture": {"value": "none|low|moderate|high|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "motion": {"value": "none|low|moderate|high|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "cameraShake": {"value": false, "confidence": 0.0, "evidence": "short visual evidence"},
    "sceneCuts": {"value": "none|low|moderate|high|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "flicker": {"value": "none|low|moderate|high|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "darkGradients": {"value": "none|low|moderate|high|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "noiseGrain": {"value": "none|low|moderate|high|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "faces": {"value": "none|few|many|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "crowd": {"value": "none|few|many|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "foliage": {"value": "none|low|moderate|high|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "water": {"value": "none|low|moderate|high|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "screenContent": {"value": "none|slides|code|ui|document|video|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "bandingRisk": {"value": "none|low|moderate|high|unknown", "confidence": 0.0, "evidence": "short visual evidence"},
    "blockingRisk": {"value": "none|low|moderate|high|unknown", "confidence": 0.0, "evidence": "short visual evidence"}
  },
  "risks": [
    {"id": "text_edge_bleed|texture_smearing|motion_blocking|transition_quality|dark_banding|noise_cost|face_detail|crowd_texture|foliage_water_detail|flicker_instability", "severity": "low|medium|high", "evidence": "short visual evidence"}
  ],
  "evidence": ["short visual evidence"]
}

Rules:
- Use "unknown" when a property cannot be observed reliably.
- cameraShake must be a JSON boolean.
- risks may be an empty array.
- Do not output CRF, bitrate, GOP, codec, preset, or any compression parameter.
- Do not invent objects, text, or events that are not visible.`;
}

export function readEduVlmConfig(env = process.env) {
  const timeoutMs = Number(env.EDU_VLM_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);
  const triggerConfidence = Number(env.EDU_VLM_TRIGGER_CONFIDENCE || DEFAULT_TRIGGER_CONFIDENCE);
  const triggerAgreement = Number(env.EDU_VLM_TRIGGER_AGREEMENT || DEFAULT_TRIGGER_AGREEMENT);
  const sampleCount = Number(env.EDU_VLM_SAMPLE_FRAMES || 3);
  const apiKey = env.EDU_API || '';
  return {
    apiKey,
    endpoint: env.EDU_VLM_ENDPOINT || DEFAULT_ENDPOINT,
    model: env.EDU_VLM_MODEL || DEFAULT_MODEL,
    timeoutMs: Number.isFinite(timeoutMs) ? timeoutMs : DEFAULT_TIMEOUT_MS,
    triggerConfidence: Number.isFinite(triggerConfidence) ? clamp(triggerConfidence, 0, 1) : DEFAULT_TRIGGER_CONFIDENCE,
    triggerAgreement: Number.isFinite(triggerAgreement) ? clamp(triggerAgreement, 0, 1) : DEFAULT_TRIGGER_AGREEMENT,
    sampleCount: Number.isFinite(sampleCount) ? Math.max(1, Math.min(6, Math.round(sampleCount))) : 3,
    configured: Boolean(apiKey)
  };
}

export function shouldTriggerEduVlm(inference, { force = false, triggerConfidence = DEFAULT_TRIGGER_CONFIDENCE, triggerAgreement = DEFAULT_TRIGGER_AGREEMENT } = {}) {
  if (force) return { triggered: true, reason: '用户手动要求 AI 深度分析。' };
  const confidence = Number(inference?.confidence);
  const agreement = Number(inference?.frameAgreement);
  if (Number.isFinite(confidence) && confidence < triggerConfidence) {
    return { triggered: true, reason: `ModelArts 语义信心 ${(confidence * 100).toFixed(1)}% 低于 ${(triggerConfidence * 100).toFixed(0)}% 门槛。` };
  }
  if (Number.isFinite(agreement) && agreement < triggerAgreement) {
    return { triggered: true, reason: `ModelArts 抽样帧一致度 ${(agreement * 100).toFixed(1)}% 低于 ${(triggerAgreement * 100).toFixed(0)}% 门槛。` };
  }
  return { triggered: false, reason: 'ModelArts 信心及帧一致度充足，未觸发額外 API。' };
}

export class EduVlmClient {
  constructor({
    apiKey,
    endpoint = DEFAULT_ENDPOINT,
    model = DEFAULT_MODEL,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    thinking,
    maxCompletionTokens,
    fetchImpl = fetch,
    provider = 'edu-qwen-vlm',
    providerLabel = 'Edu VLM',
    credentialName = 'EDU_API'
  } = {}) {
    if (!apiKey) throw new Error(`缺少 ${credentialName}。`);
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '::1'].includes(url.hostname)) {
      throw new Error(`${providerLabel} endpoint 必须使用 HTTPS。`);
    }
    this.apiKey = apiKey;
    this.endpoint = url.toString();
    this.model = model;
    this.timeoutMs = timeoutMs;
    this.thinking = thinking;
    this.maxCompletionTokens = maxCompletionTokens;
    this.fetchImpl = fetchImpl;
    this.provider = provider;
    this.providerLabel = providerLabel;
    this.credentialName = credentialName;
  }

  async analyze(images, options = {}) {
    const { signal, decisionMode = 'semantic' } = options;
    if (!['semantic', 'parameters'].includes(decisionMode)) throw new Error(`${this.providerLabel} 不支持的分析模式。`);
    const prompt = options.prompt || (decisionMode === 'parameters'
      ? buildAiLedPrompt(options)
      : buildEduVlmPrompt());
    if (!Array.isArray(images) || !images.length) throw new Error(`${this.providerLabel} 输入影像为空。`);
    if (images.length > 6) throw new Error(`${this.providerLabel} 单次最多分析 6 帧。`);
    for (const image of images) {
      if (!Buffer.isBuffer(image) || image.length < 2) throw new Error(`${this.providerLabel} 输入影像无效。`);
    }

    const content = [
      { type: 'text', text: prompt },
      ...images.map((image) => ({
        type: 'image_url',
        image_url: { url: `data:image/jpeg;base64,${image.toString('base64')}` }
      }))
    ];
    const body = {
      model: this.model,
      messages: [{ role: 'user', content }],
      stream: false,
      ...(this.thinking ? { thinking: this.thinking } : {}),
      ...(Number.isFinite(Number(this.maxCompletionTokens))
        ? { max_completion_tokens: Number(this.maxCompletionTokens) }
        : {})
    };

    let response;
    try {
      response = await this.fetchImpl(this.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(body),
        signal: requestSignal(signal, this.timeoutMs)
      });
    } catch (error) {
      if (signal?.aborted) throw new Error('CANCELLED');
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw new Error(`${this.providerLabel} 推理超时。`);
      throw new Error(`${this.providerLabel} 连线失败：${redact(error.message, this.apiKey)}`);
    }

    const responseText = await response.text();
    let payload;
    try {
      payload = JSON.parse(responseText);
    } catch {
      throw new Error(`${this.providerLabel} 回应并非有效 JSON（HTTP ${response.status}）。`);
    }

    if (!response.ok || payload?.value === 'error' || payload?.error) {
      const detail = payload?.msg || payload?.error?.message || payload?.error || response.statusText || 'unknown error';
      throw new Error(`${this.providerLabel} 推理失败（HTTP ${response.status}）：${redact(detail, this.apiKey).slice(0, 300)}`);
    }

    const messageContent = extractMessageContent(payload);
    const raw = parseJsonObject(messageContent, this.providerLabel);
    const label = normalizeSemanticLabel(raw.label || raw.predicted_label || raw.class);
    if (!SEMANTIC_LABELS[label]) throw new Error(`${this.providerLabel} 返回不支持的语义标签：${label || 'empty'}`);
    const confidence = normalizeConfidence(raw.confidence ?? raw.predicted_confidence, 0.5);
    const summary = sanitizeSemanticEvidence(raw.summary || '');
    const evidence = cleanEvidence([summary, ...(Array.isArray(raw.evidence) ? raw.evidence : raw.evidence ? [raw.evidence] : [])]);
    const semanticProfile = normalizeStructuredSemantics({
      attributes: raw.attributes || {},
      risks: Array.isArray(raw.risks) ? raw.risks.filter((risk) => RISK_IDS.includes(risk?.id)) : [],
      evidence
    }, {
      label,
      confidence,
      provider: this.provider,
      modelId: this.model,
      strict: true
    });

    let decision = null;
    let decisionError = null;
    if (decisionMode === 'parameters') {
      try {
        decision = normalizeAiDecision(raw.decision, {
          kind: options.kind,
          metadata: options.metadata,
          goal: options.goal,
          resolution: options.resolution,
          availableEncoders: options.availableEncoders
        });
      } catch (error) {
        decisionError = error.message;
      }
    }
    return {
      provider: this.provider,
      modelId: this.model,
      responseModel: payload.model || null,
      label,
      scenarioLabel: SEMANTIC_LABELS[label],
      confidence,
      scores: [{ label, score: confidence }],
      semanticProfile,
      summary,
      ...(decision ? { decision } : {}),
      ...(decisionError ? { decisionError } : {}),
      usage: payload.usage || null
    };
  }
}

export async function inferMediaWithEduVlm({
  file,
  kind,
  metadata,
  client,
  extractFrames = extractInferenceFrames,
  sampleCount = 3,
  signal,
  decisionMode = 'semantic',
  goal = 'balanced',
  resolution = 'original',
  targetSizeMb = null,
  availableEncoders = null
}) {
  if (!client?.analyze) throw new Error(`${client?.providerLabel || '外部 VLM'} 策略未设定推理用户端。`);
  const extractionStartedAt = performance.now();
  const frames = await extractFrames(file, kind, metadata, { sampleCount });
  const extractionMs = performance.now() - extractionStartedAt;
  const inferenceStartedAt = performance.now();
  const result = await client.analyze(frames.map((frame) => frame.buffer), {
    signal,
    decisionMode,
    kind,
    metadata,
    goal,
    resolution,
    targetSizeMb,
    availableEncoders
  });
  const inferenceMs = performance.now() - inferenceStartedAt;
  return {
    ...result,
    frameCount: frames.length,
    frameAgreement: null,
    extractionMs,
    inferenceMs,
    totalMs: extractionMs + inferenceMs,
    samples: frames.map((frame) => ({ timestampSeconds: frame.timestampSeconds }))
  };
}

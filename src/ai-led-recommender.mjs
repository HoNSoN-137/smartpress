import { CODECS, isCodecAvailable } from './codec-policy.mjs';
import { SEMANTIC_LABELS, SEMANTIC_SCHEMA_VERSION } from './semantic-schema.mjs';

export const AI_LED_DECISION_SCHEMA_VERSION = '1.0';

const GOALS = new Set(['smallest', 'balanced', 'quality', 'turbo']);
const RESOLUTIONS = new Set(['original', '1080', '720', '480']);
const X264_X265_PRESETS = new Set([
  'ultrafast', 'superfast', 'veryfast', 'faster', 'fast', 'medium', 'slow', 'slower', 'veryslow'
]);
const AUDIO_BITRATES = new Set([64, 96, 128, 160, 192, 256]);
const IMAGE_FORMATS = new Set(['webp', 'jpeg']);

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function cleanText(value, maximumLength = 240) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.length > maximumLength ? `${text.slice(0, maximumLength - 1)}…` : text;
}

function cleanTextList(value, { minimum = 0, maximum = 6, maximumLength = 240 } = {}) {
  const entries = Array.isArray(value) ? value : value ? [value] : [];
  const cleaned = [...new Set(entries.map((entry) => cleanText(entry)).filter(Boolean))];
  if (cleaned.length < minimum) throw new Error(`AI 决策至少需要 ${minimum} 条理由。`);
  return cleaned.slice(0, maximum).map((entry) => entry.slice(0, maximumLength));
}

function confidence(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) throw new Error('AI 决策缺少有效置信度。');
  return clamp(numeric > 1 && numeric <= 100 ? numeric / 100 : numeric, 0, 1);
}

function integer(value, minimum, maximum, label) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || !Number.isInteger(numeric) || numeric < minimum || numeric > maximum) {
    throw new Error(`AI 决策的 ${label} 必须是 ${minimum} 至 ${maximum} 的整数。`);
  }
  return numeric;
}

function targetScale(metadata, resolution) {
  if (resolution === 'original' || metadata.height <= Number(resolution)) return null;
  return `scale=-2:${resolution}`;
}

export function buildAiLedPrompt({ kind = 'video', metadata = {}, goal = 'balanced', resolution = 'original', targetSizeMb = null } = {}) {
  const mediaKind = kind === 'image' ? 'image' : 'video';
  const decisionShape = mediaKind === 'video'
    ? `"video": {
      "codec": "h264|h265|av1",
      "crf": 22,
      "preset": "medium",
      "audioBitrate": 128
    }`
    : `"image": {
      "format": "webp|jpeg",
      "quality": 80,
      "method": 4
    }`;
  const constraints = mediaKind === 'video'
    ? `- codec must be exactly h264, h265, or av1.
- CRF must be an integer: h264 16-30, h265 16-32, av1 16-40.
- For h264/h265, preset must be one of ultrafast, superfast, veryfast, faster, fast, medium, slow, slower, veryslow.
- For av1, preset must be the string "6"; the runtime maps it to the available AV1 encoder.
- audioBitrate must be null when there is no audio; otherwise choose 64, 96, 128, 160, 192, or 256.
- In target-size mode, choose codec and preset for quality; the runtime calculates bitrate from the hard size budget and ignores any bitrate advice.`
    : `- format must be exactly webp or jpeg.
- quality must be an integer from 40 to 95.
- method must be an integer from 0 to 6 and is used only for WebP.`;
  return `You are the core compression decision model for SmartPress. Analyze all supplied frames as one ${mediaKind} item and choose bounded, content-adaptive encoding settings. Return ONLY one valid JSON object, with no markdown and no extra text.

Context:
${JSON.stringify({
  mediaKind,
  width: metadata.width ?? null,
  height: metadata.height ?? null,
  durationSeconds: metadata.duration ?? null,
  hasAudio: metadata.hasAudio === true,
  goal,
  requestedResolution: resolution,
  targetSizeMb
})}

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
  "risks": [],
  "evidence": ["short visual evidence"],
  "decision": {
    "confidence": 0.0,
    "rationale": ["why these settings fit the visible content and goal"],
    "evidence": ["visible evidence supporting the decision"],
    ${decisionShape}
  }
}

Decision rules:
${constraints}
- Respect the user's compression goal: smallest favors smaller output, quality favors detail, balanced balances both.
- The requested resolution is a hard user boundary. Do not propose a different resolution.
- Use "unknown" when an attribute cannot be observed reliably.
- cameraShake must be a JSON boolean; risks may be an empty array.
- Do not output FFmpeg commands, shell commands, file paths, URLs, or credentials.
- Do not invent objects, text, or events that are not visible.
- The runtime validates every decision field and falls back to a semantic rule policy if validation fails.`;
}

export function normalizeAiDecision(rawDecision, { kind = 'video', metadata = {}, goal = 'balanced', resolution = 'original', availableEncoders = null } = {}) {
  if (!GOALS.has(goal)) throw new Error('不支持的 AI 决策目标。');
  if (!RESOLUTIONS.has(resolution)) throw new Error('不支持的 AI 决策输出分辨率。');
  if (!rawDecision || typeof rawDecision !== 'object' || Array.isArray(rawDecision)) {
    throw new Error('AI 未返回有效的决策对象。');
  }
  const mediaKind = kind === 'image' ? 'image' : 'video';
  const common = {
    schemaVersion: AI_LED_DECISION_SCHEMA_VERSION,
    mediaKind,
    confidence: confidence(rawDecision.confidence),
    rationale: cleanTextList(rawDecision.rationale ?? rawDecision.reasons, { minimum: 1, maximum: 4 }),
    evidence: cleanTextList(rawDecision.evidence, { maximum: 6 })
  };

  if (mediaKind === 'image') {
    const image = rawDecision.image;
    if (!image || typeof image !== 'object' || Array.isArray(image)) throw new Error('AI 未返回图片决策。');
    const format = String(image.format || '').trim().toLowerCase();
    if (!IMAGE_FORMATS.has(format)) throw new Error('AI 决策的图片格式不在白名单内。');
    return {
      ...common,
      image: {
        format,
        quality: integer(image.quality, 40, 95, '图片质量'),
        method: integer(image.method, 0, 6, 'WebP 编码努力程度')
      }
    };
  }

  const video = rawDecision.video;
  if (!video || typeof video !== 'object' || Array.isArray(video)) throw new Error('AI 未返回视频决策。');
  const codec = String(video.codec || '').trim().toLowerCase();
  if (!Object.hasOwn(CODECS, codec)) throw new Error('AI 决策的视频编码不在白名单内。');
  if (availableEncoders && !isCodecAvailable(codec, availableEncoders)) {
    throw new Error(`当前 FFmpeg 未提供 AI 选择的 ${CODECS[codec].label} 编码器。`);
  }
  const definition = CODECS[codec];
  const crf = integer(video.crf, definition.minCrf, definition.maxCrf, 'CRF');
  let preset;
  if (codec === 'av1') {
    if (String(video.preset) !== '6') throw new Error('AI 决策的 AV1 preset 必须为 6。');
    preset = '6';
  } else {
    preset = String(video.preset || '').trim().toLowerCase();
    if (!X264_X265_PRESETS.has(preset)) throw new Error('AI 决策的编码速度预设不在白名单内。');
  }
  let audioBitrate = null;
  if (metadata.hasAudio) {
    audioBitrate = integer(video.audioBitrate, 64, 256, '音频码率');
    if (!AUDIO_BITRATES.has(audioBitrate)) throw new Error('AI 决策的音频码率不在白名单内。');
  } else if (video.audioBitrate !== null && video.audioBitrate !== undefined && video.audioBitrate !== '') {
    throw new Error('原片没有音轨，AI 决策不得设置音频码率。');
  }
  return {
    ...common,
    video: { codec, crf, preset, audioBitrate }
  };
}

export function recommendAiLedParameters({
  kind,
  inference,
  metadata,
  goal = 'balanced',
  resolution = 'original',
  strategy = 'ai-led',
  providerLabel = 'External VLM'
}) {
  if (inference?.decisionError) throw new Error(inference.decisionError);
  const decision = normalizeAiDecision(inference?.decision, { kind, metadata, goal, resolution });
  const scale = targetScale(metadata, resolution);
  const semanticConfidence = Number(inference?.confidence) || 0;
  const reasons = [
    `${providerLabel} 将内容识别为「${SEMANTIC_LABELS[inference.label]}」，语义置信度 ${(semanticConfidence * 100).toFixed(1)}%。`,
    '核心编码参数由外部多模态模型提出；CPU／FFmpeg 只执行经过白名单、类型与范围校验的决策。',
    ...decision.rationale
  ];
  if (scale) reasons.push(`用户设置输出高度上限为 ${resolution}p。`);
  if (decision.video?.audioBitrate) reasons.push(`AI 选择 AAC ${decision.video.audioBitrate} kbps 音频码率。`);
  const common = {
    mediaKind: kind,
    scale,
    model: 'smartpress-ai-led-v1',
    strategy,
    scenario: inference.label,
    scenarioLabel: SEMANTIC_LABELS[inference.label],
    confidence: Math.round(decision.confidence * 100),
    semanticConfidence,
    frameAgreement: inference.frameAgreement ?? 1,
    inferenceFrameCount: inference.frameCount || 1,
    modelId: inference.modelId || inference.semanticProfile?.modelId || null,
    serviceId: inference.serviceId || null,
    semanticSchemaVersion: SEMANTIC_SCHEMA_VERSION,
    semanticProfile: inference.semanticProfile,
    semanticRisks: inference.semanticProfile?.risks || [],
    decision: {
      ...decision,
      numericAuthority: 'external-vlm-constrained',
      validation: 'schema-and-bounds-validated',
      fallbackUsed: false
    },
    reasons
  };
  if (kind === 'image') {
    return {
      ...common,
      format: decision.image.format,
      quality: decision.image.quality,
      method: decision.image.method
    };
  }
  const codec = CODECS[decision.video.codec];
  return {
    ...common,
    codec: codec.encoders[0],
    codecChoice: decision.video.codec,
    container: codec.container,
    crf: decision.video.crf,
    preset: decision.video.preset,
    pixelFormat: codec.pixelFormat,
    audioBitrate: decision.video.audioBitrate,
    faststart: true
  };
}

export const CODEC_PROFILES = {
  compatibility: {
    id: 'compatibility',
    label: '兼容性优先',
    description: '预设自动使用 H.264，播放器支持最广泛。'
  },
  storage: {
    id: 'storage',
    label: '存储优先',
    description: '自动在 H.265／AV1 之间取舍，偏向更小文件。'
  }
};

export const CODECS = {
  h264: {
    id: 'h264',
    label: 'H.264 / AVC',
    encoders: ['libx264'],
    twoPassEncoders: ['libx264'],
    vbvEncoders: ['libx264'],
    presets: { libx264: 'medium' },
    presetLabels: { libx264: 'medium' },
    container: 'mp4',
    pixelFormat: 'yuv420p',
    crfOffset: 0,
    minCrf: 16,
    maxCrf: 30,
    tradeoff: '兼容性最好；压缩效率一般较 H.265／AV1 低。'
  },
  h265: {
    id: 'h265',
    label: 'H.265 / HEVC',
    encoders: ['libx265'],
    twoPassEncoders: ['libx265'],
    vbvEncoders: ['libx265'],
    presets: { libx265: 'medium' },
    presetLabels: { libx265: 'medium' },
    container: 'mp4',
    pixelFormat: 'yuv420p',
    crfOffset: 2,
    minCrf: 16,
    maxCrf: 32,
    tradeoff: '压缩效率和编码速度较平衡；支持可靠的 Two-pass ABR。'
  },
  av1: {
    id: 'av1',
    label: 'AV1',
    encoders: ['libsvtav1', 'libaom-av1', 'librav1e'],
    twoPassEncoders: ['libaom-av1'],
    vbvEncoders: [],
    presets: { libsvtav1: 6, 'libaom-av1': 4, librav1e: 6 },
    presetLabels: { libsvtav1: '6', 'libaom-av1': '4', librav1e: '6' },
    container: 'mp4',
    pixelFormat: 'yuv420p',
    crfOffset: 8,
    minCrf: 16,
    maxCrf: 40,
    tradeoff: '压缩潜力高，但 CPU 编码时间通常较长；旧播放器未必支持。'
  }
};

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function getCodecProfile(profile = 'compatibility') {
  if (!Object.hasOwn(CODEC_PROFILES, profile)) throw new Error('不支持的编码偏好。');
  return CODEC_PROFILES[profile];
}

export function getCodec(codec) {
  if (!Object.hasOwn(CODECS, codec)) throw new Error('不支持的视频编码。');
  return CODECS[codec];
}

export function selectEncoder(codec, availableEncoders) {
  const definition = getCodec(codec);
  const available = availableEncoders instanceof Set
    ? availableEncoders
    : new Set(availableEncoders || []);
  const encoder = definition.encoders.find((candidate) => available.has(candidate));
  if (!encoder) {
    throw new Error(`FFmpeg 未提供 ${definition.label} 编码器；可安装 ${definition.encoders.join('／')} 后再试。`);
  }
  return encoder;
}

export function isCodecAvailable(codec, availableEncoders) {
  try {
    selectEncoder(codec, availableEncoders);
    return true;
  } catch {
    return false;
  }
}

function av1AutoCandidate(metadata, features) {
  const duration = Number(metadata?.duration) || 0;
  const height = Number(metadata?.height) || 0;
  const motion = Number(features?.motion);
  const motionAcceptable = !Number.isFinite(motion) || motion <= 0.08;
  return height > 0 && height <= 720 && duration > 0 && duration <= 600 && motionAcceptable;
}

function available(codec, availableEncoders) {
  return isCodecAvailable(codec, availableEncoders);
}

export function selectCodecPolicy({
  profile = 'compatibility',
  requestedCodec = 'auto',
  requestedBy = 'auto',
  metadata = {},
  features = null,
  targetSizeMode = false,
  availableEncoders = new Set()
} = {}) {
  const profileDefinition = getCodecProfile(profile);
  if (!['auto', ...Object.keys(CODECS)].includes(requestedCodec)) throw new Error('不支持的视频编码选择。');

  let codec;
  let reason;
  if (requestedCodec !== 'auto') {
    codec = requestedCodec;
    reason = requestedBy === 'ai'
      ? `AI 决策选择 ${getCodec(codec).label}，已通过编码器可用性检查。`
      : `用户进阶指定 ${getCodec(codec).label}，覆盖自动编码决策。`;
  } else if (profile === 'compatibility') {
    codec = 'h264';
    reason = '兼容性优先 profile 固定自动选择 H.264，确保较广泛播放器支持。';
  } else if (targetSizeMode) {
    codec = 'h265';
    reason = '指定大小模式需要稳定码率控制，自动选用支持 Two-pass ABR 的 H.265。';
  } else if (available('av1', availableEncoders) && av1AutoCandidate(metadata, features)) {
    codec = 'av1';
    reason = Number.isFinite(Number(features?.motion))
      ? '素材较短、分辨率较低，而且运动幅度较温和，AV1 编码开销较可控，自动选择 AV1 追求压缩效率。'
      : '素材较短、分辨率较低，AV1 编码开销较可控，自动选择 AV1 追求压缩效率；没有使用 v4 运动特征。';
  } else {
    codec = 'h265';
    reason = '存储优先 profile 自动选择 H.265，在压缩效率和 CPU 编码速度之间取得平衡。';
  }

  const manuallyRequested = requestedCodec !== 'auto';
  if (!available(codec, availableEncoders)) {
    if (manuallyRequested) {
      throw new Error(`FFmpeg 未提供所选的 ${getCodec(codec).label} 编码器；请改用自动选择或安装所需编码器。`);
    }
    const fallback = ['h265', 'h264'].find((candidate) => available(candidate, availableEncoders));
    if (!fallback) throw new Error('FFmpeg 未提供 H.264、H.265 或 AV1 编码器。');
    reason += ` 目前缺少 ${getCodec(codec).label} 编码器，已退回 ${getCodec(fallback).label}。`;
    codec = fallback;
  }

  const definition = getCodec(codec);
  const encoder = selectEncoder(codec, availableEncoders);
  const twoPass = definition.twoPassEncoders.includes(encoder);
  const vbvSupported = definition.vbvEncoders.includes(encoder);
  if (targetSizeMode && !twoPass) {
    reason += vbvSupported
      ? ' 此编码器不支持 Two-pass，改用单次 ABR＋VBV，并在编码后核对实际大小。'
      : ' 此编码器不支持 Two-pass 或目前 ABR 模式的 VBV 限制，改用单次 ABR，并在编码后核对实际大小。';
  }

  return {
    profile,
    profileLabel: profileDefinition.label,
    codec,
    codecLabel: definition.label,
    encoder,
    auto: requestedCodec === 'auto' && requestedBy !== 'ai',
    requestedBy,
    requestedCodec,
    reason,
    preset: definition.presets[encoder],
    presetLabel: definition.presetLabels[encoder],
    container: definition.container,
    pixelFormat: definition.pixelFormat,
    rateControl: targetSizeMode ? (twoPass ? 'two-pass-abr' : 'single-pass-abr') : 'crf',
    twoPass,
    vbvSupported
  };
}

export function applyCodecPolicy(baseRecommendation, policy, { preserveAiDecision = false } = {}) {
  if (baseRecommendation?.mediaKind !== 'video') throw new Error('编码偏好目前只支持影片。');
  if (policy?.rateControl !== 'crf') throw new Error('CRF 模式缺少有效编码偏好。');
  const definition = getCodec(policy.codec);
  const aiLed = preserveAiDecision && baseRecommendation?.decision?.numericAuthority === 'external-vlm-constrained';
  const crf = clamp(Math.round(Number(baseRecommendation.crf) + (aiLed ? 0 : definition.crfOffset)), definition.minCrf, definition.maxCrf);
  const preservePreset = aiLed && policy.codec !== 'av1';
  const preset = preservePreset ? baseRecommendation.preset : policy.codec === 'h264' ? baseRecommendation.preset : policy.preset;
  const presetLabel = preservePreset ? String(baseRecommendation.preset) : policy.codec === 'h264' ? String(baseRecommendation.preset) : policy.presetLabel;
  const reasons = (baseRecommendation.reasons || []).filter((reason) => (
    !/CRF 设为|CRF 由|Preset 设为|Preset 保留/.test(reason)
  ));

  return {
    ...baseRecommendation,
    codec: policy.encoder,
    codecChoice: policy.codec,
    codecLabel: policy.codecLabel,
    codecProfile: policy.profile,
    codecAuto: policy.auto,
    codecRequestedBy: policy.requestedBy || 'user',
    aiDecisionPreserved: aiLed,
    codecReason: policy.reason,
    container: policy.container,
    pixelFormat: policy.pixelFormat,
    rateControl: 'crf',
    crf,
    preset,
    presetLabel,
    model: aiLed ? 'smartpress-ai-led-codec-v1' : 'smartpress-codec-policy-v1',
    reasons: [
      ...reasons,
      `编码偏好：${policy.profileLabel}。${policy.reason}`,
      `实际采用 ${policy.codecLabel}（${policy.encoder}）、CRF ${crf}、Preset ${presetLabel}。`,
      definition.tradeoff
    ]
  };
}

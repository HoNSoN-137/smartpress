export const CODEC_PROFILES = {
  compatibility: {
    id: 'compatibility',
    label: '相容性優先',
    description: '預設自動使用 H.264，播放器支援最廣泛。'
  },
  storage: {
    id: 'storage',
    label: '儲存優先',
    description: '自動在 H.265／AV1 之間取捨，偏向更細檔案。'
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
    tradeoff: '相容性最好；壓縮效率一般較 H.265／AV1 低。'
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
    tradeoff: '壓縮效率同編碼速度較平衡；支援可靠嘅 Two-pass ABR。'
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
    tradeoff: '壓縮潛力高，但 CPU 編碼時間通常較長；舊播放器未必支援。'
  }
};

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function getCodecProfile(profile = 'compatibility') {
  if (!Object.hasOwn(CODEC_PROFILES, profile)) throw new Error('不支援嘅編碼取向。');
  return CODEC_PROFILES[profile];
}

export function getCodec(codec) {
  if (!Object.hasOwn(CODECS, codec)) throw new Error('不支援嘅影片編碼。');
  return CODECS[codec];
}

export function selectEncoder(codec, availableEncoders) {
  const definition = getCodec(codec);
  const available = availableEncoders instanceof Set
    ? availableEncoders
    : new Set(availableEncoders || []);
  const encoder = definition.encoders.find((candidate) => available.has(candidate));
  if (!encoder) {
    throw new Error(`FFmpeg 未提供 ${definition.label} 編碼器；可安裝 ${definition.encoders.join('／')} 後再試。`);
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
  metadata = {},
  features = null,
  targetSizeMode = false,
  availableEncoders = new Set()
} = {}) {
  const profileDefinition = getCodecProfile(profile);
  if (!['auto', ...Object.keys(CODECS)].includes(requestedCodec)) throw new Error('不支援嘅影片編碼選擇。');

  let codec;
  let reason;
  if (requestedCodec !== 'auto') {
    codec = requestedCodec;
    reason = `用戶進階指定 ${getCodec(codec).label}，覆寫自動編碼決策。`;
  } else if (profile === 'compatibility') {
    codec = 'h264';
    reason = '相容性優先 profile 固定自動選擇 H.264，確保較廣泛播放器支援。';
  } else if (targetSizeMode) {
    codec = 'h265';
    reason = '指定大小模式需要穩定碼率控制，自動選用支援 Two-pass ABR 嘅 H.265。';
  } else if (available('av1', availableEncoders) && av1AutoCandidate(metadata, features)) {
    codec = 'av1';
    reason = Number.isFinite(Number(features?.motion))
      ? '素材較短、解析度較低，而且運動幅度較溫和，AV1 編碼開銷較可控，自動選 AV1 追求壓縮效率。'
      : '素材較短、解析度較低，AV1 編碼開銷較可控，自動選 AV1 追求壓縮效率；沒有使用 v4 運動特徵。';
  } else {
    codec = 'h265';
    reason = '儲存優先 profile 自動選 H.265，在壓縮效率同 CPU 編碼速度之間取得平衡。';
  }

  const manuallyRequested = requestedCodec !== 'auto';
  if (!available(codec, availableEncoders)) {
    if (manuallyRequested) {
      throw new Error(`FFmpeg 未提供所選嘅 ${getCodec(codec).label} 編碼器；請改用自動選擇或安裝所需編碼器。`);
    }
    const fallback = ['h265', 'h264'].find((candidate) => available(candidate, availableEncoders));
    if (!fallback) throw new Error('FFmpeg 未提供 H.264、H.265 或 AV1 編碼器。');
    reason += ` 目前缺少 ${getCodec(codec).label} 編碼器，已退回 ${getCodec(fallback).label}。`;
    codec = fallback;
  }

  const definition = getCodec(codec);
  const encoder = selectEncoder(codec, availableEncoders);
  const twoPass = definition.twoPassEncoders.includes(encoder);
  const vbvSupported = definition.vbvEncoders.includes(encoder);
  if (targetSizeMode && !twoPass) {
    reason += vbvSupported
      ? ' 此編碼器不支援 Two-pass，改用單次 ABR＋VBV，並在編碼後核對實際大小。'
      : ' 此編碼器不支援 Two-pass 或目前 ABR 模式嘅 VBV 限制，改用單次 ABR，並在編碼後核對實際大小。';
  }

  return {
    profile,
    profileLabel: profileDefinition.label,
    codec,
    codecLabel: definition.label,
    encoder,
    auto: requestedCodec === 'auto',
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

export function applyCodecPolicy(baseRecommendation, policy) {
  if (baseRecommendation?.mediaKind !== 'video') throw new Error('編碼取向目前只支援影片。');
  if (policy?.rateControl !== 'crf') throw new Error('CRF 模式缺少有效編碼取向。');
  const definition = getCodec(policy.codec);
  const crf = clamp(Math.round(Number(baseRecommendation.crf) + definition.crfOffset), definition.minCrf, definition.maxCrf);
  const preset = policy.codec === 'h264' ? baseRecommendation.preset : policy.preset;
  const presetLabel = policy.codec === 'h264' ? String(baseRecommendation.preset) : policy.presetLabel;
  const reasons = (baseRecommendation.reasons || []).filter((reason) => (
    !/CRF 設為|CRF 由|Preset 設為|Preset 保留/.test(reason)
  ));

  return {
    ...baseRecommendation,
    codec: policy.encoder,
    codecChoice: policy.codec,
    codecLabel: policy.codecLabel,
    codecProfile: policy.profile,
    codecAuto: policy.auto,
    codecReason: policy.reason,
    container: policy.container,
    pixelFormat: policy.pixelFormat,
    rateControl: 'crf',
    crf,
    preset,
    presetLabel,
    model: 'smartpress-codec-policy-v1',
    reasons: [
      ...reasons,
      `編碼取向：${policy.profileLabel}。${policy.reason}`,
      `實際採用 ${policy.codecLabel}（${policy.encoder}）、CRF ${crf}、Preset ${presetLabel}。`,
      definition.tradeoff
    ]
  };
}

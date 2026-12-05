import { SEMANTIC_ATTRIBUTE_DEFINITIONS, SEMANTIC_LABELS } from './semantic-schema.mjs';
import { targetSizeResult } from './target-size.mjs';

const GOAL_LABELS = {
  smallest: '文件最小',
  balanced: '平衡',
  quality: '画质优先',
  turbo: '极限压缩（不校验画质）',
  target: '指定文件大小',
  storage: '存储优先'
};

const ATTRIBUTE_VALUE_LABELS = {
  unknown: '未知',
  none: '无',
  low: '低',
  moderate: '中',
  high: '高',
  few: '少量',
  many: '多',
  slides: '简报',
  code: '代码',
  ui: '操作界面',
  document: '文件',
  video: '影片内容'
};

function round(value, digits = 4) {
  if (value === null || value === undefined || value === '') return null;
  return Number.isFinite(Number(value)) ? Number(Number(value).toFixed(digits)) : null;
}

function percentage(value) {
  return Number.isFinite(Number(value)) ? `${(Number(value) * 100).toFixed(0)}%` : 'N/A';
}

function parameterEvidence(parameter, value, basis, evidence) {
  return { parameter, value, basis, evidence: [...new Set(evidence.filter(Boolean))] };
}

function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return 'N/A';
  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(2)} MB`;
  return `${Math.round(value / 1024)} KB`;
}

// 实测结论：notes8（暗底近平面，darkRatio 0.746、contrast 0.0018、entropy 0.116）
// 四臂在 balanced 门槛下全败，CRF 由 23 降到 21 只把 VMAF 由 85.3 拉到 87.0 —— 边际收益接近零。
// 判据取自实测特征，不是猜测：极低对比 + 暗部 + 极低熵，说明画面几乎没有可供「降 CRF」抢救的细节。
function lowDetailDarkContent(features) {
  if (!features) return false;
  const dark = Number(features.darkRatio);
  const contrast = Number(features.contrast);
  const entropy = Number(features.entropy);
  const lowContrast = Number.isFinite(contrast) && contrast < 0.08;
  const lowEntropy = Number.isFinite(entropy) && entropy < 0.35;
  const darkEnough = Number.isFinite(dark) && dark > 0.5;
  return darkEnough && (lowContrast || lowEntropy);
}

function qualityResult(metrics, target) {
  if (!metrics || !target) return null;
  const ssimPassed = metrics.ssim !== null && metrics.ssim >= target.ssim;
  const vmafMeasured = metrics.vmaf !== null && metrics.vmaf !== undefined;
  const vmafPassed = target.vmaf === null || !vmafMeasured || metrics.vmaf >= target.vmaf;
  const sizeGrowth = metrics.sizeGrowth === true;
  return {
    passed: ssimPassed && vmafPassed,
    ssimPassed,
    vmafPassed,
    // 画质通过但文件变大，对用户而言仍然是失败交付。
    deliverablePassed: ssimPassed && vmafPassed && !sizeGrowth,
    sizeGrowth,
    expandedPercent: round(metrics.expandedPercent, 2),
    vmafMeasured,
    target,
    measured: {
      ssim: round(metrics.ssim),
      vmaf: round(metrics.vmaf, 1),
      sizeReductionPercent: round(metrics.sizeReductionPercent, 2)
    }
  };
}

function semanticEvidence(profile) {
  if (!profile) return [];
  return profile.risks.map((risk) => ({
    id: risk.id,
    label: risk.label,
    severity: risk.severity,
    source: risk.basis,
    evidence: risk.evidence
  }));
}

function structuredAttributeEvidence(profile) {
  if (!profile) return [];
  return Object.entries(profile.attributes || {})
    .filter(([, attribute]) => attribute.value !== 'unknown')
    .map(([key, attribute]) => ({
      attribute: key,
      label: SEMANTIC_ATTRIBUTE_DEFINITIONS[key]?.label || key,
      value: attribute.value,
      displayValue: attribute.value === true ? '是' : attribute.value === false ? '否' : ATTRIBUTE_VALUE_LABELS[attribute.value] || attribute.value,
      confidence: round(attribute.confidence),
      source: attribute.source,
      evidence: attribute.evidence || []
    }));
}

function measuredFeatureEvidence(job) {  if (!job.analysis?.features) return [];
  const features = job.analysis.features;
  return [
    ['motion', '运动幅度', percentage(features.motion)],
    ['complexity', '纹理复杂度', percentage(features.complexity)],
    ['textRisk', '文字／边缘风险', percentage(features.textRisk)],
    ['darkRatio', '暗部比例', percentage(features.darkRatio)],
    ['noise', '颗粒讯号', percentage(features.noise)],
    ['sceneCutRatio', '场景切换比例', percentage(features.sceneCutRatio)]
  ].map(([feature, label, displayValue]) => ({ feature, label, value: round(features[feature]), displayValue }));
}

function externalVlmLabel(job) {
  const result = job.eduVlm;
  if (result?.providerLabel) return result.providerLabel;
  return result?.provider?.includes('maas') ? 'ModelArts MaaS DeepSeek VLM' : 'Edu Qwen VLM';
}

function noMeasuredFeatureLabel(job, feature) {
  if (job.strategy === 'ai-led') return `AI 主导决策策略不使用 v4 ${feature}特征`;
  if (job.strategy === 'edu-only') return `${externalVlmLabel(job)}-only 不使用 v4 ${feature}特征`;
  if (job.strategy === 'modelarts-edu') return `ModelArts＋${externalVlmLabel(job)} 策略不使用 v4 ${feature}特征`;
  return `ModelArts-only 不使用 v4 ${feature}特征`;
}

function buildVideoEvidence(job, recommendation, profile) {
  const evidence = [];
  const semanticLabel = profile ? SEMANTIC_LABELS[profile.label] : recommendation.scenarioLabel;
  const semanticConfidence = Number.isFinite(Number(recommendation.semanticConfidence))
    ? percentage(recommendation.semanticConfidence)
    : Number.isFinite(Number(job.modelArts?.confidence))
      ? percentage(job.modelArts.confidence)
      : 'N/A';
  const targetSizeMode = ['two-pass-abr', 'single-pass-abr'].includes(recommendation.rateControl);
  const codecPolicyMode = Boolean(recommendation.codecProfile);
  const aiCodecDecision = recommendation.codecRequestedBy === 'ai'
    && recommendation.decision?.numericAuthority === 'external-vlm-constrained';
  const aiLed = recommendation.aiDecisionPreserved === true;
  if (codecPolicyMode) {
    evidence.push(parameterEvidence('codec', recommendation.codec, aiCodecDecision ? 'ai-decision' : 'codec-policy', [
      `编码偏好：${recommendation.codecProfile === 'storage' ? '存储优先' : '兼容性优先'}`,
      recommendation.codecReason || '由编码偏好规则自动选择',
      aiCodecDecision ? 'AI 决策选择' : recommendation.codecAuto ? '自动选择' : '用户进阶指定'
    ]));
  }
  if (targetSizeMode) {
    const basis = [
      `用户指定最大目标：${recommendation.targetSizeMb} MB`,
      `预留安全空间：${Math.round((1 - recommendation.safetyMargin) * 100)}%`,
      profile ? `语义依据：${semanticLabel}（${semanticConfidence}）` : `内容画像：${recommendation.scenarioLabel || 'v4 特征'}`
    ];
    const rateControlLabel = recommendation.rateControl === 'two-pass-abr'
      ? 'Two-pass ABR'
      : recommendation.vbvSupported
        ? '单次 ABR＋VBV'
        : '单次 ABR（编码后核对实际大小）';
    // 目标小到放不下最低码率时，作业会自动放宽到可达成下限；这里把改动记进证据，
    // 否则用户只会看到一个和自己填写值不符的目标大小。
    const relaxedFromBytes = Number(job.targetSizeRelaxedFromBytes);
    evidence.push(parameterEvidence('targetSizeMb', recommendation.targetSizeMb, 'size-budget', [
      Number.isFinite(relaxedFromBytes) && relaxedFromBytes > 0
        ? `用户请求上限 ${formatBytes(relaxedFromBytes)} 对该时长不可达成，已自动放宽到可达成下限 ${recommendation.targetSizeMb} MB`
        : `用户指定最大目标：${recommendation.targetSizeMb} MB`,
      `预留安全空间：${Math.round((1 - recommendation.safetyMargin) * 100)}%`
    ]));
    evidence.push(parameterEvidence('rateControl', recommendation.rateControl, 'size-budget', [
      rateControlLabel,
      recommendation.codecReason || '按码率预算控制实际文件大小'
    ]));
    evidence.push(parameterEvidence('videoBitrateKbps', recommendation.bitrateKbps, 'size-budget', basis));
    if (recommendation.vbvSupported) {
      evidence.push(parameterEvidence('maxrateKbps', recommendation.maxrateKbps, 'size-budget', ['VBV 峰值限制为平均码率的 1.25 倍']));
      evidence.push(parameterEvidence('bufsizeKbps', recommendation.bufsizeKbps, 'size-budget', ['VBV 缓冲区为平均码率的 2 倍']));
    }
    evidence.push(parameterEvidence('preset', recommendation.preset, 'size-budget', [
      `${recommendation.codecLabel || recommendation.codec} 采用 Preset ${recommendation.presetLabel || recommendation.preset}`
    ]));
    if (recommendation.audioBitrate) {
      evidence.push(parameterEvidence('audioBitrate', recommendation.audioBitrate, 'size-budget', ['音频码率已从总大小预算扣除']));
    }
    evidence.push(parameterEvidence('scale', recommendation.scale, 'user-and-metadata', [
      recommendation.scale ? `用户指定输出分辨率：${job.resolution}` : '用户指定保持原始分辨率'
    ]));
    if (job.sizeLoop?.adjusted) {
      evidence.push(parameterEvidence('videoBitrateKbps', recommendation.bitrateKbps, 'size-closed-loop', [
        `首次编码影片码率：${job.initialRecommendation?.bitrateKbps} kbps`,
        '最终码率以闭环重编后的实际值为准'
      ]));
    }
    return evidence;
  }
  const policyCrf = job.qualityLoop?.adjusted && job.initialRecommendation?.crf !== undefined
    ? job.initialRecommendation.crf
    : recommendation.crf;
  const numericBasis = aiLed ? 'ai-decision' : codecPolicyMode ? 'codec-policy' : 'rule-engine';
  evidence.push(parameterEvidence('crf', policyCrf, numericBasis, [
    recommendation.scale ? `实际输出分辨率策略：${recommendation.scale}` : '保持原始分辨率',
    profile ? `语义依据：${semanticLabel}（${semanticConfidence}）` : `内容画像：${recommendation.scenarioLabel || 'v4 特征'}`
  ]));
  evidence.push(parameterEvidence('preset', recommendation.preset, numericBasis, [
    `压缩目标：${GOAL_LABELS[job.goal] || job.goal}`,
    job.analysis?.features ? `运动幅度：${percentage(job.analysis.features.motion)}` : noMeasuredFeatureLabel(job, '运动')
  ]));
  if (recommendation.audioBitrate) {
    evidence.push(parameterEvidence('audioBitrate', recommendation.audioBitrate, numericBasis, [
      `压缩目标：${GOAL_LABELS[job.goal] || job.goal}`,
      '原片包含音轨'
    ]));
  }
  evidence.push(parameterEvidence('scale', recommendation.scale, 'user-and-metadata', [
    recommendation.scale ? `用户指定输出分辨率：${job.resolution}` : '用户指定保持原始分辨率'
  ]));
  if (job.qualityLoop?.adjusted) {
    const previous = job.initialRecommendation?.crf;
    evidence.push(parameterEvidence('crf', recommendation.crf, 'quality-closed-loop', [
      previous !== undefined ? `首次编码 CRF ${previous} 未达画质门槛` : '首次编码未达画质门槛',
      '最终 CRF 以闭环重编后的实际值为准'
    ]));
  }
  return evidence;
}

function buildImageEvidence(job, recommendation, profile) {
  const evidence = [];
  const semanticLabel = profile ? SEMANTIC_LABELS[profile.label] : recommendation.scenarioLabel;
  const numericBasis = recommendation.decision?.numericAuthority === 'external-vlm-constrained' ? 'ai-decision' : 'rule-engine';
  evidence.push(parameterEvidence('format', recommendation.format, numericBasis, [
    `压缩目标：${GOAL_LABELS[job.goal] || job.goal}`,
    recommendation.format === 'jpeg' ? '采用兼容 JPEG 输出' : '采用 WebP 以改善体积效率',
    ...(recommendation.decision?.runtimeAdjustments || []).map((adjustment) => `运行时约束调整：${adjustment}`)
  ]));
  evidence.push(parameterEvidence('quality', recommendation.quality, numericBasis, [
    profile ? `语义依据：${semanticLabel}` : `内容画像：${recommendation.scenarioLabel || 'v4 特征'}`,
    job.analysis?.features ? `文字／边缘风险：${percentage(job.analysis.features.textRisk)}` : noMeasuredFeatureLabel(job, '文字风险')
  ]));
  if (recommendation.format === 'webp' && recommendation.method !== undefined) {
    evidence.push(parameterEvidence('method', recommendation.method, numericBasis, [numericBasis === 'ai-decision' ? 'WebP 编码努力程度由 AI 决策提出' : 'WebP 编码努力程度由规则表决定']));
  }
  evidence.push(parameterEvidence('scale', recommendation.scale, 'user-and-metadata', [
    recommendation.scale ? `用户指定输出分辨率：${job.resolution}` : '用户指定保持原始分辨率'
  ]));
  return evidence;
}

export function buildGroundedExplanation(job) {
  const recommendation = job.recommendation;
  if (!recommendation) throw new Error('缺少推荐参数，无法生成可验证解释。');
  const eduVlm = job.eduVlm || null;
  const profile = eduVlm?.status === 'completed'
    ? eduVlm.semanticProfile
    : job.modelArts?.semanticProfile || recommendation.semanticProfile || null;
  const parameters = job.kind === 'video'
    ? ['two-pass-abr', 'single-pass-abr'].includes(recommendation.rateControl)
      ? {
          codec: recommendation.codec,
          rateControl: recommendation.rateControl,
          bitrateKbps: recommendation.bitrateKbps,
          ...(recommendation.vbvSupported
            ? {
                maxrateKbps: recommendation.maxrateKbps,
                bufsizeKbps: recommendation.bufsizeKbps
              }
            : {}),
          targetSizeBytes: recommendation.targetSizeBytes,
          preset: recommendation.preset,
          pixelFormat: recommendation.pixelFormat,
          audioBitrate: recommendation.audioBitrate,
          scale: recommendation.scale
        }
      : {
          codec: recommendation.codec,
          crf: recommendation.crf,
          preset: recommendation.preset,
          pixelFormat: recommendation.pixelFormat,
          audioBitrate: recommendation.audioBitrate,
          scale: recommendation.scale
        }
    : {
        format: recommendation.format,
        quality: recommendation.quality,
        method: recommendation.method,
        scale: recommendation.scale
      };
  const parameterEvidenceList = job.kind === 'video'
    ? buildVideoEvidence(job, recommendation, profile)
    : buildImageEvidence(job, recommendation, profile);
  const verification = qualityResult(job.metrics, job.qualityLoop?.target);
  const sizeVerification = job.goal === 'target'
    ? targetSizeResult(job.metrics, job.targetSizeBytes)
    : null;
  const goalLabel = GOAL_LABELS[job.goal] || job.goal;
  const parameterSummary = job.kind === 'video'
    ? ['two-pass-abr', 'single-pass-abr'].includes(recommendation.rateControl)
      ? `${recommendation.codecLabel || recommendation.codec}、${recommendation.rateControl === 'two-pass-abr' ? 'Two-pass ABR' : recommendation.vbvSupported ? '单次 ABR＋VBV' : '单次 ABR（编码后核对实际大小）'} ${recommendation.bitrateKbps} kbps、Preset ${recommendation.presetLabel || recommendation.preset}`
      : `${recommendation.codecLabel || recommendation.codec}、CRF ${recommendation.crf}、Preset ${recommendation.presetLabel || recommendation.preset}`
    : `${String(recommendation.format).toUpperCase()}、品质参数 ${recommendation.quality}`;
  const semanticSummary = profile
    ? `语义「${SEMANTIC_LABELS[profile.label]}」${profile.source === 'label-prior' ? '提供类别先验风险' : '提供结构化内容观测'}`
    : 'v4 实测内容特征';
  const verificationSummary = verification
    ? verification.sizeGrowth
      ? `压缩后文件反而增大 ${verification.expandedPercent}%，不建议采用。`
      : verification.passed
        ? '压缩结果已通过可用画质指标。'
        : '压缩结果仍未完全达到画质目标。'
    : '没有可用画质验证结果。';
  const sizeSummary = sizeVerification
    ? `文件大小${sizeVerification.passed ? '已' : '未'}达到 ${recommendation.targetSizeMb} MB 目标。`
    : '';
  const refinementLoop = job.sizeLoop || job.qualityLoop;

  return {
    schemaVersion: '1.2',
    summary: `以「${goalLabel}」为目标，实际执行 ${parameterSummary}；${semanticSummary}，${verificationSummary}${sizeSummary ? ` ${sizeSummary}` : ''}`,
    parameters,
    parameterEvidence: parameterEvidenceList,
    semanticEvidence: semanticEvidence(profile),
    semanticAttributes: structuredAttributeEvidence(profile),
    measuredFeatures: measuredFeatureEvidence(job),
    verification,
    sizeVerification,
    refinement: {
      adjusted: Boolean(refinementLoop?.adjusted),
      attempts: refinementLoop?.attempts || 1,
      reason: refinementLoop?.reason || null
    },
    limitations: [
      profile?.source === 'label-prior'
        ? '当前七类 ModelArts 分类器只返回顶层语义；多标签风险是由类别先验推导，不可以当成独立图像测量。'
        : null,
      job.strategy === 'ai-led' && job.aiDecision?.status === 'completed'
        ? `AI 主导决策由 ${externalVlmLabel(job)} 提供；数值参数经过白名单与范围校验，CPU／FFmpeg 只负责执行，画质闭环仍可自动重编一次。`
        : job.strategy === 'ai-led' && job.aiDecision?.status === 'fallback'
          ? `AI 决策未通过安全校验，已回退到语义规则策略：${job.aiDecision.reason}`
          : eduVlm?.status === 'completed'
            ? `AI 深度语义分析由 ${externalVlmLabel(job)} 提供；CRF、码率及编码参数仍由规则引擎决定。`
            : null,
      eduVlm?.status === 'fallback' || eduVlm?.status === 'unavailable'
        ? `${externalVlmLabel(job)} 深度分析未完成，已沿用 ModelArts 结果：${eduVlm.error || eduVlm.reason || 'provider unavailable'}`
        : null,
      ['modelarts-only', 'modelarts-edu', 'edu-only', 'ai-led'].includes(job.strategy)
        ? '此语义策略刻意不使用 v4 纹理、运动或暗部特征，以维持语义推荐路径的独立性。'
        : null,
      recommendation.codecChoice === 'av1'
        ? 'AV1 CPU 编码时间通常较长，而且旧设备或播放器未必支持；下载前请确认目标播放环境。'
        : null,
      job.analysis?.samplingStrategy === 'uniform-adaptive'
        ? `长片内容分析使用 ${job.analysis.sampleCount} 个均匀时间点抽帧，降低只分析片头的偏差。`
        : null,
      job.metrics?.qualitySampling?.strategy === 'uniform-segmented'
        ? `长片${job.metrics.qualitySampling.profile === 'fast' ? '快速' : '完整'}画质以 ${job.metrics.qualitySampling.segmentCount} 段均匀抽样、按段长加权验证，目前覆盖 ${job.metrics.qualitySampling.coveragePercent.toFixed(1)}%，不是全片逐帧测量${job.metrics.qualitySampling.vmafFrameSubsample > 1 ? `；VMAF 每 ${job.metrics.qualitySampling.vmafFrameSubsample} 帧取样` : ''}。`
        : null,
      job.metrics?.qualitySampling?.strategy === 'full-video' && job.metrics.qualitySampling.profile === 'fast'
        ? `快速验证的 VMAF 每 ${job.metrics.qualitySampling.vmafFrameSubsample} 帧取样，以换取较短处理时间；SSIM 仍测量全片。`
        : null,
      sizeVerification?.passed === false ? '两次编码后仍未达到指定文件大小；可提高目标或降低分辨率。' : null,
      job.goal === 'target' && sizeVerification?.passed === true && verification?.passed === false
        ? `目标大小已命中（${formatBytes(sizeVerification.actualBytes)} / ${formatBytes(sizeVerification.targetBytes)}），但在该预算下画质无法达到 balanced 门槛；这是「目标字节」与「画质」的硬冲突，重编不会同时满足两者，建议提高目标大小或降低输出分辨率。`
        : null,
      verification?.sizeGrowth === true
        ? `压缩后文件由 ${formatBytes(job.metrics?.originalSize)} 变为 ${formatBytes(job.metrics?.compressedSize)}（+${verification.expandedPercent}%），原片本身已经是较低码率；建议保留原片，或改用「文件最小」目标后重新提交。`
        : null,
      verification?.sizeGrowth === true && verification?.passed === true
        ? '画质门槛已通过，但体积没有减小；本次结果不计入「压缩成功」，不应作为交付版本。'
        : null,
      lowDetailDarkContent(job.analysis?.features)
        ? '素材属于「暗部＋低对比／低细节」类型（实测暗部占比高、对比与熵都极低），降低 CRF 的边际画质收益接近零；这类内容建议改用「文件最小」目标，或接受带 VMAF 标记的降级交付。'
        : null,
      verification?.passed === false ? '画质仍未达标；现有闭环最多重编一次。' : null,
      verification?.vmafPassed === false ? 'VMAF 未达标；现有闭环最多重编一次。' : null
    ].filter(Boolean),
    provenance: {
      explanationEngine: 'grounded-rule-explainer-v1',
      parameterAuthority: job.aiDecision?.status === 'completed'
        ? job.sizeLoop ? 'external-vlm-constrained-recommendation-and-size-loop' : 'external-vlm-constrained-recommendation-and-quality-loop'
        : job.aiDecision?.status === 'fallback'
          ? job.sizeLoop ? 'rule-engine-fallback-and-size-loop' : 'rule-engine-fallback-and-quality-loop'
          : job.sizeLoop ? 'recommendation-and-size-loop' : 'recommendation-and-quality-loop',
      semanticAuthority: profile?.source || 'measured-features',
      semanticSchemaVersion: profile?.schemaVersion || null,
      provider: profile?.provider || null,
      modelId: profile?.modelId || job.modelArts?.modelId || null,
      externalLlmUsed: eduVlm?.status === 'completed',
      aiDecision: job.aiDecision ? {
        status: job.aiDecision.status,
        numericAuthority: job.aiDecision.numericAuthority,
        schemaVersion: job.aiDecision.schemaVersion || recommendation.decision?.schemaVersion || null,
        fallbackUsed: Boolean(job.aiDecision.fallbackUsed),
        runtimeAdjustments: job.aiDecision.runtimeAdjustments || [],
        reason: job.aiDecision.reason || null
      } : null,
      eduVlm: eduVlm ? {
        triggered: Boolean(eduVlm.triggered),
        status: eduVlm.status,
        provider: eduVlm.provider || null,
        modelId: eduVlm.modelId || null,
        reason: eduVlm.reason || null
      } : null,
      generatedAt: new Date().toISOString()
    }
  };
}

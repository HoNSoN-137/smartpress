import { SEMANTIC_ATTRIBUTE_DEFINITIONS, SEMANTIC_LABELS } from './semantic-schema.mjs';
import { targetSizeResult } from './target-size.mjs';

const GOAL_LABELS = {
  smallest: '檔案最小',
  balanced: '平衡',
  quality: '畫質優先',
  target: '指定檔案大小',
  storage: '儲存優先'
};

const ATTRIBUTE_VALUE_LABELS = {
  unknown: '未知',
  none: '無',
  low: '低',
  moderate: '中',
  high: '高',
  few: '少量',
  many: '多',
  slides: '簡報',
  code: '程式碼',
  ui: '操作介面',
  document: '文件',
  video: '影片內容'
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

function qualityResult(metrics, target) {
  if (!metrics || !target) return null;
  const ssimPassed = metrics.ssim !== null && metrics.ssim >= target.ssim;
  const vmafMeasured = metrics.vmaf !== null && metrics.vmaf !== undefined;
  const vmafPassed = target.vmaf === null || !vmafMeasured || metrics.vmaf >= target.vmaf;
  return {
    passed: ssimPassed && vmafPassed,
    ssimPassed,
    vmafMeasured,
    vmafPassed,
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

function measuredFeatureEvidence(job) {
  if (!job.analysis?.features) return [];
  const features = job.analysis.features;
  return [
    ['motion', '運動幅度', percentage(features.motion)],
    ['complexity', '紋理複雜度', percentage(features.complexity)],
    ['textRisk', '文字／邊緣風險', percentage(features.textRisk)],
    ['darkRatio', '暗部比例', percentage(features.darkRatio)],
    ['noise', '顆粒訊號', percentage(features.noise)],
    ['sceneCutRatio', '場景切換比例', percentage(features.sceneCutRatio)]
  ].map(([feature, label, displayValue]) => ({ feature, label, value: round(features[feature]), displayValue }));
}

function noMeasuredFeatureLabel(job, feature) {
  if (job.strategy === 'edu-only') return `Edu VLM-only 不使用 v4 ${feature}特徵`;
  if (job.strategy === 'modelarts-edu') return `ModelArts＋Edu VLM 策略不使用 v4 ${feature}特徵`;
  return `ModelArts-only 不使用 v4 ${feature}特徵`;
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
  if (codecPolicyMode) {
    evidence.push(parameterEvidence('codec', recommendation.codec, 'codec-policy', [
      `編碼取向：${recommendation.codecProfile === 'storage' ? '儲存優先' : '相容性優先'}`,
      recommendation.codecReason || '由編碼取向規則自動選擇',
      recommendation.codecAuto ? '自動選擇' : '用戶進階指定'
    ]));
  }
  if (targetSizeMode) {
    const basis = [
      `用戶指定最大目標：${recommendation.targetSizeMb} MB`,
      `預留安全空間：${Math.round((1 - recommendation.safetyMargin) * 100)}%`,
      profile ? `語意依據：${semanticLabel}（${semanticConfidence}）` : `內容畫像：${recommendation.scenarioLabel || 'v4 特徵'}`
    ];
    const rateControlLabel = recommendation.rateControl === 'two-pass-abr'
      ? 'Two-pass ABR'
      : recommendation.vbvSupported
        ? '單次 ABR＋VBV'
        : '單次 ABR（編碼後核對實際大小）';
    evidence.push(parameterEvidence('rateControl', recommendation.rateControl, 'size-budget', [
      rateControlLabel,
      recommendation.codecReason || '按碼率預算控制實際檔案大小'
    ]));
    evidence.push(parameterEvidence('videoBitrateKbps', recommendation.bitrateKbps, 'size-budget', basis));
    if (recommendation.vbvSupported) {
      evidence.push(parameterEvidence('maxrateKbps', recommendation.maxrateKbps, 'size-budget', ['VBV 峰值限制為平均碼率嘅 1.25 倍']));
      evidence.push(parameterEvidence('bufsizeKbps', recommendation.bufsizeKbps, 'size-budget', ['VBV 緩衝區為平均碼率嘅 2 倍']));
    }
    evidence.push(parameterEvidence('preset', recommendation.preset, 'size-budget', [
      `${recommendation.codecLabel || recommendation.codec} 採用 Preset ${recommendation.presetLabel || recommendation.preset}`
    ]));
    if (recommendation.audioBitrate) {
      evidence.push(parameterEvidence('audioBitrate', recommendation.audioBitrate, 'size-budget', ['音訊碼率已從總大小預算扣除']));
    }
    evidence.push(parameterEvidence('scale', recommendation.scale, 'user-and-metadata', [
      recommendation.scale ? `用戶指定輸出解析度：${job.resolution}` : '用戶指定保持原始解析度'
    ]));
    if (job.sizeLoop?.adjusted) {
      evidence.push(parameterEvidence('videoBitrateKbps', recommendation.bitrateKbps, 'size-closed-loop', [
        `首次編碼影片碼率：${job.initialRecommendation?.bitrateKbps} kbps`,
        '最終碼率以閉環重編後嘅實際值為準'
      ]));
    }
    return evidence;
  }
  const policyCrf = job.qualityLoop?.adjusted && job.initialRecommendation?.crf !== undefined
    ? job.initialRecommendation.crf
    : recommendation.crf;
  evidence.push(parameterEvidence('crf', policyCrf, codecPolicyMode ? 'codec-policy' : 'rule-engine', [
    recommendation.scale ? `實際輸出解析度策略：${recommendation.scale}` : '保持原始解析度',
    profile ? `語意依據：${semanticLabel}（${semanticConfidence}）` : `內容畫像：${recommendation.scenarioLabel || 'v4 特徵'}`
  ]));
  evidence.push(parameterEvidence('preset', recommendation.preset, codecPolicyMode ? 'codec-policy' : 'rule-engine', [
    `壓縮目標：${GOAL_LABELS[job.goal] || job.goal}`,
    job.analysis?.features ? `運動幅度：${percentage(job.analysis.features.motion)}` : noMeasuredFeatureLabel(job, '運動')
  ]));
  if (recommendation.audioBitrate) {
    evidence.push(parameterEvidence('audioBitrate', recommendation.audioBitrate, 'rule-engine', [
      `壓縮目標：${GOAL_LABELS[job.goal] || job.goal}`,
      '原片包含音軌'
    ]));
  }
  evidence.push(parameterEvidence('scale', recommendation.scale, 'user-and-metadata', [
    recommendation.scale ? `用戶指定輸出解析度：${job.resolution}` : '用戶指定保持原始解析度'
  ]));
  if (job.qualityLoop?.adjusted) {
    const previous = job.initialRecommendation?.crf;
    evidence.push(parameterEvidence('crf', recommendation.crf, 'quality-closed-loop', [
      previous !== undefined ? `首次編碼 CRF ${previous} 未達畫質門檻` : '首次編碼未達畫質門檻',
      '最終 CRF 以閉環重編後嘅實際值為準'
    ]));
  }
  return evidence;
}

function buildImageEvidence(job, recommendation, profile) {
  const evidence = [];
  const semanticLabel = profile ? SEMANTIC_LABELS[profile.label] : recommendation.scenarioLabel;
  evidence.push(parameterEvidence('format', recommendation.format, 'rule-engine', [
    `壓縮目標：${GOAL_LABELS[job.goal] || job.goal}`,
    recommendation.format === 'jpeg' ? '採用相容 JPEG 輸出' : '採用 WebP 以改善體積效率'
  ]));
  evidence.push(parameterEvidence('quality', recommendation.quality, 'rule-engine', [
    profile ? `語意依據：${semanticLabel}` : `內容畫像：${recommendation.scenarioLabel || 'v4 特徵'}`,
    job.analysis?.features ? `文字／邊緣風險：${percentage(job.analysis.features.textRisk)}` : noMeasuredFeatureLabel(job, '文字風險')
  ]));
  if (recommendation.format === 'webp' && recommendation.method !== undefined) {
    evidence.push(parameterEvidence('method', recommendation.method, 'rule-engine', ['WebP 編碼努力程度由規則表決定']));
  }
  evidence.push(parameterEvidence('scale', recommendation.scale, 'user-and-metadata', [
    recommendation.scale ? `用戶指定輸出解析度：${job.resolution}` : '用戶指定保持原始解析度'
  ]));
  return evidence;
}

export function buildGroundedExplanation(job) {
  const recommendation = job.recommendation;
  if (!recommendation) throw new Error('缺少推薦參數，無法生成可驗證解釋。');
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
      ? `${recommendation.codecLabel || recommendation.codec}、${recommendation.rateControl === 'two-pass-abr' ? 'Two-pass ABR' : recommendation.vbvSupported ? '單次 ABR＋VBV' : '單次 ABR（編碼後核對實際大小）'} ${recommendation.bitrateKbps} kbps、Preset ${recommendation.presetLabel || recommendation.preset}`
      : `${recommendation.codecLabel || recommendation.codec}、CRF ${recommendation.crf}、Preset ${recommendation.presetLabel || recommendation.preset}`
    : `${String(recommendation.format).toUpperCase()}、品質參數 ${recommendation.quality}`;
  const semanticSummary = profile
    ? `語意「${SEMANTIC_LABELS[profile.label]}」${profile.source === 'label-prior' ? '提供類別先驗風險' : '提供結構化內容觀測'}`
    : 'v4 實測內容特徵';
  const verificationSummary = verification
    ? verification.passed
      ? '壓縮結果已通過可用畫質指標。'
      : '壓縮結果仍未完全達到畫質目標。'
    : '未有可用畫質驗證結果。';
  const sizeSummary = sizeVerification
    ? `檔案大小${sizeVerification.passed ? '已' : '未'}達到 ${recommendation.targetSizeMb} MB 目標。`
    : '';
  const refinementLoop = job.sizeLoop || job.qualityLoop;

  return {
    schemaVersion: '1.1',
    summary: `以「${goalLabel}」為目標，實際執行 ${parameterSummary}；${semanticSummary}，${verificationSummary}${sizeSummary ? ` ${sizeSummary}` : ''}`,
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
        ? '現時七類 ModelArts 分類器只返回頂層語意；多標籤風險係由類別先驗推導，唔可以當成獨立影像量測。'
        : null,
      eduVlm?.status === 'completed'
        ? 'AI 深度語意分析由 Edu Qwen VLM 提供；CRF、碼率及編碼參數仍由規則引擎決定。'
        : null,
      eduVlm?.status === 'fallback' || eduVlm?.status === 'unavailable'
        ? `Edu VLM 深度分析未完成，已沿用 ModelArts 結果：${eduVlm.error || eduVlm.reason || 'provider unavailable'}`
        : null,
      ['modelarts-only', 'modelarts-edu', 'edu-only'].includes(job.strategy)
        ? '此語意策略刻意不使用 v4 紋理、運動或暗部特徵，以維持語意推薦路徑嘅獨立性。'
        : null,
      recommendation.codecChoice === 'av1'
        ? 'AV1 CPU 編碼時間通常較長，而且舊裝置或播放器未必支援；下載前請確認目標播放環境。'
        : null,
      job.analysis?.samplingStrategy === 'uniform-adaptive'
        ? `長片內容分析使用 ${job.analysis.sampleCount} 個均勻時間點抽幀，降低只分析片頭嘅偏差。`
        : null,
      job.metrics?.qualitySampling?.strategy === 'uniform-segmented'
        ? `長片${job.metrics.qualitySampling.profile === 'fast' ? '快速' : '完整'}畫質以 ${job.metrics.qualitySampling.segmentCount} 段均勻抽樣、按段長加權驗證，目前覆蓋 ${job.metrics.qualitySampling.coveragePercent.toFixed(1)}%，唔係全片逐幀量測${job.metrics.qualitySampling.vmafFrameSubsample > 1 ? `；VMAF 每 ${job.metrics.qualitySampling.vmafFrameSubsample} 幀取樣` : ''}。`
        : null,
      job.metrics?.qualitySampling?.strategy === 'full-video' && job.metrics.qualitySampling.profile === 'fast'
        ? `快速驗證嘅 VMAF 每 ${job.metrics.qualitySampling.vmafFrameSubsample} 幀取樣，以換取較短處理時間；SSIM 仍量測全片。`
        : null,
      sizeVerification?.passed === false ? '兩次編碼後仍未達到指定檔案大小；可提高目標或降低解析度。' : null,
      verification?.passed === false ? '畫質仍未達標；現有閉環最多重編一次。' : null,
      verification?.vmafPassed === false ? 'VMAF 未達標；現有閉環最多重編一次。' : null
    ].filter(Boolean),
    provenance: {
      explanationEngine: 'grounded-rule-explainer-v1',
      parameterAuthority: job.sizeLoop ? 'recommendation-and-size-loop' : 'recommendation-and-quality-loop',
      semanticAuthority: profile?.source || 'measured-features',
      semanticSchemaVersion: profile?.schemaVersion || null,
      provider: profile?.provider || null,
      modelId: profile?.modelId || job.modelArts?.modelId || null,
      externalLlmUsed: eduVlm?.status === 'completed',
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

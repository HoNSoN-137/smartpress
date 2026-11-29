import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';
import { probeMedia } from '../src/analyzer.mjs';
import { needsQualityRefinement, QUALITY_TARGETS, refineVideoRecommendation } from '../src/compressor.mjs';
import { inferMediaWithEduVlm, shouldTriggerEduVlm } from '../src/edu-vlm.mjs';
import { createExternalVlmClient, readExternalVlmConfig } from '../src/maas-vlm.mjs';
import { calculateMetrics } from '../src/metrics.mjs';
import { recommendModelArtsParameters } from '../src/modelarts-recommender.mjs';

const execFileAsync = promisify(execFile);
const root = process.cwd();
const argumentsList = process.argv.slice(2);
function optionValue(name) {
  return argumentsList.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);
}
const inputPath = path.resolve(root, optionValue('input') || 'data/benchmark-holdout-modelarts.json');
const outputPath = path.resolve(root, optionValue('output') || 'data/benchmark-holdout-edu-rescue.json');
const dryRun = argumentsList.includes('--dry-run');
const limit = Math.max(0, Number(optionValue('limit')) || 0);
const sourceReport = JSON.parse(await readFile(inputPath, 'utf8'));
const externalVlmConfig = readExternalVlmConfig();
if (!externalVlmConfig.configured) throw new Error('缺少 MAAS_API 或 EDU_API，無法執行真实 VLM 对照实验。');
const externalVlmClient = createExternalVlmClient(externalVlmConfig);
const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-edu-rescue-'));
const categoryLabels = {
  'nature/detail': 'nature_detail',
  'city/traffic': 'city_motion',
  'people/talking-head': 'portrait',
  'sports/high-motion': 'high_motion',
  'night/low-light': 'low_light',
  'water/crowds': 'crowd_motion',
  'text/screens': 'text_screen'
};

function median(values) {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return null;
  const sorted = [...finite].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function rounded(value, digits = 6) {
  return Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
}

function qualityPassed(arm) {
  return Boolean(arm && arm.ssim >= QUALITY_TARGETS.balanced.ssim && (arm.vmaf === null || arm.vmaf >= QUALITY_TARGETS.balanced.vmaf));
}

function reconstructModelArtsInference(arm) {
  return {
    provider: arm.provider,
    modelId: arm.modelId,
    serviceId: arm.serviceId,
    label: arm.semanticLabel,
    scenarioLabel: arm.scenario,
    confidence: arm.semanticConfidence,
    semanticProfile: arm.semanticProfile,
    frameAgreement: arm.frameAgreement,
    frameCount: arm.inferenceFrameCount,
    scores: arm.scores,
    samples: arm.samples,
    extractionMs: arm.extractionMs,
    inferenceMs: arm.inferenceMs,
    totalMs: arm.analysisMs
  };
}

function videoArguments(input, output, parameters, hasAudio) {
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-map', '0:v:0'];
  if (hasAudio) args.push('-map', '0:a:0?');
  args.push('-c:v', parameters.codec, '-preset', parameters.preset, '-pix_fmt', parameters.pixelFormat, '-crf', String(parameters.crf));
  if (parameters.scale) args.push('-vf', parameters.scale);
  if (parameters.audioBitrate) args.push('-c:a', 'aac', '-b:a', `${parameters.audioBitrate}k`);
  args.push('-movflags', '+faststart', '-nostats', output);
  return args;
}

async function encodeOnce(input, output, parameters, metadata) {
  const startedAt = performance.now();
  await execFileAsync('ffmpeg', videoArguments(input, output, parameters, metadata.hasAudio), { maxBuffer: 8 * 1024 * 1024 });
  return performance.now() - startedAt;
}

async function measureQuality(input, output, metadata) {
  const compressedProbe = await probeMedia(output);
  return calculateMetrics({
    original: input,
    compressed: output,
    originalProbe: metadata,
    compressedProbe,
    mediaKind: 'video',
    enableVmaf: true
  });
}

async function benchmarkRecommendation({ name, input, metadata, inference, recommendation, analysisMs, suffix }) {
  const output = path.join(temporaryDirectory, `${name}-${suffix}.mp4`);
  const retryOutput = path.join(temporaryDirectory, `${name}-${suffix}-retry.mp4`);
  const initialEncodingMs = await encodeOnce(input, output, recommendation, metadata);
  const initialMetrics = await measureQuality(input, output, metadata);
  let finalRecommendation = recommendation;
  let finalMetrics = initialMetrics;
  let encodingMs = initialEncodingMs;
  const qualityLoop = {
    target: QUALITY_TARGETS.balanced,
    adjusted: false,
    attempts: 1,
    history: [{ attempt: 1, crf: recommendation.crf, metrics: initialMetrics }]
  };
  if (recommendation.crf > 16 && needsQualityRefinement(initialMetrics, 'balanced')) {
    finalRecommendation = refineVideoRecommendation(recommendation, 'balanced');
    const retryEncodingMs = await encodeOnce(input, retryOutput, finalRecommendation, metadata);
    finalMetrics = await measureQuality(input, retryOutput, metadata);
    encodingMs += retryEncodingMs;
    qualityLoop.adjusted = true;
    qualityLoop.attempts = 2;
    qualityLoop.history.push({ attempt: 2, crf: finalRecommendation.crf, metrics: finalMetrics });
  }
  return {
    strategy: finalRecommendation.strategy,
    model: finalRecommendation.model,
    provider: inference.provider,
    modelId: finalRecommendation.semanticProfile?.modelId || inference.modelId || null,
    serviceId: inference.serviceId || null,
    scenario: finalRecommendation.scenarioLabel,
    semanticLabel: inference.label,
    semanticConfidence: inference.confidence,
    semanticProfile: inference.semanticProfile,
    semanticRisks: inference.semanticProfile?.risks || [],
    semanticAlignment: finalRecommendation.semanticAlignment || null,
    frameAgreement: inference.frameAgreement,
    inferenceFrameCount: inference.frameCount,
    extractionMs: rounded(inference.extractionMs, 1),
    inferenceMs: rounded(inference.inferenceMs, 1),
    analysisMs: rounded(analysisMs, 1),
    semanticAnalysisMs: rounded((inference.extractionMs || 0) + (inference.inferenceMs || 0), 1),
    scores: inference.scores,
    samples: inference.samples,
    parameters: {
      crf: finalRecommendation.crf,
      preset: finalRecommendation.preset,
      audioBitrate: finalRecommendation.audioBitrate
    },
    initialParameters: {
      crf: recommendation.crf,
      preset: recommendation.preset,
      audioBitrate: recommendation.audioBitrate
    },
    reasons: finalRecommendation.reasons,
    encodingMs: rounded(encodingMs, 1),
    analysisPlusEncodingMs: rounded(analysisMs + encodingMs, 1),
    qualityLoop,
    ...finalMetrics
  };
}

function comparison(reference, candidate) {
  return {
    compressedBytes: candidate.compressedSize - reference.compressedSize,
    ssim: rounded(candidate.ssim - reference.ssim),
    vmaf: rounded(candidate.vmaf - reference.vmaf)
  };
}

function exactSignTest(smallerCount, largerCount) {
  const n = smallerCount + largerCount;
  if (!n) return null;
  const tail = Math.min(smallerCount, largerCount);
  let probability = 0;
  for (let count = 0; count <= tail; count += 1) {
    let coefficient = 1;
    for (let index = 1; index <= count; index += 1) coefficient = coefficient * (n - index + 1) / index;
    probability += coefficient / 2 ** n;
  }
  return Math.min(1, 2 * probability);
}

function armSummary(rows, key) {
  const arms = rows.map((row) => row[key]).filter(Boolean);
  return {
    sampleCount: arms.length,
    medianCompressedBytes: arms.length ? median(arms.map((arm) => arm.compressedSize)) : null,
    medianSizeReductionPercent: arms.length ? rounded(median(arms.map((arm) => arm.sizeReductionPercent))) : null,
    medianSsim: arms.length ? rounded(median(arms.map((arm) => arm.ssim))) : null,
    medianVmaf: arms.length ? rounded(median(arms.map((arm) => arm.vmaf))) : null,
    qualityPassCount: arms.filter(qualityPassed).length,
    qualityPassRate: arms.length ? rounded(arms.filter(qualityPassed).length / arms.length) : null,
    refinementCount: arms.filter((arm) => arm.qualityLoop?.adjusted).length,
    medianAnalysisMs: arms.length ? rounded(median(arms.map((arm) => arm.analysisMs)), 1) : null,
    medianEncodingMs: arms.length ? rounded(median(arms.map((arm) => arm.encodingMs)), 1) : null
  };
}

function pairedSummary(rows, referenceKey, candidateKey) {
  const pairs = rows.filter((row) => row[referenceKey] && row[candidateKey]);
  const deltas = pairs.map((row) => comparison(row[referenceKey], row[candidateKey]));
  const smallerCount = deltas.filter((delta) => delta.compressedBytes < 0).length;
  const equalCount = deltas.filter((delta) => delta.compressedBytes === 0).length;
  const largerCount = deltas.length - smallerCount - equalCount;
  return {
    sampleCount: pairs.length,
    medianCompressedBytes: median(deltas.map((delta) => delta.compressedBytes)),
    medianSsimDelta: median(deltas.map((delta) => delta.ssim)),
    medianVmafDelta: median(deltas.map((delta) => delta.vmaf)),
    smallerCount,
    equalCount,
    largerCount,
    signTestPValue: exactSignTest(smallerCount, largerCount),
    higherSsimCount: deltas.filter((delta) => delta.ssim > 0).length,
    higherVmafCount: deltas.filter((delta) => delta.vmaf > 0).length
  };
}

function fallbackArm(modelArtsOnly, eduVlm, analysisMs) {
  return {
    ...modelArtsOnly,
    strategy: 'modelarts-edu',
    model: 'smartpress-modelarts-edu-v1',
    provider: 'huawei-modelarts',
    analysisMs: rounded(analysisMs, 1),
    analysisPlusEncodingMs: rounded(analysisMs + modelArtsOnly.encodingMs, 1),
    eduVlm,
    reusedModelArtsOnlyOutput: true
  };
}

const selectedRows = sourceReport.results.slice(0, limit || undefined);
const triggerPreview = selectedRows.map((row) => ({
  name: row.name,
  ...shouldTriggerEduVlm(reconstructModelArtsInference(row.modelArtsOnly), {
    triggerConfidence: externalVlmConfig.triggerConfidence,
    triggerAgreement: externalVlmConfig.triggerAgreement
  })
}));
if (dryRun) {
  console.log(JSON.stringify({
    input: path.relative(root, inputPath),
    rows: selectedRows.length,
    triggered: triggerPreview.filter((row) => row.triggered).length,
    triggerConfidence: externalVlmConfig.triggerConfidence,
    triggerAgreement: externalVlmConfig.triggerAgreement,
    rowsDetail: triggerPreview
  }, null, 2));
  await rm(temporaryDirectory, { recursive: true, force: true });
  process.exit(0);
}

const results = [];
for (const [index, row] of selectedRows.entries()) {
  const modelArtsOnly = row.modelArtsOnly;
  const modelArtsInference = reconstructModelArtsInference(modelArtsOnly);
  const trigger = shouldTriggerEduVlm(modelArtsInference, {
    triggerConfidence: externalVlmConfig.triggerConfidence,
    triggerAgreement: externalVlmConfig.triggerAgreement
  });
  let eduVlm = {
    triggered: trigger.triggered,
    status: trigger.triggered ? 'pending' : 'skipped',
    reason: trigger.reason,
    provider: 'edu-qwen-vlm',
    modelId: externalVlmConfig.model
  };
  let gated;
  if (!trigger.triggered) {
    gated = fallbackArm(modelArtsOnly, eduVlm, row.smartpress.analysisMs + modelArtsOnly.analysisMs);
  } else {
    try {
      const eduResult = await inferMediaWithEduVlm({
        file: path.resolve(root, row.input),
        kind: 'video',
        metadata: await probeMedia(path.resolve(root, row.input)),
        client: externalVlmClient,
        sampleCount: externalVlmConfig.sampleCount
      });
      eduVlm = {
        triggered: true,
        status: 'completed',
        reason: trigger.reason,
        provider: eduResult.provider,
        modelId: eduResult.modelId,
        responseModel: eduResult.responseModel,
        label: eduResult.label,
        scenarioLabel: eduResult.scenarioLabel,
        confidence: eduResult.confidence,
        summary: eduResult.summary,
        semanticProfile: eduResult.semanticProfile,
        frameCount: eduResult.frameCount,
        extractionMs: rounded(eduResult.extractionMs, 1),
        inferenceMs: rounded(eduResult.inferenceMs, 1),
        totalMs: rounded(eduResult.totalMs, 1),
        samples: eduResult.samples
      };
      const recommendationInference = {
        ...modelArtsInference,
        label: eduResult.label,
        scenarioLabel: eduResult.scenarioLabel,
        confidence: eduResult.confidence,
        semanticProfile: eduResult.semanticProfile,
        provider: 'huawei-modelarts+edu-qwen-vlm',
        extractionMs: eduResult.extractionMs,
        inferenceMs: eduResult.inferenceMs,
        totalMs: eduResult.totalMs,
        samples: eduResult.samples
      };
      const metadata = await probeMedia(path.resolve(root, row.input));
      const recommendation = recommendModelArtsParameters({
        kind: 'video',
        inference: recommendationInference,
        metadata,
        goal: 'balanced',
        resolution: 'original',
        strategy: 'modelarts-edu',
        providerLabel: 'ModelArts＋Edu VLM',
        model: 'smartpress-modelarts-edu-v1'
      });
      gated = await benchmarkRecommendation({
        name: `clip-${index + 1}`,
        input: path.resolve(root, row.input),
        metadata,
        inference: recommendationInference,
        recommendation,
        analysisMs: row.smartpress.analysisMs + modelArtsOnly.analysisMs + eduResult.totalMs,
        suffix: 'modelarts-edu'
      });
      gated.eduVlm = eduVlm;
      gated.reusedModelArtsOnlyOutput = false;
    } catch (error) {
      eduVlm = {
        ...eduVlm,
        status: 'fallback',
        error: error.message
      };
      gated = fallbackArm(modelArtsOnly, eduVlm, row.smartpress.analysisMs + modelArtsOnly.analysisMs);
    }
  }
  results.push({
    name: row.name,
    input: row.input,
    category: row.category,
    sourceClipId: row.sourceClipId,
    source: row.source,
    license: row.license,
    trigger,
    modelArts: {
      semanticLabel: modelArtsOnly.semanticLabel,
      semanticConfidence: modelArtsOnly.semanticConfidence,
      frameAgreement: modelArtsOnly.frameAgreement,
      initialCrf: modelArtsOnly.initialParameters.crf,
      finalCrf: modelArtsOnly.parameters.crf,
      compressedSize: modelArtsOnly.compressedSize,
      sizeReductionPercent: modelArtsOnly.sizeReductionPercent,
      ssim: modelArtsOnly.ssim,
      vmaf: modelArtsOnly.vmaf,
      qualityPassed: qualityPassed(modelArtsOnly),
      analysisMs: modelArtsOnly.analysisMs,
      encodingMs: modelArtsOnly.encodingMs
    },
    v4: {
      compressedSize: row.smartpress.compressedSize,
      sizeReductionPercent: row.smartpress.sizeReductionPercent,
      ssim: row.smartpress.ssim,
      vmaf: row.smartpress.vmaf,
      qualityPassed: qualityPassed(row.smartpress),
      analysisMs: row.smartpress.analysisMs,
      encodingMs: row.smartpress.encodingMs
    },
    hybrid: {
      compressedSize: row.hybrid.compressedSize,
      sizeReductionPercent: row.hybrid.sizeReductionPercent,
      ssim: row.hybrid.ssim,
      vmaf: row.hybrid.vmaf,
      qualityPassed: qualityPassed(row.hybrid),
      analysisMs: row.hybrid.analysisMs,
      encodingMs: row.hybrid.encodingMs
    },
    eduVlm,
    gated,
    gatedVsModelArts: comparison(modelArtsOnly, gated),
    gatedVsV4: comparison(row.smartpress, gated),
    gatedVsHybrid: comparison(row.hybrid, gated)
  });
  console.log(`[${index + 1}/${selectedRows.length}] ${row.name}: ${trigger.triggered ? eduVlm.status : 'skipped'}`);
}

const triggeredRows = results.filter((row) => row.trigger.triggered);
const skippedRows = results.filter((row) => !row.trigger.triggered);
const completedRows = triggeredRows.filter((row) => row.eduVlm.status === 'completed');
const classificationRows = triggeredRows.map((row) => {
  const truth = categoryLabels[row.category];
  const modelArtsCorrect = row.modelArts.semanticLabel === truth;
  const eduCorrect = row.eduVlm.label === truth;
  return {
    name: row.name,
    proxyLabel: truth,
    modelArtsLabel: row.modelArts.semanticLabel,
    eduLabel: row.eduVlm.label || null,
    modelArtsCorrect,
    eduCorrect: row.eduVlm.status === 'completed' ? eduCorrect : null,
    corrected: row.eduVlm.status === 'completed' && !modelArtsCorrect && eduCorrect,
    regressed: row.eduVlm.status === 'completed' && modelArtsCorrect && !eduCorrect
  };
});
const interventionRows = completedRows.filter((row) => row.gated.initialParameters.crf !== row.modelArts.initialCrf);
const { stdout: ffmpegVersion } = await execFileAsync('ffmpeg', ['-version']);
const report = {
  generatedAt: new Date().toISOString(),
  experiment: 'ModelArts low-confidence gate with real Edu VLM rescue',
  sourceReport: path.relative(root, inputPath),
  sourceReportGeneratedAt: sourceReport.generatedAt,
  environment: {
    node: process.version,
    ffmpeg: ffmpegVersion.split('\n')[0],
    platform: `${os.platform()} ${os.arch()}`,
    cpuModel: os.cpus()[0]?.model || null,
    logicalCores: os.cpus().length,
    totalMemoryBytes: os.totalmem()
  },
  corpus: {
    selection: 'holdout',
    sampleCount: results.length,
    triggeredCount: triggeredRows.length,
    skippedCount: skippedRows.length,
    sourceClipLevelSeparation: true,
    note: 'Dedicated unseen holdout corpus. ModelArts predictions and baseline outputs are reused from the source report; only gated Edu VLM outputs are newly encoded.'
  },
  methodology: {
    goal: 'balanced',
    resolution: 'original',
    codec: 'libx264',
    repetitions: 1,
    qualityTargets: QUALITY_TARGETS.balanced,
    triggerConfidence: externalVlmConfig.triggerConfidence,
    triggerAgreement: externalVlmConfig.triggerAgreement,
    triggerRule: 'Call Edu VLM when ModelArts confidence is below the threshold OR frame agreement is below the threshold.',
    eduModel: externalVlmConfig.model,
    eduEndpoint: externalVlmConfig.endpoint,
    eduSampleFrames: externalVlmConfig.sampleCount,
    fallbackRule: 'If Edu VLM fails or is not triggered, reuse the ModelArts-only recommendation and output; record the status explicitly.',
    baselineReuse: 'v4, Hybrid and ModelArts-only metrics come from the same source holdout report; gated skipped rows reuse ModelArts-only output instead of re-encoding identical parameters.',
    classificationProxy: 'Category-derived labels are a proxy, not human frame-level ground truth.',
    timingScope: 'Analysis plus encoding; SSIM/VMAF verification time excluded. Gated analysis includes v4 feature analysis because the current product pipeline performs it for modelarts-edu.'
  },
  summary: {
    allRows: {
      v4: armSummary(results, 'v4'),
      hybrid: armSummary(results, 'hybrid'),
      modelArtsOnly: armSummary(results, 'modelArts'),
      gated: armSummary(results, 'gated'),
      gatedVsModelArts: pairedSummary(results, 'modelArts', 'gated'),
      gatedVsV4: pairedSummary(results, 'v4', 'gated'),
      gatedVsHybrid: pairedSummary(results, 'hybrid', 'gated')
    },
    triggeredRows: {
      v4: armSummary(triggeredRows, 'v4'),
      hybrid: armSummary(triggeredRows, 'hybrid'),
      modelArtsOnly: armSummary(triggeredRows, 'modelArts'),
      gated: armSummary(triggeredRows, 'gated'),
      gatedVsModelArts: pairedSummary(triggeredRows, 'modelArts', 'gated'),
      gatedVsV4: pairedSummary(triggeredRows, 'v4', 'gated'),
      gatedVsHybrid: pairedSummary(triggeredRows, 'hybrid', 'gated')
    },
    gate: {
      triggeredCount: triggeredRows.length,
      completedCount: completedRows.length,
      fallbackCount: triggeredRows.filter((row) => row.eduVlm.status === 'fallback').length,
      skippedCount: skippedRows.length,
      triggerRate: results.length ? rounded(triggeredRows.length / results.length) : null,
      medianEduInferenceMs: median(completedRows.map((row) => row.eduVlm.inferenceMs)),
      medianEduTotalMs: median(completedRows.map((row) => row.eduVlm.totalMs)),
      parameterChangedCount: interventionRows.length,
      strictRescueCount: completedRows.filter((row) => !row.modelArts.qualityPassed && qualityPassed(row.gated)).length,
      regressionCount: completedRows.filter((row) => row.modelArts.qualityPassed && !qualityPassed(row.gated)).length,
      paretoImprovementCount: completedRows.filter((row) => row.gatedVsModelArts.compressedBytes < 0 && row.gatedVsModelArts.ssim >= 0 && row.gatedVsModelArts.vmaf >= 0).length
    },
    classification: {
      proxyLabelCount: classificationRows.length,
      modelArtsCorrectCount: classificationRows.filter((row) => row.modelArtsCorrect).length,
      eduCorrectCount: classificationRows.filter((row) => row.eduCorrect === true).length,
      correctedCount: classificationRows.filter((row) => row.corrected).length,
      regressedCount: classificationRows.filter((row) => row.regressed).length,
      rows: classificationRows
    }
  },
  results
};

// Derived quality flags are attached only to the in-memory report rows, never to source data.
for (const row of report.results) {
  row.gatedQualityPassed = qualityPassed(row.gated);
}

await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({
  report: path.relative(root, outputPath),
  rows: results.length,
  triggered: triggeredRows.length,
  completed: completedRows.length,
  fallback: report.summary.gate.fallbackCount,
  skipped: skippedRows.length,
  parameterChanged: interventionRows.length,
  strictRescue: report.summary.gate.strictRescueCount,
  regression: report.summary.gate.regressionCount,
  paretoImprovement: report.summary.gate.paretoImprovementCount,
  triggeredPaired: report.summary.triggeredRows.gatedVsModelArts,
  classification: {
    modelArtsCorrect: report.summary.classification.modelArtsCorrectCount,
    eduCorrect: report.summary.classification.eduCorrectCount,
    corrected: report.summary.classification.correctedCount,
    regressed: report.summary.classification.regressedCount
  }
}, null, 2));

await rm(temporaryDirectory, { recursive: true, force: true });

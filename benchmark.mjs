import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';
import { analyzeMedia, detectEncoders, probeMedia } from './src/analyzer.mjs';
import { calculateMetrics } from './src/metrics.mjs';
import { recommendHybridParameters } from './src/hybrid-recommender.mjs';
import { inferMediaWithModelArts, ModelArtsClient, readModelArtsConfig } from './src/modelarts.mjs';
import { recommendModelArtsParameters } from './src/modelarts-recommender.mjs';
import { recommendParameters } from './src/recommender.mjs';
import { needsQualityRefinement, QUALITY_TARGETS, refineVideoRecommendation } from './src/compressor.mjs';
import { createExternalVlmClient, readExternalVlmConfig } from './src/maas-vlm.mjs';
import { inferMediaWithEduVlm } from './src/edu-vlm.mjs';
import { recommendAiLedParameters } from './src/ai-led-recommender.mjs';
import { applyCodecPolicy, selectCodecPolicy } from './src/codec-policy.mjs';
import { buildLabelPriorSemantics, SEMANTIC_LABELS as SEMANTIC_LABEL_TEXT } from './src/semantic-schema.mjs';

const execFileAsync = promisify(execFile);
const root = process.cwd();
const cliArguments = process.argv.slice(2);
function optionValue(name) {
  return cliArguments.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);
}
const repetitions = Math.max(1, Number(optionValue('repetitions')) || 3);
const corpusSelection = optionValue('corpus') || 'development';
if (!['development', 'holdout'].includes(corpusSelection)) throw new Error('--corpus 只支援 development 或 holdout。');
const corpusManifestPath = path.resolve(root, optionValue('manifest') || (
  corpusSelection === 'holdout' ? 'data/benchmark/holdout-manifest.json' : 'data/benchmark/real-manifest.json'
));
const mockModelArts = process.argv.includes('--mock-modelarts');
const includeModelArts = process.argv.includes('--with-modelarts') || mockModelArts;
const mockAiLed = process.argv.includes('--mock-ai-led');
const includeAiLed = process.argv.includes('--with-ai-led') || mockAiLed;
const clipLimit = Math.max(1, Number(optionValue('limit')) || Number.MAX_SAFE_INTEGER);
const modelArtsConfig = readModelArtsConfig();
const modelArtsClient = mockModelArts ? null : includeModelArts ? new ModelArtsClient(modelArtsConfig) : null;
const modelArtsSampleFrames = Number(process.env.MODELARTS_SAMPLE_FRAMES || 3);
const externalVlmConfig = readExternalVlmConfig();
const externalVlmClient = includeAiLed && !mockAiLed ? createExternalVlmClient(externalVlmConfig) : null;
if (includeAiLed && !mockAiLed && !externalVlmClient) {
  throw new Error(`AI-led benchmark 需要设置 ${externalVlmConfig.credentialName}。`);
}
const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-benchmark-'));
const baselineVideo = {
  codec: 'libx264',
  container: 'mp4',
  crf: 23,
  preset: 'medium',
  pixelFormat: 'yuv420p',
  audioBitrate: 128,
  scale: null
};
const fixedBitrateVideo = {
  codec: 'libx264',
  container: 'mp4',
  bitrateKbps: 700,
  maxrateKbps: 700,
  bufferKbps: 1400,
  preset: 'medium',
  pixelFormat: 'yuv420p',
  audioBitrate: 128,
  scale: null
};

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function rounded(value, digits = 3) {
  return Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
}

async function run(command, args) {
  await execFileAsync(command, args, { maxBuffer: 8 * 1024 * 1024 });
}

async function generateVideo(name, source) {
  const output = path.join(temporaryDirectory, `${name}.mp4`);
  await run('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', source,
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6',
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-shortest', output
  ]);
  return output;
}

function videoArguments(input, output, parameters, hasAudio) {
  const args = ['-i', input, '-map', '0:v:0'];
  if (hasAudio) args.push('-map', '0:a:0?');
  args.push('-c:v', parameters.codec, '-preset', parameters.preset, '-pix_fmt', parameters.pixelFormat);
  if (parameters.bitrateKbps) {
    args.push(
      '-b:v', `${parameters.bitrateKbps}k`,
      '-maxrate', `${parameters.maxrateKbps}k`,
      '-bufsize', `${parameters.bufferKbps}k`
    );
  } else {
    args.push('-crf', String(parameters.crf));
  }
  if (parameters.scale) args.push('-vf', parameters.scale);
  if (parameters.audioBitrate) args.push('-c:a', 'aac', '-b:a', `${parameters.audioBitrate}k`);
  args.push('-movflags', '+faststart', '-nostats', output);
  return args;
}

async function measureEncoding(input, output, buildArguments) {
  const durations = [];
  for (let index = 0; index < repetitions; index += 1) {
    const startedAt = performance.now();
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...buildArguments(output)]);
    durations.push(performance.now() - startedAt);
  }
  return median(durations);
}

async function measureQuality(input, output, originalProbe) {
  const compressedProbe = await probeMedia(output);
  return calculateMetrics({
    original: input,
    compressed: output,
    originalProbe,
    compressedProbe,
    mediaKind: 'video',
    enableVmaf: true
  });
}

function qualityDelta(reference, candidate, key) {
  return Number.isFinite(reference[key]) && Number.isFinite(candidate[key])
    ? rounded(candidate[key] - reference[key], 6)
    : null;
}

function comparison(reference, candidate) {
  return {
    compressedBytes: candidate.compressedSize - reference.compressedSize,
    sizeReductionPoints: rounded(candidate.sizeReductionPercent - reference.sizeReductionPercent),
    ssim: qualityDelta(reference, candidate, 'ssim'),
    vmaf: qualityDelta(reference, candidate, 'vmaf')
  };
}

async function benchmarkRecommendationVideo({ name, input, metadata, inference, recommendation, suffix, analysisMs }) {
  const output = path.join(temporaryDirectory, `${name}-${suffix}.mp4`);
  const retryOutput = path.join(temporaryDirectory, `${name}-${suffix}-retry.mp4`);
  const initialEncodingMs = await measureEncoding(input, output, (target) => videoArguments(input, target, recommendation, metadata.hasAudio));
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
    const retryEncodingMs = await measureEncoding(input, retryOutput, (target) => videoArguments(input, target, finalRecommendation, metadata.hasAudio));
    finalMetrics = await measureQuality(input, retryOutput, metadata);
    encodingMs += retryEncodingMs;
    qualityLoop.adjusted = true;
    qualityLoop.attempts = 2;
    qualityLoop.history.push({ attempt: 2, crf: finalRecommendation.crf, metrics: finalMetrics });
  }

  return {
    strategy: recommendation.strategy,
    model: finalRecommendation.model,
    provider: inference.provider,
    modelId: inference.modelId,
    serviceId: inference.serviceId,
    scenario: recommendation.scenarioLabel,
    semanticLabel: inference.label,
    semanticAlignment: recommendation.semanticAlignment || null,
    semanticConfidence: inference.confidence,
    semanticProfile: inference.semanticProfile,
    semanticRisks: inference.semanticProfile?.risks || [],
    frameAgreement: inference.frameAgreement,
    inferenceFrameCount: inference.frameCount,
    extractionMs: rounded(inference.extractionMs, 1),
    inferenceMs: rounded(inference.inferenceMs, 1),
    analysisMs: rounded(analysisMs, 1),
    usage: inference.usage || null,
    scores: inference.scores,
    samples: inference.samples,
    parameters: {
      codec: finalRecommendation.codec,
      codecChoice: finalRecommendation.codecChoice || null,
      codecLabel: finalRecommendation.codecLabel || null,
      rateControl: finalRecommendation.rateControl || 'crf',
      crf: finalRecommendation.crf,
      preset: finalRecommendation.preset,
      audioBitrate: finalRecommendation.audioBitrate
    },
    initialParameters: {
      codec: recommendation.codec,
      codecChoice: recommendation.codecChoice || null,
      rateControl: recommendation.rateControl || 'crf',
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

const SEMANTIC_LABELS = ['nature_detail', 'city_motion', 'portrait', 'high_motion', 'low_light', 'crowd_motion', 'text_screen', 'general'];
const CATEGORY_LABELS = {
  'nature/detail': 'nature_detail',
  'city/traffic': 'city_motion',
  'people/talking-head': 'portrait',
  'sports/high-motion': 'high_motion',
  'night/low-light': 'low_light',
  'water/crowds': 'crowd_motion',
  'text/screens': 'text_screen'
};

function mockSemanticLabel(name, category) {
  if (CATEGORY_LABELS[category]) return CATEGORY_LABELS[category];
  if (name.includes('文字')) return 'text_screen';
  if (name.includes('高动态')) return 'high_motion';
  if (name.includes('暗光')) return 'low_light';
  if (name.includes('自然')) return 'nature_detail';
  return 'portrait';
}

function createMockModelArtsClient(name, category) {
  const label = mockSemanticLabel(name, category);
  return {
    async predict() {
      const scores = SEMANTIC_LABELS.map((scoreLabel) => ({
        label: scoreLabel,
        score: scoreLabel === label ? 0.92 : 0.08 / (SEMANTIC_LABELS.length - 1)
      }));
      return { label, confidence: 0.92, scores };
    }
  };
}

async function benchmarkSemanticArms(name, input, analysis, v4AnalysisMs, category) {
  const inference = await inferMediaWithModelArts({
    file: input,
    kind: 'video',
    metadata: analysis.metadata,
    client: mockModelArts ? createMockModelArtsClient(name, category) : modelArtsClient,
    sampleCount: modelArtsSampleFrames,
    modelId: mockModelArts ? 'local-mock-classifier' : modelArtsConfig.modelId,
    serviceId: mockModelArts ? null : modelArtsConfig.serviceId
  });
  if (mockModelArts) {
    inference.provider = 'local-mock';
    if (inference.semanticProfile) {
      inference.semanticProfile.provider = 'local-mock';
      inference.semanticProfile.modelId = 'local-mock-classifier';
    }
  }
  const modelArtsOnlyRecommendation = recommendModelArtsParameters({
    kind: 'video',
    inference,
    metadata: analysis.metadata,
    goal: 'balanced',
    resolution: 'original'
  });
  const hybridRecommendation = recommendHybridParameters({
    kind: 'video',
    features: analysis.features,
    metadata: analysis.metadata,
    goal: 'balanced',
    resolution: 'original',
    segments: analysis.segments,
    inference
  });
  const modelArtsOnly = await benchmarkRecommendationVideo({
    name,
    input,
    metadata: analysis.metadata,
    inference,
    recommendation: modelArtsOnlyRecommendation,
    suffix: 'modelarts',
    analysisMs: inference.totalMs
  });
  const hybrid = await benchmarkRecommendationVideo({
    name,
    input,
    metadata: analysis.metadata,
    inference,
    recommendation: hybridRecommendation,
    suffix: 'hybrid',
    analysisMs: v4AnalysisMs + inference.totalMs
  });
  return { modelArtsOnly, hybrid };
}

function createMockAiLedClient(name, category) {
  const label = mockSemanticLabel(name, category);
  const settings = {
    text_screen: { codec: 'h264', crf: 20, preset: 'medium', audioBitrate: 128 },
    portrait: { codec: 'h264', crf: 21, preset: 'medium', audioBitrate: 128 },
    nature_detail: { codec: 'h265', crf: 20, preset: 'slow', audioBitrate: 128 },
    high_motion: { codec: 'h264', crf: 21, preset: 'fast', audioBitrate: 128 },
    low_light: { codec: 'h264', crf: 19, preset: 'medium', audioBitrate: 128 },
    city_motion: { codec: 'h264', crf: 21, preset: 'fast', audioBitrate: 128 },
    crowd_motion: { codec: 'h264', crf: 21, preset: 'fast', audioBitrate: 128 },
    general: { codec: 'h264', crf: 22, preset: 'medium', audioBitrate: 128 }
  }[label];
  return {
    async analyze() {
      const confidence = 0.9;
      return {
        provider: 'local-mock-ai-led',
        providerLabel: 'Local mock AI-led VLM',
        modelId: 'local-mock-ai-led-v1',
        label,
        scenarioLabel: SEMANTIC_LABEL_TEXT[label],
        confidence,
        semanticProfile: buildLabelPriorSemantics({ label, confidence }, { provider: 'local-mock-ai-led', modelId: 'local-mock-ai-led-v1' }),
        summary: `Deterministic local mock decision for ${label}; not a real model inference.`,
        frameCount: 3,
        frameAgreement: 1,
        extractionMs: 1,
        inferenceMs: 1,
        totalMs: 2,
        samples: [],
        decision: {
          schemaVersion: '1.0',
          mediaKind: 'video',
          confidence: 0.88,
          rationale: [`Local mock policy protects visible ${label} content within bounded CRF and codec settings.`],
          evidence: ['Mock evidence for pipeline validation only.'],
          video: settings
        }
      };
    }
  };
}

async function benchmarkAiLed(name, input, analysis, category) {
  const startedAt = performance.now();
  try {
    const availableEncoders = await detectEncoders();
    const inference = await inferMediaWithEduVlm({
      file: input,
      kind: 'video',
      metadata: analysis.metadata,
      client: mockAiLed ? createMockAiLedClient(name, category) : externalVlmClient,
      sampleCount: mockAiLed ? 3 : externalVlmConfig.sampleCount,
      decisionMode: 'parameters',
      goal: 'balanced',
      resolution: 'original',
      availableEncoders
    });
    const baseRecommendation = recommendAiLedParameters({
      kind: 'video',
      inference,
      metadata: analysis.metadata,
      goal: 'balanced',
      resolution: 'original',
      providerLabel: mockAiLed ? 'Local mock AI-led VLM' : externalVlmConfig.providerLabel
    });
    const codecPolicy = selectCodecPolicy({
      profile: 'compatibility',
      requestedCodec: baseRecommendation.codecChoice,
      requestedBy: 'ai',
      metadata: analysis.metadata,
      features: null,
      targetSizeMode: false,
      availableEncoders
    });
    const recommendation = applyCodecPolicy(baseRecommendation, codecPolicy, { preserveAiDecision: true });
    const result = await benchmarkRecommendationVideo({
      name,
      input,
      metadata: analysis.metadata,
      inference,
      recommendation,
      suffix: 'ai-led',
      analysisMs: inference.totalMs
    });
    return {
      ...result,
      status: 'completed',
      decisionSchemaVersion: recommendation.decision.schemaVersion,
      numericAuthority: recommendation.decision.numericAuthority,
      decisionConfidence: recommendation.decision.confidence,
      decisionRationale: recommendation.decision.rationale,
      decisionEvidence: recommendation.decision.evidence,
      decisionFallbackUsed: false,
      totalWallMs: rounded(performance.now() - startedAt, 1)
    };
  } catch (error) {
    return {
      name,
      strategy: 'ai-led',
      status: 'failed',
      provider: mockAiLed ? 'local-mock-ai-led' : externalVlmConfig.provider,
      modelId: mockAiLed ? 'local-mock-ai-led-v1' : externalVlmConfig.model,
      error: String(error.message || error).slice(0, 500),
      totalWallMs: rounded(performance.now() - startedAt, 1)
    };
  }
}

async function benchmarkVideo(name, input, synthetic, source = null, license = null, category = null, provenance = null) {
  const analysisStartedAt = performance.now();
  const analysis = await analyzeMedia(input, 'video');
  const recommendation = recommendParameters({
    kind: 'video',
    features: analysis.features,
    metadata: analysis.metadata,
    goal: 'balanced',
    resolution: 'original',
    segments: analysis.segments
  });
  const analysisMs = performance.now() - analysisStartedAt;

  const baselineOutput = path.join(temporaryDirectory, `${name}-baseline.mp4`);
  const fixedBitrateOutput = path.join(temporaryDirectory, `${name}-fixed-bitrate.mp4`);
  const smartpressOutput = path.join(temporaryDirectory, `${name}-smartpress.mp4`);
  const smartpressRetryOutput = path.join(temporaryDirectory, `${name}-smartpress-retry.mp4`);
  const baselineEncodingMs = await measureEncoding(input, baselineOutput, (output) => videoArguments(input, output, baselineVideo, analysis.metadata.hasAudio));
  const fixedBitrateEncodingMs = await measureEncoding(input, fixedBitrateOutput, (output) => videoArguments(input, output, fixedBitrateVideo, analysis.metadata.hasAudio));
  const initialSmartpressEncodingMs = await measureEncoding(input, smartpressOutput, (output) => videoArguments(input, output, recommendation, analysis.metadata.hasAudio));
  const initialSmartpressMetrics = await measureQuality(input, smartpressOutput, analysis.metadata);
  let finalRecommendation = recommendation;
  let finalSmartpressMetrics = initialSmartpressMetrics;
  let smartpressEncodingMs = initialSmartpressEncodingMs;
  const qualityLoop = {
    target: QUALITY_TARGETS.balanced,
    adjusted: false,
    attempts: 1,
    history: [{ attempt: 1, crf: recommendation.crf, metrics: initialSmartpressMetrics }]
  };

  if (recommendation.crf > 16 && needsQualityRefinement(initialSmartpressMetrics, 'balanced')) {
    finalRecommendation = refineVideoRecommendation(recommendation, 'balanced');
    const retryEncodingMs = await measureEncoding(input, smartpressRetryOutput, (output) => videoArguments(input, output, finalRecommendation, analysis.metadata.hasAudio));
    finalSmartpressMetrics = await measureQuality(input, smartpressRetryOutput, analysis.metadata);
    smartpressEncodingMs += retryEncodingMs;
    qualityLoop.adjusted = true;
    qualityLoop.attempts = 2;
    qualityLoop.history.push({ attempt: 2, crf: finalRecommendation.crf, metrics: finalSmartpressMetrics });
  }

  const [baselineMetrics, fixedBitrateMetrics] = await Promise.all([
    measureQuality(input, baselineOutput, analysis.metadata),
    measureQuality(input, fixedBitrateOutput, analysis.metadata)
  ]);

  const result = {
    name,
    kind: 'video',
    synthetic,
    input: synthetic ? 'generated synthetic media' : path.relative(root, input),
    source,
    license,
    category,
    corpus: corpusSelection,
    sourceClipId: provenance?.sourceClipId || null,
    split: corpusSelection,
    provenance,
    inputBytes: analysis.metadata.size,
    durationSeconds: analysis.metadata.duration,
    sampleCount: analysis.sampleCount,
    segmentCount: analysis.segmentCount,
    segments: analysis.segments,
    features: analysis.features,
    scenario: recommendation.scenarioLabel,
    baseline: {
      strategy: 'preset-crf',
      parameters: {
        crf: baselineVideo.crf,
        preset: baselineVideo.preset,
        audioBitrate: baselineVideo.audioBitrate
      },
      encodingMs: rounded(baselineEncodingMs, 1),
      ...baselineMetrics
    },
    fixedBitrate: {
      strategy: 'fixed-abr',
      parameters: {
        videoBitrateKbps: fixedBitrateVideo.bitrateKbps,
        maxrateKbps: fixedBitrateVideo.maxrateKbps,
        bufferKbps: fixedBitrateVideo.bufferKbps,
        preset: fixedBitrateVideo.preset,
        audioBitrate: fixedBitrateVideo.audioBitrate
      },
      encodingMs: rounded(fixedBitrateEncodingMs, 1),
      ...fixedBitrateMetrics
    },
    smartpress: {
      strategy: 'content-aware',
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
      model: finalRecommendation.model,
      confidence: finalRecommendation.confidence,
      mixedContent: finalRecommendation.mixedContent,
      scenarioDistribution: finalRecommendation.scenarioDistribution,
      reasons: finalRecommendation.reasons,
      analysisMs: rounded(analysisMs, 1),
      encodingMs: rounded(smartpressEncodingMs, 1),
      analysisPlusEncodingMs: rounded(analysisMs + smartpressEncodingMs, 1),
      qualityLoop,
      ...finalSmartpressMetrics
    },
    smartpressVsBaseline: comparison(baselineMetrics, finalSmartpressMetrics),
    smartpressVsFixedBitrate: comparison(fixedBitrateMetrics, finalSmartpressMetrics)
  };
  if (includeModelArts) {
    const semanticArms = await benchmarkSemanticArms(name, input, analysis, analysisMs, category);
    result.modelArtsOnly = semanticArms.modelArtsOnly;
    result.hybrid = semanticArms.hybrid;
    result.modelArtsOnlyVsBaseline = comparison(baselineMetrics, result.modelArtsOnly);
    result.modelArtsOnlyVsFixedBitrate = comparison(fixedBitrateMetrics, result.modelArtsOnly);
    result.modelArtsOnlyVsSmartpress = comparison(finalSmartpressMetrics, result.modelArtsOnly);
    result.hybridVsBaseline = comparison(baselineMetrics, result.hybrid);
    result.hybridVsFixedBitrate = comparison(fixedBitrateMetrics, result.hybrid);
    result.hybridVsSmartpress = comparison(finalSmartpressMetrics, result.hybrid);
    result.hybridVsModelArtsOnly = comparison(result.modelArtsOnly, result.hybrid);
  }
  if (includeAiLed) {
    result.aiLed = await benchmarkAiLed(name, input, analysis, category);
    if (result.aiLed.status === 'completed') {
      result.aiLedVsV4 = comparison(finalSmartpressMetrics, result.aiLed);
      if (result.hybrid) result.aiLedVsHybrid = comparison(result.hybrid, result.aiLed);
      if (result.modelArtsOnly) result.aiLedVsModelArtsOnly = comparison(result.modelArtsOnly, result.aiLed);
    }
  }
  return result;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return 'N/A';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatByteDelta(bytes) {
  const sign = bytes > 0 ? '+' : bytes < 0 ? '-' : '';
  return `${sign}${formatBytes(Math.abs(bytes))}`;
}

function parameterLabel(result, strategy) {
  const parameters = result[strategy].parameters;
  if (strategy === 'fixedBitrate') return `${parameters.videoBitrateKbps} kbps/${parameters.preset}`;
  if (strategy === 'smartpress' && result.smartpress.qualityLoop.adjusted) {
    return `CRF ${result.smartpress.initialParameters.crf}→${parameters.crf}/${parameters.preset}`;
  }
  if (strategy === 'modelArtsOnly' && result.modelArtsOnly.qualityLoop.adjusted) {
    return `CRF ${result.modelArtsOnly.initialParameters.crf}→${parameters.crf}/${parameters.preset}`;
  }
  if (strategy === 'hybrid' && result.hybrid.qualityLoop.adjusted) {
    return `CRF ${result.hybrid.initialParameters.crf}→${parameters.crf}/${parameters.preset}`;
  }
  return `CRF ${parameters.crf}/${parameters.preset}`;
}

function metricLabel(value) {
  return Number.isFinite(value) ? value.toFixed(6) : 'N/A';
}

function percent(value) {
  return Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : 'N/A';
}

function signedMetricLabel(value) {
  return Number.isFinite(value) ? `${value >= 0 ? '+' : ''}${metricLabel(value)}` : 'N/A';
}

function classificationSummary(results) {
  const categoryLabels = {
    'nature/detail': 'nature_detail',
    'city/traffic': 'city_motion',
    'people/talking-head': 'portrait',
    'sports/high-motion': 'high_motion',
    'night/low-light': 'low_light',
    'water/crowds': 'crowd_motion',
    'text/screens': 'text_screen'
  };
  const relevant = results.filter((result) => result.modelArtsOnly && categoryLabels[result.category]);
  const labels = [...new Set(relevant.map((result) => categoryLabels[result.category]))];
  const perLabel = {};
  let correct = 0;
  for (const label of labels) {
    const truePositive = relevant.filter((result) => categoryLabels[result.category] === label && result.modelArtsOnly.semanticLabel === label).length;
    const falsePositive = relevant.filter((result) => categoryLabels[result.category] !== label && result.modelArtsOnly.semanticLabel === label).length;
    const falseNegative = relevant.filter((result) => categoryLabels[result.category] === label && result.modelArtsOnly.semanticLabel !== label).length;
    const precision = truePositive + falsePositive ? truePositive / (truePositive + falsePositive) : 0;
    const recall = truePositive + falseNegative ? truePositive / (truePositive + falseNegative) : 0;
    const f1 = precision + recall ? 2 * precision * recall / (precision + recall) : 0;
    perLabel[label] = { precision: rounded(precision, 6), recall: rounded(recall, 6), f1: rounded(f1, 6), support: truePositive + falseNegative };
    correct += truePositive;
  }
  return {
    sampleCount: relevant.length,
    accuracy: relevant.length ? rounded(correct / relevant.length, 6) : null,
    macroF1: labels.length ? rounded(labels.reduce((sum, label) => sum + perLabel[label].f1, 0) / labels.length, 6) : null,
    perLabel
  };
}

function aiLedClassificationSummary(results) {
  const categoryLabels = {
    'nature/detail': 'nature_detail',
    'city/traffic': 'city_motion',
    'people/talking-head': 'portrait',
    'sports/high-motion': 'high_motion',
    'night/low-light': 'low_light',
    'water/crowds': 'crowd_motion',
    'text/screens': 'text_screen'
  };
  const attempted = results.filter((result) => categoryLabels[result.category] && result.aiLed);
  const completed = attempted.filter((result) => result.aiLed.status === 'completed');
  const labels = [...new Set(completed.map((result) => categoryLabels[result.category]))];
  const perLabel = {};
  let correct = 0;
  for (const label of labels) {
    const truePositive = completed.filter((result) => categoryLabels[result.category] === label && result.aiLed.semanticLabel === label).length;
    const falsePositive = completed.filter((result) => categoryLabels[result.category] !== label && result.aiLed.semanticLabel === label).length;
    const falseNegative = completed.filter((result) => categoryLabels[result.category] === label && result.aiLed.semanticLabel !== label).length;
    const precision = truePositive + falsePositive ? truePositive / (truePositive + falsePositive) : 0;
    const recall = truePositive + falseNegative ? truePositive / (truePositive + falseNegative) : 0;
    const f1 = precision + recall ? 2 * precision * recall / (precision + recall) : 0;
    perLabel[label] = { precision: rounded(precision, 6), recall: rounded(recall, 6), f1: rounded(f1, 6), support: truePositive + falseNegative };
    correct += truePositive;
  }
  return {
    attemptedLabeledCount: attempted.length,
    completedLabeledCount: completed.length,
    failedLabeledCount: attempted.length - completed.length,
    accuracy: completed.length ? rounded(correct / completed.length, 6) : null,
    macroF1: labels.length ? rounded(labels.reduce((sum, label) => sum + perLabel[label].f1, 0) / labels.length, 6) : null,
    perLabel,
    note: 'Accuracy uses completed labeled decisions only; failed decisions are reported separately. Labels with no completed support are excluded from macro-F1.'
  };
}

function armSummary(results, key) {
  const arms = results.map((result) => result[key]).filter((arm) => arm && arm.status !== 'failed');
  const target = QUALITY_TARGETS.balanced;
  return {
    sampleCount: arms.length,
    medianCompressedBytes: arms.length ? median(arms.map((arm) => arm.compressedSize)) : null,
    medianSizeReductionPercent: arms.length ? rounded(median(arms.map((arm) => arm.sizeReductionPercent))) : null,
    medianSsim: arms.length ? rounded(median(arms.map((arm) => arm.ssim).filter(Number.isFinite)), 6) : null,
    medianVmaf: arms.length ? rounded(median(arms.map((arm) => arm.vmaf).filter(Number.isFinite)), 6) : null,
    qualityPassRate: arms.length ? rounded(arms.filter((arm) => arm.ssim >= target.ssim && (arm.vmaf === null || arm.vmaf >= target.vmaf)).length / arms.length, 6) : null,
    refinementRate: arms.length ? rounded(arms.filter((arm) => arm.qualityLoop?.adjusted).length / arms.length, 6) : null,
    medianAnalysisMs: arms.length ? rounded(median(arms.map((arm) => arm.analysisMs)), 1) : null,
    medianEncodingMs: arms.length ? rounded(median(arms.map((arm) => arm.encodingMs)), 1) : null
  };
}

function comparisonSummary(results, key) {
  const deltas = results.map((result) => result[key]).filter(Boolean);
  const ssimDeltas = deltas.map((delta) => delta.ssim).filter(Number.isFinite);
  const vmafDeltas = deltas.map((delta) => delta.vmaf).filter(Number.isFinite);
  const smallerCount = deltas.filter((delta) => delta.compressedBytes < 0).length;
  const equalSizeCount = deltas.filter((delta) => delta.compressedBytes === 0).length;
  const largerCount = deltas.length - smallerCount - equalSizeCount;
  const signTestN = smallerCount + largerCount;
  const smallerTail = Math.min(smallerCount, largerCount);
  let tailProbability = 0;
  for (let count = 0; count <= smallerTail; count += 1) {
    let coefficient = 1;
    for (let index = 1; index <= count; index += 1) coefficient = coefficient * (signTestN - index + 1) / index;
    tailProbability += coefficient / 2 ** signTestN;
  }
  return {
    sampleCount: deltas.length,
    medianCompressedBytes: deltas.length ? median(deltas.map((delta) => delta.compressedBytes)) : null,
    medianSsimDelta: ssimDeltas.length ? median(ssimDeltas) : null,
    medianVmafDelta: vmafDeltas.length ? median(vmafDeltas) : null,
    smallerCount,
    equalSizeCount,
    largerCount,
    signTestN,
    signTestPValue: signTestN ? Math.min(1, 2 * tailProbability) : null,
    higherSsimCount: ssimDeltas.filter((delta) => delta > 0).length,
    equalSsimCount: ssimDeltas.filter((delta) => delta === 0).length,
    higherVmafCount: vmafDeltas.filter((delta) => delta > 0).length
  };
}

function experimentSummaryMarkdown(experiment) {
  const armName = { v4: 'v4', hybrid: 'v4＋ModelArts', modelArtsOnly: 'ModelArts-only' };
  const comparisonName = { hybridVsV4: 'Hybrid vs v4', modelArtsOnlyVsV4: 'ModelArts-only vs v4', hybridVsModelArtsOnly: 'Hybrid vs ModelArts-only' };
  const lines = [
    '',
    `推理来源：${experiment.execution}`,
    '',
    '| 策略 | 素材数 | 压缩后大小中位数 | 画质达标率 | 重编码率 | 分析 ms 中位数 | 编码 ms 中位数 |',
    '|---|---:|---:|---:|---:|---:|---:|'
  ];
  for (const key of ['v4', 'hybrid', 'modelArtsOnly']) {
    const arm = experiment[key];
    lines.push(`| ${armName[key]} | ${arm.sampleCount} | ${formatBytes(arm.medianCompressedBytes)} | ${(arm.qualityPassRate * 100).toFixed(1)}% | ${(arm.refinementRate * 100).toFixed(1)}% | ${arm.medianAnalysisMs.toFixed(1)} | ${arm.medianEncodingMs.toFixed(1)} |`);
  }
  lines.push(
    '',
    '| 配对比较 | 中位体积差 | 中位 SSIM 差 | 中位 VMAF 差 | 较小／较大／相同 | SSIM 较高／较低／相同 |',
    '|---|---:|---:|---:|---|---:|---:|'
  );
  for (const key of ['hybridVsV4', 'modelArtsOnlyVsV4', 'hybridVsModelArtsOnly']) {
    const comparisonSummary = experiment[key];
    const sizeCounts = `${comparisonSummary.smallerCount}／${comparisonSummary.sampleCount - comparisonSummary.equalSizeCount - comparisonSummary.smallerCount}／${comparisonSummary.equalSizeCount}`;
    lines.push(`| ${comparisonName[key]} | ${formatByteDelta(comparisonSummary.medianCompressedBytes)} | ${signedMetricLabel(comparisonSummary.medianSsimDelta)} | ${signedMetricLabel(comparisonSummary.medianVmafDelta)} | ${sizeCounts} | ${comparisonSummary.higherSsimCount}／${comparisonSummary.sampleCount - comparisonSummary.higherSsimCount - comparisonSummary.equalSsimCount}／${comparisonSummary.equalSsimCount} |`);
  }
  lines.push(
    '',
    `Exploratory two-sided exact sign tests on output size (ties excluded): ${['hybridVsV4', 'modelArtsOnlyVsV4', 'hybridVsModelArtsOnly']
      .map((key) => `${comparisonName[key]} p=${experiment[key].signTestPValue?.toFixed(4) ?? 'N/A'}`)
      .join('; ')}. Not adjusted for multiple comparisons.`
  );
  return lines.join('\n');
}

function aiLedSummaryMarkdown(experiment) {
  const lines = [
    '',
    '## AI-led controlled decision experiment',
    '',
    `- Execution: ${experiment.execution}`,
    `- Provider/model: ${experiment.provider} / ${experiment.modelId}`,
    `- Attempted: ${experiment.attemptedCount}; completed: ${experiment.completedCount}; failure rate: ${percent(experiment.failureRate)}`,
    `- Token usage: ${experiment.tokenUsage?.totalTokens ?? 'N/A'} total (${experiment.tokenUsage?.promptTokens ?? 'N/A'} prompt + ${experiment.tokenUsage?.completionTokens ?? 'N/A'} completion); monetary cost is not inferred.`,
    `- Semantic accuracy: ${percent(experiment.semanticClassification?.accuracy)} on ${experiment.semanticClassification?.completedLabeledCount ?? 'N/A'} completed labeled clips; macro-F1 ${experiment.semanticClassification?.macroF1?.toFixed(4) ?? 'N/A'}; ${experiment.semanticClassification?.failedLabeledCount ?? 'N/A'} labeled decisions failed.`,
    `- Warning: ${experiment.warning}`,
    '',
    '| Arm | Clips | Median bytes | Median size reduction | Median SSIM | Median VMAF | Quality pass rate | Refinement rate |',
    '|---|---:|---:|---:|---:|---:|---:|---:|'
  ];
  for (const [name, arm] of [['v4', experiment.v4], ['AI-led', experiment.aiLed]]) {
    lines.push(`| ${name} | ${arm.sampleCount} | ${formatBytes(arm.medianCompressedBytes)} | ${arm.medianSizeReductionPercent === null ? 'N/A' : `${arm.medianSizeReductionPercent.toFixed(2)}%`} | ${metricLabel(arm.medianSsim)} | ${metricLabel(arm.medianVmaf)} | ${percent(arm.qualityPassRate)} | ${percent(arm.refinementRate)} |`);
  }
  const comparisons = [
    ['AI-led vs v4', experiment.aiLedVsV4],
    ...(experiment.aiLedVsHybrid ? [['AI-led vs hybrid', experiment.aiLedVsHybrid]] : []),
    ...(experiment.aiLedVsModelArtsOnly ? [['AI-led vs ModelArts-only', experiment.aiLedVsModelArtsOnly]] : [])
  ];
  lines.push(
    '',
    '| Paired comparison | Median byte delta | Median SSIM delta | Median VMAF delta | Smaller/larger/equal |',
    '|---|---:|---:|---:|---:|---:|'
  );
  for (const [name, paired] of comparisons) {
    lines.push(`| ${name} | ${formatByteDelta(paired.medianCompressedBytes)} | ${signedMetricLabel(paired.medianSsimDelta)} | ${signedMetricLabel(paired.medianVmafDelta)} | ${paired.smallerCount}/${paired.largerCount}/${paired.equalSizeCount} |`);
  }
  if (experiment.negativeResults.length) {
    lines.push('', '### Decision failures', '');
    for (const result of experiment.negativeResults) lines.push(`- ${result.name}: ${result.error}`);
  }
  if (experiment.qualityFailures?.length) {
    lines.push('', '### Quality failures', '');
    for (const result of experiment.qualityFailures) {
      lines.push(`- ${result.name}: SSIM ${metricLabel(result.ssim)} (v4 ${metricLabel(result.v4Ssim)}), VMAF ${metricLabel(result.vmaf)} (v4 ${metricLabel(result.v4Vmaf)}), ${formatBytes(result.compressedBytes)} (v4 ${formatBytes(result.v4CompressedBytes)}).`);
    }
  }
  if (experiment.sizeRegressions?.length) {
    lines.push('', '### Size regressions', '');
    for (const result of experiment.sizeRegressions) lines.push(`- ${result.name}: ${formatByteDelta(result.byteDelta)} versus v4.`);
  }
  lines.push('', 'AI-led is an initial-decision mode, not a new compression algorithm. CPU/FFmpeg remains the executor; SSIM/VMAF remains an engineering verification loop. Report gains and regressions together.');
  return lines.join('\n');
}

function benchmarkSummaryMarkdown(report) {
  const arms = [
    ['Preset CRF 23', armSummary(report.results, 'baseline')],
    ['Fixed 700 kbps ABR', armSummary(report.results, 'fixedBitrate')],
    ['SmartPress v4', armSummary(report.results, 'smartpress')],
    ...(report.aiLedExperiment ? [['AI-led', armSummary(report.results, 'aiLed')]] : [])
  ];
  const lines = [
    '# SmartPress benchmark summary',
    '',
    `- Generated: ${report.generatedAt}`,
    `- Corpus: ${report.corpus.selection} (${report.corpus.split})`,
    `- Manifest: ${report.corpus.manifest}`,
    `- Unseen relative to development: ${report.corpus.unseenRelativeToDevelopment ? 'yes' : 'no'}`,
    `- Environment: ${report.environment.declaredExecutionEnvironment}; ${report.environment.platform}; ${report.environment.logicalCores} logical cores; ${report.environment.ffmpeg}`,
    `- Repetitions: ${report.methodology.repetitions}; timing statistic: ${report.methodology.timingStatistic}`,
    '',
    '| Strategy | Clips | Median bytes | Median size reduction | Median SSIM | Median VMAF | Quality pass rate | Refinement rate |',
    '|---|---:|---:|---:|---:|---:|---:|---:|'
  ];
  for (const [name, arm] of arms) {
    lines.push(`| ${name} | ${arm.sampleCount} | ${formatBytes(arm.medianCompressedBytes)} | ${arm.medianSizeReductionPercent === null ? 'N/A' : `${arm.medianSizeReductionPercent.toFixed(2)}%`} | ${metricLabel(arm.medianSsim)} | ${metricLabel(arm.medianVmaf)} | ${percent(arm.qualityPassRate)} | ${percent(arm.refinementRate)} |`);
  }
  lines.push(
    '',
    '| Paired comparison | Median byte delta | Median SSIM delta | Median VMAF delta | Smaller/larger/equal |',
    '|---|---:|---:|---:|---:|'
  );
  const pairedComparisons = [
    ['SmartPress vs preset', 'smartpressVsBaseline'],
    ['SmartPress vs fixed ABR', 'smartpressVsFixedBitrate'],
    ...(report.aiLedExperiment ? [['AI-led vs v4', 'aiLedVsV4']] : [])
  ];
  for (const [name, key] of pairedComparisons) {
    const paired = comparisonSummary(report.results, key);
    lines.push(`| ${name} | ${formatByteDelta(paired.medianCompressedBytes)} | ${signedMetricLabel(paired.medianSsimDelta)} | ${signedMetricLabel(paired.medianVmafDelta)} | ${paired.smallerCount}/${paired.sampleCount - paired.equalSizeCount - paired.smallerCount}/${paired.equalSizeCount} |`);
  }
  lines.push(
    '',
    `Exploratory two-sided exact sign tests on output size (ties excluded): ${pairedComparisons
      .map(([name, key]) => {
        const paired = comparisonSummary(report.results, key);
        return `${name} p=${paired.signTestPValue?.toFixed(4) ?? 'N/A'}`;
      })
      .join('; ')}. Not adjusted for multiple comparisons; assumes source-clip independence.`
  );
  lines.push(
    '',
    `> ${report.corpus.note}`,
    '',
    report.modelArtsExperiment
      ? `> ModelArts execution: ${report.modelArtsExperiment.execution}. ${report.modelArtsExperiment.warning}`
      : '> No ModelArts arm was run in this report.',
    '',
    ...(report.aiLedExperiment ? [
      `> AI-led execution: ${report.aiLedExperiment.execution}. ${report.aiLedExperiment.warning}`,
      `> AI-led decisions completed: ${report.aiLedExperiment.completedCount}/${report.aiLedExperiment.attemptedCount}; failure rate: ${percent(report.aiLedExperiment.failureRate)}.`
    ] : []),
    ''
  );
  if (report.corpus.selection === 'holdout') {
    lines.push('## Sources and licences', '');
    for (const result of report.results) {
      const provenance = result.provenance || {};
      lines.push(`- [${result.name}](${result.source || '#'}) — ${result.license || 'license not recorded'}${provenance.licenseUrl ? ` ([license](${provenance.licenseUrl}))` : ''}${provenance.attribution ? `; attribution: ${provenance.attribution}` : ''}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

function markdownTable(results) {
  const lines = [
    `| 素材 | 内容画像 | 默认 CRF 23 | 固定 700 kbps | v4 AI 推荐 |${includeModelArts ? ' v4＋ModelArts | ModelArts-only |' : ''} AI 分析 ms |`,
    includeModelArts ? '|---|---|---|---|---|---|---|---|' : '|---|---|---|---|---|---|'
  ];
  for (const result of results) {
    const semantic = includeModelArts ? ` | ${parameterLabel(result, 'hybrid')} | ${parameterLabel(result, 'modelArtsOnly')}` : '';
    lines.push(`| ${result.name}${result.synthetic ? '（合成）' : ''} | ${result.scenario} | ${parameterLabel(result, 'baseline')} | ${parameterLabel(result, 'fixedBitrate')} | ${parameterLabel(result, 'smartpress')}${semantic} | ${result.smartpress.analysisMs.toFixed(1)}${includeModelArts ? `／${result.hybrid.analysisMs.toFixed(1)}／${result.modelArtsOnly.analysisMs.toFixed(1)}` : ''} |`);
  }

  lines.push(
    '',
    '| 素材 | 默认：大小／SSIM／VMAF | 固定码率：大小／SSIM／VMAF | AI：大小／SSIM／VMAF | AI vs 固定码率 |',
    '|---|---|---|---|---|'
  );
  for (const result of results) {
    const fixed = result.fixedBitrate;
    const ai = result.smartpress;
    const delta = result.smartpressVsFixedBitrate;
    lines.push(`| ${result.name} | ${formatBytes(result.baseline.compressedSize)}／${metricLabel(result.baseline.ssim)}／${metricLabel(result.baseline.vmaf)} | ${formatBytes(fixed.compressedSize)}／${metricLabel(fixed.ssim)}／${metricLabel(fixed.vmaf)} | ${formatBytes(ai.compressedSize)}／${metricLabel(ai.ssim)}／${metricLabel(ai.vmaf)} | ${formatByteDelta(delta.compressedBytes)}；SSIM ${signedMetricLabel(delta.ssim)}；VMAF ${signedMetricLabel(delta.vmaf)} |`);
  }

  lines.push(
    '',
    '| 素材 | 默认编码 ms | 固定码率编码 ms | AI 编码 ms | AI 分析＋编码 ms |',
    '|---|---:|---:|---:|---:|'
  );
  for (const result of results) {
    lines.push(`| ${result.name} | ${result.baseline.encodingMs.toFixed(1)} | ${result.fixedBitrate.encodingMs.toFixed(1)} | ${result.smartpress.encodingMs.toFixed(1)} | ${result.smartpress.analysisPlusEncodingMs.toFixed(1)} |`);
  }
  if (includeModelArts) {
    lines.push(
      '',
      '| 素材 | v4：大小／SSIM／VMAF | v4＋ModelArts：大小／SSIM／VMAF | ModelArts-only：大小／SSIM／VMAF | Hybrid vs v4 | ModelArts-only vs v4 |',
      '|---|---|---|---|---|---|'
    );
    for (const result of results) {
      const v4 = result.smartpress;
      const hybrid = result.hybrid;
      const semantic = result.modelArtsOnly;
      const hybridDelta = result.hybridVsSmartpress;
      const semanticDelta = result.modelArtsOnlyVsSmartpress;
      lines.push(`| ${result.name} | ${formatBytes(v4.compressedSize)}／${metricLabel(v4.ssim)}／${metricLabel(v4.vmaf)} | ${formatBytes(hybrid.compressedSize)}／${metricLabel(hybrid.ssim)}／${metricLabel(hybrid.vmaf)} | ${formatBytes(semantic.compressedSize)}／${metricLabel(semantic.ssim)}／${metricLabel(semantic.vmaf)} | ${formatByteDelta(hybridDelta.compressedBytes)}；SSIM ${signedMetricLabel(hybridDelta.ssim)}；VMAF ${signedMetricLabel(hybridDelta.vmaf)} | ${formatByteDelta(semanticDelta.compressedBytes)}；SSIM ${signedMetricLabel(semanticDelta.ssim)}；VMAF ${signedMetricLabel(semanticDelta.vmaf)} |`);
    }
    lines.push(
      '',
      '| 素材 | ModelArts 语义 | 模型置信度 | 帧一致度 | Hybrid 对齐 | v4 分析 ms | Hybrid 分析 ms | ModelArts-only 分析 ms | v4 编码 ms | Hybrid 编码 ms | ModelArts-only 编码 ms |',
      '|---|---|---:|---:|---|---:|---:|---:|---:|---:|---:|'
    );
    for (const result of results) {
      const hybrid = result.hybrid;
      const semantic = result.modelArtsOnly;
      lines.push(`| ${result.name} | ${semantic.semanticLabel} | ${(semantic.semanticConfidence * 100).toFixed(1)}% | ${(semantic.frameAgreement * 100).toFixed(0)}% | ${hybrid.semanticAlignment} | ${result.smartpress.analysisMs.toFixed(1)} | ${hybrid.analysisMs.toFixed(1)} | ${semantic.analysisMs.toFixed(1)} | ${result.smartpress.encodingMs.toFixed(1)} | ${hybrid.encodingMs.toFixed(1)} | ${semantic.encodingMs.toFixed(1)} |`);
    }
  }
  if (includeAiLed) {
    lines.push(
      '',
      '| 素材 | AI-led 决策 | v4：大小／SSIM／VMAF | AI-led：大小／SSIM／VMAF | AI-led vs v4 | AI-led 分析＋编码 ms |',
      '|---|---|---|---|---|---:|'
    );
    for (const result of results) {
      const arm = result.aiLed;
      if (arm?.status !== 'completed') {
        lines.push(`| ${result.name} | 失败：${arm?.error || 'unknown error'} | ${formatBytes(result.smartpress.compressedSize)}／${metricLabel(result.smartpress.ssim)}／${metricLabel(result.smartpress.vmaf)} | N/A | N/A | N/A |`);
        continue;
      }
      const delta = result.aiLedVsV4;
      const parameters = arm.qualityLoop.adjusted
        ? `CRF ${arm.initialParameters.crf}→${arm.parameters.crf}/${arm.parameters.preset}`
        : `CRF ${arm.parameters.crf}/${arm.parameters.preset}`;
      lines.push(`| ${result.name} | ${parameters} | ${formatBytes(result.smartpress.compressedSize)}／${metricLabel(result.smartpress.ssim)}／${metricLabel(result.smartpress.vmaf)} | ${formatBytes(arm.compressedSize)}／${metricLabel(arm.ssim)}／${metricLabel(arm.vmaf)} | ${formatByteDelta(delta.compressedBytes)}；SSIM ${signedMetricLabel(delta.ssim)}；VMAF ${signedMetricLabel(delta.vmaf)} | ${arm.analysisPlusEncodingMs.toFixed(1)} |`);
    }
  }
  return lines.join('\n');
}

try {
  let videoInputs;
  let realManifest = [];
  if (corpusSelection === 'holdout') {
    realManifest = JSON.parse(await readFile(corpusManifestPath, 'utf8'));
    const holdoutItems = realManifest.filter((item) => (item.split || 'holdout') === 'holdout');
    if (!holdoutItems.length) throw new Error('Holdout manifest 中没有 split=holdout 素材。');
    const developmentManifestPath = path.join(root, 'data/benchmark/real-manifest.json');
    let developmentSources = new Set();
    let developmentClipIds = new Set();
    try {
      const developmentManifest = JSON.parse(await readFile(developmentManifestPath, 'utf8'));
      if (!Array.isArray(developmentManifest)) throw new Error('Development manifest 必须是数组。');
      developmentSources = new Set(developmentManifest.map((item) => item.source).filter(Boolean));
      developmentClipIds = new Set(developmentManifest.map((item) => item.sourceClipId).filter(Boolean));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const sourceIds = new Set();
    for (const item of holdoutItems) {
      if (!item.sourceClipId || !item.sourceProvider || !item.source || !item.license || !item.attribution) {
        throw new Error(`Holdout 素材缺少来源或署名资料：${item.name || item.input}`);
      }
      if (item.evaluationAllowed !== true || item.redistributionOfDerivedClipsAllowed !== true || !item.licenseUrl || !item.licenseEvidence) {
        throw new Error(`Holdout 素材缺少评测授权证据：${item.sourceClipId}`);
      }
      if (sourceIds.has(item.sourceClipId)) throw new Error(`Holdout manifest 有重复 sourceClipId：${item.sourceClipId}`);
      if (developmentClipIds.has(item.sourceClipId) || developmentSources.has(item.source)) {
        throw new Error(`Holdout 素材与 development 来源重叠：${item.sourceClipId}`);
      }
      sourceIds.add(item.sourceClipId);
    }
    videoInputs = holdoutItems.map((item) => ({
      ...item,
      input: path.join(root, item.input),
      synthetic: false,
      provenance: {
        sourceClipId: item.sourceClipId,
        sourceProvider: item.sourceProvider || null,
        sourcePage: item.source || null,
        license: item.license || null,
        licenseUrl: item.licenseUrl || null,
        licenseEvidence: item.licenseEvidence || null,
        attribution: item.attribution || null,
        evaluationAllowed: item.evaluationAllowed === true,
        redistributionOfDerivedClipsAllowed: item.redistributionOfDerivedClipsAllowed === true,
        split: 'holdout',
        transformedForBenchmark: Boolean(item.transformation),
        transformation: item.transformation || null
      }
    }));
  } else {
    videoInputs = [
      { name: '人物访谈／课程', input: path.join(root, 'data/uploads/d41dc12e-e2ae-4318-bf03-b5752d185c92.mp4'), synthetic: false },
      { name: '文字／锐利边缘投影片', input: await generateVideo('text-slides', "nullsrc=s=640x360:r=24:d=6,geq=lum='if(lt(mod(X,40),3)+lt(mod(Y,48),3),255,16)':cb=128:cr=128"), synthetic: true },
      { name: '高动态运动／预告', input: await generateVideo('high-motion', "nullsrc=s=640x360:r=24:d=6,geq=lum='if(lt(mod(X+T*137,80),40),255,16)':cb=128:cr=128"), synthetic: true },
      { name: '暗光夜景颗粒', input: await generateVideo('low-light', 'color=c=0x080808:s=640x360:r=24:d=6,noise=alls=24:allf=t+u'), synthetic: true },
      {
        name: '高细节自然风景',
        input: path.join(root, 'data/benchmark/flower.mp4'),
        synthetic: false,
        source: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
        license: 'CC0'
      }
    ];

    try {
      realManifest = JSON.parse(await readFile(corpusManifestPath, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    videoInputs.push(...realManifest.map((item) => ({
      ...item,
      input: path.join(root, item.input),
      synthetic: false
    })));
  }

  const results = [];
  for (const item of videoInputs.slice(0, clipLimit)) {
    results.push(await benchmarkVideo(item.name, item.input, item.synthetic, item.source, item.license, item.category, item.provenance));
  }

  const { stdout: ffmpegVersion } = await execFileAsync('ffmpeg', ['-version']);
  const aiLedTokenUsage = results
    .map((result) => result.aiLed?.usage)
    .filter(Boolean)
    .reduce((totals, usage) => ({
      promptTokens: totals.promptTokens + Number(usage.prompt_tokens || 0),
      completionTokens: totals.completionTokens + Number(usage.completion_tokens || 0),
      totalTokens: totals.totalTokens + Number(usage.total_tokens || 0)
    }), { promptTokens: 0, completionTokens: 0, totalTokens: 0 });
  const aiLedQualityFailures = results
    .filter((result) => result.aiLed?.status === 'completed' && (
      !Number.isFinite(result.aiLed.ssim)
      || result.aiLed.ssim < QUALITY_TARGETS.balanced.ssim
      || (Number.isFinite(result.aiLed.vmaf) && result.aiLed.vmaf < QUALITY_TARGETS.balanced.vmaf)
    ))
    .map((result) => ({
      name: result.name,
      input: result.input,
      ssim: result.aiLed.ssim,
      vmaf: result.aiLed.vmaf,
      v4Ssim: result.smartpress.ssim,
      v4Vmaf: result.smartpress.vmaf,
      compressedBytes: result.aiLed.compressedSize,
      v4CompressedBytes: result.smartpress.compressedSize
    }));
  const aiLedSizeRegressions = results
    .filter((result) => result.aiLedVsV4?.compressedBytes > 0)
    .map((result) => ({
      name: result.name,
      input: result.input,
      byteDelta: result.aiLedVsV4.compressedBytes,
      aiLedBytes: result.aiLed.compressedSize,
      v4Bytes: result.smartpress.compressedSize
    }));
  const report = {
    generatedAt: new Date().toISOString(),
    environment: {
      node: process.version,
      ffmpeg: ffmpegVersion.split('\n')[0],
      platform: `${os.platform()} ${os.arch()}`,
      declaredExecutionEnvironment: process.env.SMARTPRESS_BENCHMARK_ENV || 'local-unverified',
      cpuModel: os.cpus()[0]?.model || null,
      logicalCores: os.cpus().length,
      totalMemoryBytes: os.totalmem(),
      cloudEvidence: process.env.SMARTPRESS_BENCHMARK_ENV === 'huawei-ecs'
        ? {
            provider: 'Huawei ECS',
            verification: 'user-declared runtime; attach console or metadata evidence separately',
            instanceId: process.env.SMARTPRESS_ECS_INSTANCE_ID || null,
            region: process.env.SMARTPRESS_ECS_REGION || null
          }
        : null
    },
    corpus: {
      selection: corpusSelection,
      split: corpusSelection,
      manifest: path.relative(root, corpusManifestPath),
      unseenRelativeToDevelopment: corpusSelection === 'holdout',
      sourceClipLevelSeparation: corpusSelection === 'holdout',
      separationVerification: corpusSelection === 'holdout'
        ? 'Manifest source URLs and sourceClipId values are disjoint from the development manifest; perceptual duplicate detection is not claimed.'
        : null,
      note: corpusSelection === 'holdout'
        ? 'Dedicated holdout corpus only. No development, synthetic, or mock clips are mixed into these results. Media transformations and source licences are recorded per clip.'
        : 'Development corpus; includes synthetic stress tests and user-provided media. Not unseen-test evidence.'
    },
    methodology: {
      goal: 'balanced',
      resolution: 'original',
      repetitions,
      timingStatistic: 'median',
      smartpressTiming: 'median encoding time per pass; pass medians are summed when a refinement occurs',
      strategies: {
        preset: 'libx264 CRF 23, preset medium; AAC 128 kbps; yuv420p; faststart',
        fixedBitrate: 'libx264 700 kbps ABR, maxrate 700 kbps, bufsize 1400 kbps, preset medium; AAC 128 kbps; yuv420p; faststart',
        smartpress: 'uniform full-duration sampling + content-feature profiles + scene segmentation + feature-policy tuning (smartpress-content-policy-v4); one automatic CRF refinement when SSIM/VMAF targets are missed',
        hybrid: includeModelArts
          ? 'v4 measured content features select base parameters; the same ModelArts inference used by ModelArts-only applies a confidence- and agreement-weighted conservative refinement; conflicting or low-confidence semantics cannot override v4; one automatic CRF refinement when SSIM/VMAF targets are missed'
          : null,
        modelArtsOnly: includeModelArts
          ? 'Huawei ModelArts semantic classification of resized JPEG frames + semantic schema v2 label priors + rule-based parameter mapping; no v4 visual features; explicit failure without fallback; one automatic CRF refinement when SSIM/VMAF targets are missed'
          : null,
        aiLed: includeAiLed
          ? mockAiLed
            ? 'Deterministic local mock VLM proposes bounded codec/CRF/preset/audio decisions; schema and range validation plus the same CPU encoding and SSIM/VMAF refinement are exercised. Pipeline validation only; not real AI evidence.'
            : 'External multimodal VLM proposes bounded codec/CRF/preset/audio decisions; schema, enum, range, audio and encoder availability checks are mandatory; CPU/FFmpeg executes only validated values; one automatic CRF refinement uses the same SSIM/VMAF targets.'
          : null
      },
      sampleComposition: {
        total: results.length,
        provided: corpusSelection === 'development' ? results.filter((result) => !result.synthetic && !result.source).length : 0,
        publicDomain: results.filter((result) => /CC0|Public Domain/i.test(result.license || '')).length,
        licensedReal: results.filter((result) => !result.synthetic && result.license).length,
        synthetic: results.filter((result) => result.synthetic).length,
        realManifest: realManifest.length,
        manifestPath: path.relative(root, corpusManifestPath),
        note: corpusSelection === 'holdout'
          ? 'All clips are from the dedicated holdout manifest; source-clip IDs are unique and source licences are retained.'
          : 'The interview is user-provided; the flower clip is CC0; licensed real-world clips are sourced from the manifest; synthetic stress tests are explicitly labeled.'
      },
      architecture: {
        ai: {
          implementation: 'smartpress-content-policy-v4',
          responsibilities: ['uniformly sample visual features across the full duration', 'segment contrasting content profiles', 'select compression parameters from measured features', 'generate human-readable reasons', 'request one quality-driven refinement'],
          modelArtsOnly: includeModelArts ? {
            implementation: mockModelArts ? 'local mock image classifier + smartpress-modelarts-only-v2' : 'Huawei ModelArts image classification + smartpress-modelarts-only-v2',
            modelId: mockModelArts ? 'local-mock-classifier' : modelArtsConfig.modelId,
            serviceId: modelArtsConfig.serviceId,
            sampleFramesPerVideo: modelArtsSampleFrames,
            semanticSchemaVersion: '2.0',
            responsibilities: ['classify uniformly sampled JPEG frames', 'aggregate semantic scores and frame agreement', 'attach multi-label risk attributes with explicit provenance', 'select compression parameters without v4 features']
          } : null,
          hybrid: includeModelArts ? {
            implementation: mockModelArts ? 'local mock image classifier + smartpress-content-policy-v4 + smartpress-v4-modelarts-v2' : 'Huawei ModelArts image classification + smartpress-content-policy-v4 + smartpress-v4-modelarts-v2',
            modelId: mockModelArts ? 'local-mock-classifier' : modelArtsConfig.modelId,
            serviceId: modelArtsConfig.serviceId,
            sampleFramesPerVideo: modelArtsSampleFrames,
            sharedInferenceWithModelArtsOnly: true,
            responsibilities: ['retain v4 feature profiles and scene segmentation', 'reuse the ModelArts-only inference result', 'apply only conservative semantic CRF or image-quality refinement']
          } : null,
          aiLed: includeAiLed ? {
            implementation: mockAiLed ? 'deterministic local mock VLM + smartpress-ai-led-v1' : `${externalVlmConfig.providerLabel} + smartpress-ai-led-v1`,
            provider: mockAiLed ? 'local-mock-ai-led' : externalVlmConfig.provider,
            modelId: mockAiLed ? 'local-mock-ai-led-v1' : externalVlmConfig.model,
            sampleFramesPerVideo: mockAiLed ? 3 : externalVlmConfig.sampleCount,
            decisionSchemaVersion: '1.0',
            numericAuthority: 'external-vlm-constrained',
            responsibilities: ['observe semantic content and compression risks', 'propose bounded codec, CRF, preset and audio settings', 'emit rationale and visual evidence', 'record invalid decisions as negative results instead of hiding failures']
          } : null
        },
        cpu: {
          implementation: 'FFmpeg libx264/libx265/available AV1 encoder + AAC',
          responsibilities: ['encode video and audio', 'apply resolution and pixel-format settings', 'write faststart MP4', 'execute the optional refinement pass', 'calculate post-compression SSIM/VMAF']
        }
      },
      qualityMetrics: ['SSIM', 'VMAF'],
      timingScope: 'analysis plus recommendation and encoding; quality verification excluded'
    },
    results,
    ...(includeModelArts ? {
      modelArtsExperiment: {
        execution: mockModelArts ? 'local-mock pipeline validation; not a Huawei ModelArts experiment' : 'Huawei ModelArts real-time inference',
        corpus: corpusSelection === 'holdout' ? 'dedicated unseen holdout corpus; source-clip-level separation from development' : 'development corpus only; not final unseen-test evidence',
        warning: mockModelArts
          ? 'Semantic predictions are deterministic local mocks for pipeline validation. These results must not be presented as evidence of real ModelArts accuracy or effectiveness.'
          : corpusSelection === 'holdout'
            ? 'Real ModelArts inference on the dedicated holdout corpus. Verify that no source clip was used for v4 or ModelArts development before presenting this as unseen generalization evidence.'
            : 'The same corpus informed v4 development. ModelArts training and evaluation must also respect source-clip-level splits; do not present these numbers as final generalization.',
        v4: armSummary(results, 'smartpress'),
        hybrid: armSummary(results, 'hybrid'),
        modelArtsOnly: armSummary(results, 'modelArtsOnly'),
        hybridVsV4: comparisonSummary(results, 'hybridVsSmartpress'),
        modelArtsOnlyVsV4: comparisonSummary(results, 'modelArtsOnlyVsSmartpress'),
        hybridVsModelArtsOnly: comparisonSummary(results, 'hybridVsModelArtsOnly'),
        semanticClassification: classificationSummary(results)
      }
    } : {}),
    ...(includeAiLed ? {
      aiLedExperiment: {
        execution: mockAiLed ? 'local-mock pipeline validation; not a real VLM experiment' : `${externalVlmConfig.providerLabel} real-time inference`,
        provider: mockAiLed ? 'local-mock-ai-led' : externalVlmConfig.provider,
        modelId: mockAiLed ? 'local-mock-ai-led-v1' : externalVlmConfig.model,
        corpus: corpusSelection === 'holdout' ? 'dedicated unseen holdout corpus; source-clip-level separation from development' : 'development corpus only; not final unseen-test evidence',
        warning: mockAiLed
          ? 'Deterministic local mock decisions validate pipeline behavior only. These numbers must not be presented as real AI effectiveness evidence.'
          : 'Real VLM decisions on the selected corpus. Report invalid decisions, latency, cost evidence, and negative outcomes alongside quality gains.',
        attemptedCount: results.filter((result) => result.aiLed).length,
        completedCount: results.filter((result) => result.aiLed?.status === 'completed').length,
        failureRate: results.length
          ? rounded(results.filter((result) => result.aiLed?.status === 'failed').length / results.length, 6)
          : null,
        tokenUsage: aiLedTokenUsage,
        v4: armSummary(results, 'smartpress'),
        aiLed: armSummary(results, 'aiLed'),
        aiLedVsV4: comparisonSummary(results, 'aiLedVsV4'),
        ...(includeModelArts ? {
          hybrid: armSummary(results, 'hybrid'),
          modelArtsOnly: armSummary(results, 'modelArtsOnly'),
          aiLedVsHybrid: comparisonSummary(results, 'aiLedVsHybrid'),
          aiLedVsModelArtsOnly: comparisonSummary(results, 'aiLedVsModelArtsOnly')
        } : {}),
        negativeResults: results.filter((result) => result.aiLed?.status === 'failed').map((result) => ({
          name: result.name,
          input: result.input,
          error: result.aiLed.error
        })),
        qualityFailures: aiLedQualityFailures,
        sizeRegressions: aiLedSizeRegressions,
        semanticClassification: aiLedClassificationSummary(results)
      }
    } : {})
  };

  const modelArtsSuffix = mockModelArts ? '-modelarts-mock' : includeModelArts ? '-modelarts' : '';
  const aiLedSuffix = includeAiLed ? '-ai-led' : '';
  const reportPath = optionValue('output')
    ? path.resolve(root, optionValue('output'))
    : path.join(root, corpusSelection === 'holdout'
      ? `data/benchmark-holdout${modelArtsSuffix}${aiLedSuffix}.json`
      : `data/benchmark-results${modelArtsSuffix}${aiLedSuffix}.json`);
  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  const summary = benchmarkSummaryMarkdown(report);
  const details = markdownTable(results);
  const semanticSummary = report.modelArtsExperiment ? experimentSummaryMarkdown(report.modelArtsExperiment) : '';
  const aiLedSummary = report.aiLedExperiment ? aiLedSummaryMarkdown(report.aiLedExperiment) : '';
  const markdown = [summary, details, semanticSummary, aiLedSummary].filter(Boolean).join('\n');
  const markdownPath = optionValue('markdown')
    ? path.resolve(root, optionValue('markdown'))
    : path.join(root, corpusSelection === 'holdout'
      ? `data/benchmark-holdout${modelArtsSuffix}${aiLedSuffix}-summary.md`
      : `data/benchmark-summary${modelArtsSuffix}${aiLedSuffix}.md`);
  await mkdir(path.dirname(markdownPath), { recursive: true });
  await writeFile(markdownPath, `${markdown}\n`);
  console.log(markdown);
  console.log(`\nReport: ${path.relative(root, reportPath)}`);
  console.log(`Markdown: ${path.relative(root, markdownPath)}`);
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}

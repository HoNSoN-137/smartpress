import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();

function optionValue(name, fallback = null) {
  const prefix = `--${name}=`;
  const argument = process.argv.find((value) => value.startsWith(prefix));
  return argument ? argument.slice(prefix.length) : fallback;
}

function rounded(value, digits = 6) {
  if (!Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function mean(values) {
  const valid = values.filter(Number.isFinite);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
}

function sampleStdDev(values) {
  const valid = values.filter(Number.isFinite);
  if (valid.length < 2) return null;
  const average = mean(valid);
  return Math.sqrt(valid.reduce((sum, value) => sum + (value - average) ** 2, 0) / (valid.length - 1));
}

function stats(values, digits = 6) {
  const valid = values.filter(Number.isFinite);
  const center = median(valid);
  return {
    count: valid.length,
    values,
    median: rounded(center, digits),
    mean: rounded(mean(valid), digits),
    min: valid.length ? rounded(Math.min(...valid), digits) : null,
    max: valid.length ? rounded(Math.max(...valid), digits) : null,
    range: valid.length ? rounded(Math.max(...valid) - Math.min(...valid), digits) : null,
    sampleStdDev: rounded(sampleStdDev(valid), digits)
  };
}

function qualityPass(arm, target = { ssim: 0.97, vmaf: 90 }) {
  return Number.isFinite(arm?.ssim)
    && arm.ssim >= target.ssim
    && (!Number.isFinite(arm?.vmaf) || arm.vmaf >= target.vmaf);
}

function armSummary(results, key) {
  const arms = results.map((result) => result[key]).filter(Boolean);
  return {
    sampleCount: arms.length,
    medianCompressedBytes: arms.length ? median(arms.map((arm) => arm.compressedSize)) : null,
    medianSizeReductionPercent: arms.length ? rounded(median(arms.map((arm) => arm.sizeReductionPercent))) : null,
    medianSsim: arms.length ? rounded(median(arms.map((arm) => arm.ssim).filter(Number.isFinite)), 6) : null,
    medianVmaf: arms.length ? rounded(median(arms.map((arm) => arm.vmaf).filter(Number.isFinite)), 6) : null,
    qualityPassRate: arms.length ? rounded(arms.filter((arm) => qualityPass(arm)).length / arms.length, 6) : null,
    refinementRate: arms.length ? rounded(arms.filter((arm) => arm.qualityLoop?.adjusted).length / arms.length, 6) : null,
    medianAnalysisMs: arms.length ? rounded(median(arms.map((arm) => arm.analysisMs)), 1) : null,
    medianEncodingMs: arms.length ? rounded(median(arms.map((arm) => arm.encodingMs)), 1) : null
  };
}

function comparisonSummary(results, key, includeSignTest = true) {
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
    ...(includeSignTest ? {
      signTestN,
      signTestPValue: signTestN ? rounded(Math.min(1, 2 * tailProbability), 6) : null
    } : {}),
    higherSsimCount: ssimDeltas.filter((delta) => delta > 0).length,
    equalSsimCount: ssimDeltas.filter((delta) => delta === 0).length,
    lowerSsimCount: ssimDeltas.filter((delta) => delta < 0).length,
    higherVmafCount: vmafDeltas.filter((delta) => delta > 0).length,
    equalVmafCount: vmafDeltas.filter((delta) => delta === 0).length,
    lowerVmafCount: vmafDeltas.filter((delta) => delta < 0).length
  };
}

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function clipMap(report) {
  return new Map(report.results.map((result) => [result.name, result]));
}

function clipStability(reports) {
  const maps = reports.map(clipMap);
  const names = [...maps[0].keys()];
  const arms = {};
  for (const key of ['baseline', 'fixedBitrate', 'smartpress', 'hybrid', 'modelArtsOnly']) {
    const perClip = names.map((name) => {
      const entries = maps.map((map) => map.get(name)?.[key]).filter(Boolean);
      const sizes = entries.map((entry) => entry.compressedSize);
      const encodingMs = entries.map((entry) => entry.encodingMs);
      const ssim = entries.map((entry) => entry.ssim);
      const vmaf = entries.map((entry) => entry.vmaf);
      const parameters = entries.map((entry) => entry.parameters);
      const identicalOutput = sizes.every((value) => value === sizes[0])
        && ssim.every((value) => value === ssim[0])
        && vmaf.every((value) => value === vmaf[0])
        && parameters.every((value) => sameJson(value, parameters[0]));
      return {
        name,
        identicalOutput,
        identicalCompressedBytes: sizes.every((value) => value === sizes[0]),
        identicalParameters: parameters.every((value) => sameJson(value, parameters[0])),
        identicalSsim: ssim.every((value) => value === ssim[0]),
        identicalVmaf: vmaf.every((value) => value === vmaf[0]),
        compressedBytesRange: Math.max(...sizes) - Math.min(...sizes),
        encodingMsRange: Math.max(...encodingMs) - Math.min(...encodingMs)
      };
    });
    arms[key] = {
      clipCount: perClip.length,
      identicalOutputAcrossRunsCount: perClip.filter((clip) => clip.identicalOutput).length,
      identicalCompressedBytesAcrossRunsCount: perClip.filter((clip) => clip.identicalCompressedBytes).length,
      identicalParametersAcrossRunsCount: perClip.filter((clip) => clip.identicalParameters).length,
      identicalSsimAcrossRunsCount: perClip.filter((clip) => clip.identicalSsim).length,
      identicalVmafAcrossRunsCount: perClip.filter((clip) => clip.identicalVmaf).length,
      maxCompressedBytesRange: Math.max(...perClip.map((clip) => clip.compressedBytesRange)),
      maxEncodingMsRange: rounded(Math.max(...perClip.map((clip) => clip.encodingMsRange)), 1),
      medianEncodingMsRange: rounded(median(perClip.map((clip) => clip.encodingMsRange)), 1),
      clipsWithOutputChanges: perClip.filter((clip) => !clip.identicalOutput)
    };
  }

  const semanticClips = names.map((name) => {
    const entries = maps.map((map) => map.get(name)?.hybrid).filter(Boolean);
    const labels = entries.map((entry) => entry.semanticLabel);
    const confidences = entries.map((entry) => entry.semanticConfidence);
    const agreements = entries.map((entry) => entry.frameAgreement);
    return {
      name,
      labels,
      identicalLabel: labels.every((value) => value === labels[0]),
      confidenceRange: Math.max(...confidences) - Math.min(...confidences),
      frameAgreementRange: Math.max(...agreements) - Math.min(...agreements)
    };
  });

  return {
    arms,
    semantic: {
      clipCount: semanticClips.length,
      identicalLabelAcrossRunsCount: semanticClips.filter((clip) => clip.identicalLabel).length,
      maxConfidenceRange: rounded(Math.max(...semanticClips.map((clip) => clip.confidenceRange)), 8),
      maxFrameAgreementRange: rounded(Math.max(...semanticClips.map((clip) => clip.frameAgreementRange)), 8),
      labelChanges: semanticClips.filter((clip) => !clip.identicalLabel)
    }
  };
}

function pooledSemanticClassification(reports) {
  const observations = reports.flatMap((report) => report.results)
    .filter((result) => result.category && result.modelArtsOnly?.semanticLabel);
  const labels = ['city_motion', 'crowd_motion', 'high_motion', 'low_light', 'nature_detail', 'portrait', 'text_screen'];
  const perLabel = {};
  let correct = 0;
  for (const label of labels) {
    const truePositive = observations.filter((result) => result.category === label && result.modelArtsOnly.semanticLabel === label).length;
    const falsePositive = observations.filter((result) => result.category !== label && result.modelArtsOnly.semanticLabel === label).length;
    const falseNegative = observations.filter((result) => result.category === label && result.modelArtsOnly.semanticLabel !== label).length;
    const precision = truePositive + falsePositive ? truePositive / (truePositive + falsePositive) : 0;
    const recall = truePositive + falseNegative ? truePositive / (truePositive + falseNegative) : 0;
    const f1 = precision + recall ? 2 * precision * recall / (precision + recall) : 0;
    perLabel[label] = {
      precision: rounded(precision, 6),
      recall: rounded(recall, 6),
      f1: rounded(f1, 6),
      support: truePositive + falseNegative
    };
    if (truePositive) correct += truePositive;
  }
  return {
    sampleCount: observations.length,
    accuracy: observations.length ? rounded(correct / observations.length, 6) : null,
    macroF1: rounded(labels.reduce((sum, label) => sum + perLabel[label].f1, 0) / labels.length, 6),
    perLabel,
    note: 'Pooled clip-run observations are descriptive only; the same source clips repeat across runs and are not independent.'
  };
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function formatBytes(value) {
  if (!Number.isFinite(value)) return 'N/A';
  const units = ['B', 'KB', 'MB', 'GB'];
  let amount = value;
  let unit = 0;
  while (Math.abs(amount) >= 1024 && unit < units.length - 1) {
    amount /= 1024;
    unit += 1;
  }
  return `${amount.toFixed(amount >= 100 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function formatSignedBytes(value) {
  if (!Number.isFinite(value)) return 'N/A';
  if (value === 0) return '0 B';
  return `${value > 0 ? '+' : ''}${formatBytes(value)}`;
}

function formatKiB(value) {
  return Number.isFinite(value) ? `${(value / 1024).toFixed(1)} KB` : 'N/A';
}

function formatSignedKiB(value) {
  if (!Number.isFinite(value)) return 'N/A';
  if (value === 0) return '0 B';
  return `${value > 0 ? '+' : ''}${formatKiB(Math.abs(value))}`;
}

function formatNumber(value, digits = 4) {
  return Number.isFinite(value) ? value.toFixed(digits) : 'N/A';
}

function formatPercent(value) {
  return Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : 'N/A';
}

function rangeText(summary, formatter = (value) => String(value)) {
  if (!summary || summary.count === 0) return 'N/A';
  if (summary.min === summary.max) return formatter(summary.median);
  return `${formatter(summary.median)}（${formatter(summary.min)}–${formatter(summary.max)}）`;
}

const runCount = Math.max(1, Number(optionValue('runs', '3')) || 3);
const inputPattern = optionValue('pattern', 'data/benchmark-results-modelarts-v5-run{run}.json');
const outputPath = path.resolve(root, optionValue('output', 'data/benchmark-results-modelarts-v5-repeated.json'));
const markdownPath = path.resolve(root, optionValue('markdown', 'data/benchmark-summary-modelarts-v5-repeated.md'));
const historicalPath = path.resolve(root, optionValue('historical', 'data/benchmark-results-modelarts.json'));

const sourceReports = [];
const reports = [];
for (let run = 1; run <= runCount; run += 1) {
  const relativePath = inputPattern.replace('{run}', String(run));
  const absolutePath = path.resolve(root, relativePath);
  const buffer = await readFile(absolutePath);
  const report = JSON.parse(buffer.toString('utf8'));
  reports.push(report);
  sourceReports.push({ run, path: relativePath, bytes: buffer.length, sha256: sha256(buffer) });
}

const armKeys = ['baseline', 'fixedBitrate', 'smartpress', 'hybrid', 'modelArtsOnly'];
const armNames = {
  baseline: 'Preset CRF 23',
  fixedBitrate: 'Fixed 700 kbps ABR',
  smartpress: 'SmartPress v4',
  hybrid: 'v4＋ModelArts',
  modelArtsOnly: 'ModelArts-only'
};
const primaryArmKeys = ['smartpress', 'hybrid', 'modelArtsOnly'];
const comparisonKeys = ['hybridVsSmartpress', 'modelArtsOnlyVsSmartpress', 'hybridVsModelArtsOnly'];
const comparisonNames = {
  hybridVsSmartpress: 'Hybrid vs v4',
  modelArtsOnlyVsSmartpress: 'ModelArts-only vs v4',
  hybridVsModelArtsOnly: 'Hybrid vs ModelArts-only'
};

const perRun = reports.map((report, index) => ({
  run: index + 1,
  generatedAt: report.generatedAt,
  corpus: report.corpus,
  repetitions: report.methodology.repetitions,
  clipCount: report.results.length,
  arms: Object.fromEntries(armKeys.map((key) => [key, armSummary(report.results, key)])),
  comparisons: Object.fromEntries(comparisonKeys.map((key) => [key, comparisonSummary(report.results, key)])),
  semanticClassification: report.modelArtsExperiment.semanticClassification
}));

const acrossRuns = {
  arms: Object.fromEntries(armKeys.map((key) => [key, {
    sampleCountPerRun: stats(perRun.map((run) => run.arms[key].sampleCount), 0),
    medianCompressedBytes: stats(perRun.map((run) => run.arms[key].medianCompressedBytes), 1),
    medianSizeReductionPercent: stats(perRun.map((run) => run.arms[key].medianSizeReductionPercent), 4),
    medianSsim: stats(perRun.map((run) => run.arms[key].medianSsim), 8),
    medianVmaf: stats(perRun.map((run) => run.arms[key].medianVmaf), 6),
    qualityPassRate: stats(perRun.map((run) => run.arms[key].qualityPassRate), 6),
    refinementRate: stats(perRun.map((run) => run.arms[key].refinementRate), 6),
    medianAnalysisMs: stats(perRun.map((run) => run.arms[key].medianAnalysisMs), 1),
    medianEncodingMs: stats(perRun.map((run) => run.arms[key].medianEncodingMs), 1)
  }])),
  comparisons: Object.fromEntries(comparisonKeys.map((key) => [key, {
    sampleCountPerRun: stats(perRun.map((run) => run.comparisons[key].sampleCount), 0),
    medianCompressedBytes: stats(perRun.map((run) => run.comparisons[key].medianCompressedBytes), 1),
    medianSsimDelta: stats(perRun.map((run) => run.comparisons[key].medianSsimDelta), 8),
    medianVmafDelta: stats(perRun.map((run) => run.comparisons[key].medianVmafDelta), 6),
    smallerCount: stats(perRun.map((run) => run.comparisons[key].smallerCount), 0),
    equalSizeCount: stats(perRun.map((run) => run.comparisons[key].equalSizeCount), 0),
    largerCount: stats(perRun.map((run) => run.comparisons[key].largerCount), 0),
    signTestPValue: stats(perRun.map((run) => run.comparisons[key].signTestPValue), 6),
    higherSsimCount: stats(perRun.map((run) => run.comparisons[key].higherSsimCount), 0),
    equalSsimCount: stats(perRun.map((run) => run.comparisons[key].equalSsimCount), 0),
    higherVmafCount: stats(perRun.map((run) => run.comparisons[key].higherVmafCount), 0)
  }])),
  semanticClassification: {
    sampleCount: stats(perRun.map((run) => run.semanticClassification.sampleCount), 0),
    accuracy: stats(perRun.map((run) => run.semanticClassification.accuracy), 8),
    macroF1: stats(perRun.map((run) => run.semanticClassification.macroF1), 8),
    perLabel: Object.fromEntries(Object.entries(perRun[0].semanticClassification.perLabel).map(([label]) => [label, {
      precision: stats(perRun.map((run) => run.semanticClassification.perLabel[label].precision), 8),
      recall: stats(perRun.map((run) => run.semanticClassification.perLabel[label].recall), 8),
      f1: stats(perRun.map((run) => run.semanticClassification.perLabel[label].f1), 8),
      support: stats(perRun.map((run) => run.semanticClassification.perLabel[label].support), 0)
    }]))
  }
};

const pooledResults = reports.flatMap((report) => report.results);
const pooledDescriptive = {
  clipRunObservations: pooledResults.length,
  arms: Object.fromEntries(armKeys.map((key) => [key, armSummary(pooledResults, key)])),
  comparisons: Object.fromEntries(comparisonKeys.map((key) => [key, comparisonSummary(pooledResults, key, false)])),
  semanticClassification: pooledSemanticClassification(reports),
  note: 'Pooled values combine repeated observations of the same clips. They are descriptive and must not be interpreted as independent-sample inference.'
};

const modelIds = [...new Set(reports.map((report) => report.methodology.architecture.ai.modelArtsOnly.modelId))];
const serviceIds = [...new Set(reports.map((report) => report.methodology.architecture.ai.modelArtsOnly.serviceId))];
const clipSets = reports.map((report) => report.results.map((result) => `${result.name}\u0000${result.input}`).sort());
const inputSets = reports.map((report) => report.results.map((result) => result.input).sort());
const executionValues = [...new Set(reports.map((report) => report.modelArtsExperiment.execution))];
const validation = {
  allReportsParsed: reports.length === runCount,
  allRunsHave26Clips: reports.every((report) => report.results.length === 26),
  allRunsUseOneRepetition: reports.every((report) => report.methodology.repetitions === 1),
  allRunsUseRealModelArts: executionValues.length === 1 && executionValues[0] === 'Huawei ModelArts real-time inference',
  sameModelIdAcrossRuns: modelIds.length === 1,
  sameServiceIdAcrossRuns: serviceIds.length === 1,
  sameCorpusAcrossRuns: reports.every((report) => sameJson(report.corpus, reports[0].corpus)),
  sameClipSetAndInputAcrossRuns: clipSets.every((set) => sameJson(set, clipSets[0])) && inputSets.every((set) => sameJson(set, inputSets[0])),
  allPrimaryArmsPresent: reports.every((report) => report.results.every((result) => result.smartpress && result.hybrid && result.modelArtsOnly)),
  sameSemanticPredictionsAcrossRuns: reports.every((report) => report.results.every((result, index) => result.modelArtsOnly.semanticLabel === reports[0].results[index].modelArtsOnly.semanticLabel)),
  semanticEvaluationHas21LabeledClipsPerRun: reports.every((report) => report.modelArtsExperiment.semanticClassification.sampleCount === 21)
};
validation.passed = Object.entries(validation).every(([key, value]) => key === 'passed' || value === true);

let historicalReference = null;
try {
  const historicalBuffer = await readFile(historicalPath);
  const historical = JSON.parse(historicalBuffer.toString('utf8'));
  historicalReference = {
    sourceReport: path.relative(root, historicalPath),
    bytes: historicalBuffer.length,
    sha256: sha256(historicalBuffer),
    generatedAt: historical.generatedAt,
    modelId: historical.results?.[0]?.modelArtsOnly?.modelId || historical.methodology?.architecture?.ai?.modelArtsOnly?.modelId || null,
    serviceId: historical.results?.[0]?.modelArtsOnly?.serviceId || historical.methodology?.architecture?.ai?.modelArtsOnly?.serviceId || null,
    arms: {
      smartpress: historical.modelArtsExperiment.v4,
      hybrid: historical.modelArtsExperiment.hybrid,
      modelArtsOnly: historical.modelArtsExperiment.modelArtsOnly
    },
    semanticClassification: historical.modelArtsExperiment.semanticClassification,
    note: 'Earlier v4 ModelArts benchmark report. It used a different online service execution and is contextual only; it is not a paired v5 rerun.'
  };
  const categoryLabels = {
    'nature/detail': 'nature_detail',
    'city/traffic': 'city_motion',
    'people/talking-head': 'portrait',
    'sports/high-motion': 'high_motion',
    'night/low-light': 'low_light',
    'water/crowds': 'crowd_motion',
    'text/screens': 'text_screen'
  };
  const historicalByClip = new Map(historical.results.map((result) => [result.name, result]));
  const labeledResults = reports[0].results.filter((item) => item.category);
  const predictionChanges = [];
  let historicalCorrect = 0;
  let v5Correct = 0;
  let improvedCount = 0;
  let regressedCount = 0;
  for (const result of labeledResults) {
    const expected = categoryLabels[result.category];
    const oldLabel = historicalByClip.get(result.name)?.modelArtsOnly?.semanticLabel || null;
    const v5Label = result.modelArtsOnly.semanticLabel;
    const oldWasCorrect = oldLabel === expected;
    const v5IsCorrect = v5Label === expected;
    if (oldWasCorrect) historicalCorrect += 1;
    if (v5IsCorrect) v5Correct += 1;
    if (!oldWasCorrect && v5IsCorrect) improvedCount += 1;
    if (oldWasCorrect && !v5IsCorrect) regressedCount += 1;
    if (oldLabel !== v5Label) {
      predictionChanges.push({
        name: result.name,
        expected,
        historicalLabel: oldLabel,
        v5Label,
        historicalCorrect: oldWasCorrect,
        v5Correct: v5IsCorrect
      });
    }
  }
  historicalReference.predictionComparison = {
    sampleCount: labeledResults.length,
    historicalCorrectCount: historicalCorrect,
    v5CorrectCount: v5Correct,
    improvedCount,
    regressedCount,
    changedLabelCount: predictionChanges.length,
    changes: predictionChanges,
    note: 'Descriptive comparison of stored predictions from two different service executions; not a paired statistical test.'
  };
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const aggregate = {
  generatedAt: new Date().toISOString(),
  experiment: {
    name: 'SmartPress v5 repeated ModelArts controlled benchmark',
    independentProcessRuns: runCount,
    repetitionsPerRun: 1,
    sourceReports,
    environment: reports[0].environment,
    corpus: reports[0].corpus,
    methodology: reports[0].methodology,
    modelArts: {
      execution: executionValues[0],
      modelId: modelIds[0],
      serviceId: serviceIds[0],
      validation
    }
  },
  perRun,
  acrossRuns,
  clipLevelStability: clipStability(reports),
  pooledDescriptive,
  historicalV4ModelArtsReference: historicalReference,
  limitations: [
    'Development corpus only; not final unseen-holdout evidence.',
    'The 26 clips include synthetic stress cases, one user-provided clip, one CC0 clip, and 21 licensed real-world clips.',
    'Only the 21 real-manifest clips have benchmark category labels for semantic accuracy and macro-F1.',
    'The same development sources informed model and policy development; source-clip-level independence is not established for this benchmark report.',
    'Three independent processes reduce process-level confounding but do not create 78 independent source clips.',
    'Encoding and analysis timings are local-machine measurements and are expected to vary with system load.',
    'Historical v4 ModelArts results are contextual and were not rerun in parallel with v5.'
  ]
};

const lines = [
  '# SmartPress v5 多次 ModelArts 對照實驗',
  '',
  `- 產生時間：${aggregate.generatedAt}`,
  `- 獨立程序運行：${runCount} 次；每次 26 條素材、repetitions=1`,
  `- 推論來源：${executionValues[0]}`,
  `- ModelArts service ID：${serviceIds[0]}`,
  `- 驗證：${validation.passed ? '通過' : '未通過'}（同服務、同模型、同素材、同語料、真實推論）`,
  '',
  '> 注意：這是 development corpus，不是最終 unseen holdout；包含合成壓力測試及用戶提供素材，不可當作最終泛化證據。',
  '',
  '## 每次運行摘要',
  '',
  '| Run | 策略 | 素材數 | 壓縮後大小中位數 | 畫質達標率 | 重編率 | 分析 ms 中位數 | 編碼 ms 中位數 |',
  '|---|---:|---|---:|---:|---:|---:|---:|'
];
for (const run of perRun) {
  for (const key of primaryArmKeys) {
    const arm = run.arms[key];
    lines.push(`| ${run.run} | ${armNames[key]} | ${arm.sampleCount} | ${formatBytes(arm.medianCompressedBytes)} | ${formatPercent(arm.qualityPassRate)} | ${formatPercent(arm.refinementRate)} | ${formatNumber(arm.medianAnalysisMs, 1)} | ${formatNumber(arm.medianEncodingMs, 1)} |`);
  }
}

lines.push(
  '',
  '## 跨运行穩定性（中位數；括號為最小值–最大值）',
  '',
  '| 策略 | 大小中位數 | 大小縮減率 | SSIM | VMAF | 畫質達標率 | 重編率 | 分析 ms | 編碼 ms |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|'
);
for (const key of primaryArmKeys) {
  const arm = acrossRuns.arms[key];
  lines.push(`| ${armNames[key]} | ${rangeText(arm.medianCompressedBytes, formatBytes)} | ${rangeText(arm.medianSizeReductionPercent, (value) => `${value.toFixed(2)}%`)} | ${rangeText(arm.medianSsim, (value) => value.toFixed(6))} | ${rangeText(arm.medianVmaf, (value) => value.toFixed(4))} | ${rangeText(arm.qualityPassRate, formatPercent)} | ${rangeText(arm.refinementRate, formatPercent)} | ${rangeText(arm.medianAnalysisMs, (value) => value.toFixed(1))} | ${rangeText(arm.medianEncodingMs, (value) => value.toFixed(1))} |`);
}

lines.push(
  '',
  '## 配對比較跨运行結果',
  '',
  '| 比較 | 中位體積差 | 較細／較大／相同（各 run） | 中位 SSIM 差 | 中位 VMAF 差 | sign-test p 值範圍 |',
  '|---|---:|---|---:|---:|---:|'
);
for (const key of comparisonKeys) {
  const comparison = acrossRuns.comparisons[key];
  const counts = perRun.map((run) => `${run.comparisons[key].smallerCount}/${run.comparisons[key].largerCount}/${run.comparisons[key].equalSizeCount}`).join('；');
  lines.push(`| ${comparisonNames[key]} | ${rangeText(comparison.medianCompressedBytes, formatSignedBytes)} | ${counts} | ${rangeText(comparison.medianSsimDelta, (value) => value.toFixed(6))} | ${rangeText(comparison.medianVmafDelta, (value) => value.toFixed(4))} | ${rangeText(comparison.signTestPValue, (value) => value.toFixed(4))} |`);
}
lines.push(
  '',
  'Sign test 屬探索性分析，未作多重比較校正，並假設 source clip 獨立；重複運行亦不代表新增獨立素材。',
  '',
  '## ModelArts 語意分類',
  '',
  '| Run | 有標籤素材 | Accuracy | Macro-F1 |',
  '|---|---:|---:|---:|'
);
for (const run of perRun) {
  lines.push(`| ${run.run} | ${run.semanticClassification.sampleCount} | ${formatPercent(run.semanticClassification.accuracy)} | ${formatNumber(run.semanticClassification.macroF1, 4)} |`);
}
lines.push(`| 跨 run 中位數 | ${acrossRuns.semanticClassification.sampleCount.median} | ${formatPercent(acrossRuns.semanticClassification.accuracy.median)} | ${formatNumber(acrossRuns.semanticClassification.macroF1.median, 4)} |`);
lines.push(
  '',
  '| 類別 | Precision 中位數 | Recall 中位數 | F1 中位數 | Support/run |',
  '|---|---:|---:|---:|---:|'
);
for (const [label, metric] of Object.entries(acrossRuns.semanticClassification.perLabel)) {
  lines.push(`| ${label} | ${formatNumber(metric.precision.median, 4)} | ${formatNumber(metric.recall.median, 4)} | ${formatNumber(metric.f1.median, 4)} | ${metric.support.median} |`);
}

const stability = aggregate.clipLevelStability;
lines.push(
  '',
  '## 逐條素材重複性',
  '',
  '| 策略 | 輸出完全一致 | 壓縮大小一致 | 參數一致 | SSIM 一致 | VMAF 一致 | 單條最大編碼時間範圍 ms |',
  '|---|---:|---:|---:|---:|---:|---:|'
);
for (const key of primaryArmKeys) {
  const arm = stability.arms[key];
  lines.push(`| ${armNames[key]} | ${arm.identicalOutputAcrossRunsCount}/${arm.clipCount} | ${arm.identicalCompressedBytesAcrossRunsCount}/${arm.clipCount} | ${arm.identicalParametersAcrossRunsCount}/${arm.clipCount} | ${arm.identicalSsimAcrossRunsCount}/${arm.clipCount} | ${arm.identicalVmafAcrossRunsCount}/${arm.clipCount} | ${arm.maxEncodingMsRange.toFixed(1)} |`);
}
lines.push(
  '',
  `語意標籤跨 run 完全一致：${stability.semantic.identicalLabelAcrossRunsCount}/${stability.semantic.clipCount}；最大信心分數範圍：${stability.semantic.maxConfidenceRange.toFixed(8)}；最大幀一致度範圍：${stability.semantic.maxFrameAgreementRange.toFixed(8)}。`,
  ''
);

if (historicalReference) {
  lines.push(
    '## 歷史 v4 ModelArts 報告參考',
    '',
    `- 來源：${historicalReference.sourceReport}`,
    `- 產生時間：${historicalReference.generatedAt}`,
    `- Service ID：${historicalReference.serviceId}`,
    '',
    '| 策略 | 歷史大小中位數 | v5 跨 run 大小中位數 | 歷史畫質達標率 | v5 跨 run 畫質達標率 |',
    '|---|---:|---:|---:|---:|'
  );
  for (const key of primaryArmKeys) {
    lines.push(`| ${armNames[key]} | ${formatKiB(historicalReference.arms[key].medianCompressedBytes)} | ${formatKiB(acrossRuns.arms[key].medianCompressedBytes.median)} | ${formatPercent(historicalReference.arms[key].qualityPassRate)} | ${formatPercent(acrossRuns.arms[key].qualityPassRate.median)} |`);
  }
  lines.push(
    '',
    `歷史語意分類：${historicalReference.semanticClassification.sampleCount} 條，accuracy ${formatPercent(historicalReference.semanticClassification.accuracy)}，macro-F1 ${formatNumber(historicalReference.semanticClassification.macroF1, 4)}。`,
    ''
  );
  const predictionComparison = historicalReference.predictionComparison;
  if (predictionComparison) {
    lines.push(
      `儲存預測描述性比較：歷史 v4 正確 ${predictionComparison.historicalCorrectCount}/${predictionComparison.sampleCount}，v5 正確 ${predictionComparison.v5CorrectCount}/${predictionComparison.sampleCount}；改善 ${predictionComparison.improvedCount} 條、退化 ${predictionComparison.regressedCount} 條、標籤改動 ${predictionComparison.changedLabelCount} 條。`,
      '',
      '| 素材 | 期望類別 | 歷史 v4 預測 | v5 預測 | 歷史正確 | v5 正確 |',
      '|---|---|---|---|---|---|'
    );
    for (const change of predictionComparison.changes) {
      lines.push(`| ${change.name} | ${change.expected} | ${change.historicalLabel} | ${change.v5Label} | ${change.historicalCorrect ? '是' : '否'} | ${change.v5Correct ? '是' : '否'} |`);
    }
  }
  lines.push(
    '',
    '此歷史報告並非與 v5 同批配對重跑，只可作背景參考，不可直接宣稱顯著提升或退化。',
    ''
  );
}

lines.push(
  '## 結果解讀',
  '',
  '- 三次獨立程序的壓縮輸出、參數及畫質指標會先檢查是否完全一致；若一致，表示在相同本地 FFmpeg 環境下結果可重現，而非三次獨立素材實驗。',
  '- Hybrid 沿用 v4 特徵作為基底，只對高信心且幀一致的語意結果做保守修正，因此預期有相當比例素材與 v4 完全相同。',
  '- ModelArts-only 完全依賴語意先驗，需同時看分類準確率、每類 F1、壓縮大小及畫質，不可只憑單一 median 判斷優劣。',
  '- 編碼時間包含一次閉環修正時會上升；分析時間則包含抽幀、網路推論及語意聚合。',
  '',
  '## 限制',
  ''
);
for (const limitation of aggregate.limitations) lines.push(`- ${limitation}`);
lines.push('');

await mkdir(path.dirname(outputPath), { recursive: true });
await mkdir(path.dirname(markdownPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(aggregate, null, 2)}\n`);
await writeFile(markdownPath, lines.join('\n'));
console.log(JSON.stringify({
  output: path.relative(root, outputPath),
  markdown: path.relative(root, markdownPath),
  runs: reports.length,
  validationPassed: validation.passed,
  modelId: modelIds[0],
  serviceId: serviceIds[0]
}, null, 2));

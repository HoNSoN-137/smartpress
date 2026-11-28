import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { deriveCompressionAttributes } from '../src/compression-attributes.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CATEGORY_TO_LABEL = Object.freeze({
  'nature/detail': 'nature_detail',
  'city/traffic': 'city_motion',
  'people/talking-head': 'portrait',
  'sports/high-motion': 'high_motion',
  'night/low-light': 'low_light',
  'water/crowds': 'crowd_motion',
  'text/screens': 'text_screen'
});
export const SEMANTIC_LABELS = Object.freeze([
  'city_motion',
  'crowd_motion',
  'high_motion',
  'low_light',
  'nature_detail',
  'portrait',
  'text_screen'
]);

export function classificationMetrics(rows, labels = SEMANTIC_LABELS) {
  const confusion = Object.fromEntries(labels.map((target) => [target, Object.fromEntries(labels.map((prediction) => [prediction, 0]))]));
  let correct = 0;
  for (const row of rows) {
    if (!confusion[row.target] || !(row.prediction in confusion[row.target])) throw new Error(`Unsupported semantic label: ${row.target} -> ${row.prediction}`);
    confusion[row.target][row.prediction] += 1;
    correct += Number(row.target === row.prediction);
  }
  const perClass = {};
  for (const label of labels) {
    const truePositive = confusion[label][label];
    const support = labels.reduce((sum, prediction) => sum + confusion[label][prediction], 0);
    const falsePositive = labels.reduce((sum, target) => sum + confusion[target][label], 0) - truePositive;
    const falseNegative = support - truePositive;
    const precision = truePositive + falsePositive ? truePositive / (truePositive + falsePositive) : 0;
    const recall = truePositive + falseNegative ? truePositive / (truePositive + falseNegative) : 0;
    perClass[label] = {
      precision,
      recall,
      f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0,
      support
    };
  }
  const presentLabels = labels.filter((label) => perClass[label].support > 0);
  const absentLabels = labels.filter((label) => perClass[label].support === 0);
  return {
    sampleCount: rows.length,
    accuracy: rows.length ? correct / rows.length : 0,
    macroF1: labels.reduce((sum, label) => sum + perClass[label].f1, 0) / labels.length,
    presentClassMacroF1: presentLabels.length
      ? presentLabels.reduce((sum, label) => sum + perClass[label].f1, 0) / presentLabels.length
      : 0,
    presentLabels,
    absentLabels,
    perClass,
    confusionMatrix: confusion
  };
}

function semanticRows(results) {
  return results.filter((row) => CATEGORY_TO_LABEL[row.category]).map((row) => ({
    name: row.name,
    sourceClipId: row.sourceClipId || null,
    category: row.category,
    target: CATEGORY_TO_LABEL[row.category],
    prediction: row.modelArtsOnly.semanticLabel,
    confidence: row.modelArtsOnly.semanticConfidence,
    frameAgreement: row.modelArtsOnly.frameAgreement,
    scores: row.modelArtsOnly.scores,
    v4: {
      crf: row.smartpress.parameters.crf,
      preset: row.smartpress.parameters.preset,
      compressedSize: row.smartpress.compressedSize,
      ssim: row.smartpress.ssim,
      vmaf: row.smartpress.vmaf
    },
    modelArtsOnly: {
      crf: row.modelArtsOnly.parameters.crf,
      preset: row.modelArtsOnly.parameters.preset,
      compressedSize: row.modelArtsOnly.compressedSize,
      ssim: row.modelArtsOnly.ssim,
      vmaf: row.modelArtsOnly.vmaf
    },
    measuredAttributes: deriveCompressionAttributes(row.features).attributes,
    features: row.features
  }));
}

function recommendations(rows) {
  const recommendations = [];
  const crowdErrors = rows.filter((row) => row.target === 'crowd_motion' && row.prediction !== row.target);
  if (crowdErrors.length) {
    recommendations.push({
      id: 'crowd-multilabel-hard-negatives',
      priority: 'high',
      evidence: crowdErrors.map((row) => ({ name: row.name, prediction: row.prediction, confidence: row.confidence })),
      action: '保留 crowd_motion 主类别，同时标注 crowd、water、city_motion、motion 多个属性；把 city/nature 外观但含人群的片段作为困难负样本。'
    });
  }
  const darkErrors = rows.filter((row) => row.target === 'low_light' && row.prediction !== row.target);
  if (darkErrors.length) {
    recommendations.push({
      id: 'low-light-multilabel',
      priority: 'high',
      evidence: darkErrors.map((row) => ({ name: row.name, prediction: row.prediction, confidence: row.confidence })),
      action: '夜景允许同时标注 low_light、city_motion、crowd_motion；不要再用七选一标签覆盖压缩风险。'
    });
  }
  recommendations.push({
    id: 'downstream-compression-target',
    priority: 'high',
    evidence: rows.filter((row) => row.target !== row.prediction).map((row) => ({
      name: row.name,
      target: row.target,
      prediction: row.prediction,
      modelArtsSizeDelta: row.modelArtsOnly.compressedSize - row.v4.compressedSize,
      modelArtsVmafDelta: row.modelArtsOnly.vmaf - row.v4.vmaf
    })),
    action: '分类 Macro-F1 只作为诊断指标；模型选择必须同时比较固定画质门槛下的字节数、固定大小上限下的 VMAF/SSIM，以及 Pareto 改善数。'
  });
  recommendations.push({
    id: 'measured-attribute-provenance',
    priority: 'medium',
    evidence: ['v4 features already measure motion, scene cuts, detail, darkness, grain and contrast.'],
    action: '将这些属性标记为 measured-features；faces/crowd/water/foliage 没有独立测量时保持 unknown，不由类别先验冒充观测。'
  });
  return recommendations;
}

export async function buildSemanticErrorAnalysis({ runPaths, holdoutPath }) {
  const reports = await Promise.all(runPaths.map(async (file) => JSON.parse(await readFile(path.resolve(root, file), 'utf8'))));
  const rows = semanticRows(reports[0].results);
  const labelsStable = reports.slice(1).every((report) => {
    const current = new Map(report.results.filter((row) => row.modelArtsOnly).map((row) => [row.name, row.modelArtsOnly.semanticLabel]));
    return rows.every((row) => current.get(row.name) === row.prediction);
  });
  const errors = rows.filter((row) => row.target !== row.prediction);
  let holdout = null;
  if (holdoutPath) {
    const report = JSON.parse(await readFile(path.resolve(root, holdoutPath), 'utf8'));
    const holdoutRows = semanticRows(report.results);
    holdout = {
      source: holdoutPath,
      metrics: classificationMetrics(holdoutRows),
      errors: holdoutRows.filter((row) => row.target !== row.prediction).map((row) => ({
        name: row.name,
        target: row.target,
        prediction: row.prediction,
        confidence: row.confidence,
        frameAgreement: row.frameAgreement
      })),
      note: 'Category-derived proxy labels; not human frame-level ground truth. Holdout is evaluation only.'
    };
  }
  return {
    generatedAt: new Date().toISOString(),
    experiment: 'ModelArts v5 semantic error analysis',
    sourceReports: runPaths,
    scope: 'development; no holdout rows used for training or model selection',
    runCount: reports.length,
    labelsStableAcrossRuns: labelsStable,
    metrics: classificationMetrics(rows),
    errors,
    recommendations: recommendations(rows),
    holdout,
    limitations: [
      'Only 21 development clips have category-derived proxy labels.',
      'Three repeated processes do not create 63 independent source clips.',
      'The historical v4 95.2% result was not a paired rerun and is not used as a significance baseline.'
    ]
  };
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    strict: true,
    options: {
      output: { type: 'string', default: 'data/semantic-error-analysis-v5.json' },
      holdout: { type: 'string', default: 'data/benchmark-holdout-modelarts.json' }
    }
  });
  const runPaths = [1, 2, 3].map((run) => `data/benchmark-results-modelarts-v5-run${run}.json`);
  const report = await buildSemanticErrorAnalysis({ runPaths, holdoutPath: values.holdout });
  const output = path.resolve(root, values.output);
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({
    output,
    development: {
      sampleCount: report.metrics.sampleCount,
      accuracy: report.metrics.accuracy,
      macroF1: report.metrics.macroF1,
      errors: report.errors.length
    },
    holdout: report.holdout ? {
      sampleCount: report.holdout.metrics.sampleCount,
      accuracy: report.holdout.metrics.accuracy,
      macroF1: report.holdout.metrics.macroF1,
      errors: report.holdout.errors.length
    } : null
  }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

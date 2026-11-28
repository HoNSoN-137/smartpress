import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CATEGORY_TO_LABEL, SEMANTIC_LABELS, classificationMetrics } from './analyze-semantic-errors.mjs';
import {
  SEMANTIC_MEASURED_FEATURE_NAMES,
  applySemanticCalibration,
  fitSoftmaxClassifier,
  fuseSemanticProbabilities,
  normalizeSemanticScores,
  predictSoftmaxClassifier
} from '../src/semantic-calibration.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function normalized(value) {
  return typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
}

function inferenceFromResult(row) {
  const inference = row.modelArtsOnly;
  return {
    label: inference.semanticLabel,
    confidence: inference.semanticConfidence,
    frameAgreement: inference.frameAgreement,
    frameCount: inference.inferenceFrameCount,
    scores: inference.scores,
    provider: 'huawei-modelarts',
    modelId: inference.modelId,
    serviceId: inference.serviceId
  };
}

function attachSavedInference(rows, benchmarkReport) {
  const byInput = new Map(benchmarkReport.results.map((row) => [path.resolve(root, row.input), row]));
  const byUrl = new Map(benchmarkReport.results.map((row) => [normalized(row.source), row]));
  const byId = new Map(benchmarkReport.results.map((row) => [row.sourceClipId, row]));
  return rows.map((row) => {
    const match = byInput.get(path.resolve(root, row.input)) || byUrl.get(normalized(row.source)) || byId.get(row.sourceClipId);
    return match ? { ...row, inference: inferenceFromResult(match) } : { ...row, inference: row.inference || null };
  });
}

function assertDisjointDevelopmentAndHoldout(developmentRows, holdoutRows) {
  const developmentIds = new Set(developmentRows.map((row) => row.sourceClipId || row.name));
  const developmentInputs = new Set(developmentRows.map((row) => path.resolve(root, row.input)));
  const developmentUrls = new Set(developmentRows.map((row) => normalized(row.source)).filter(Boolean));
  const overlaps = holdoutRows.filter((row) => (
    developmentIds.has(row.sourceClipId || row.name) ||
    developmentInputs.has(path.resolve(root, row.input)) ||
    developmentUrls.has(normalized(row.source))
  ));
  if (overlaps.length) throw new Error(`Development/holdout source-clip overlap: ${overlaps.map((row) => row.sourceClipId).join(', ')}`);
  return 0;
}

function trainingRow(row) {
  return {
    label: row.label,
    features: Object.fromEntries(SEMANTIC_MEASURED_FEATURE_NAMES.map((name) => [name, row.features[name] || 0]))
  };
}

function predictionMetrics(rows, predict) {
  const predictions = rows.map((row) => {
    const prediction = predict(row);
    return {
      name: row.name,
      sourceClipId: row.sourceClipId,
      target: row.label,
      prediction: prediction.label,
      confidence: prediction.confidence ?? null
    };
  });
  return { ...classificationMetrics(predictions), predictions };
}

function featurePrediction(classifier, row) {
  const probabilities = predictSoftmaxClassifier(classifier, row.features);
  const ranked = Object.entries(probabilities).sort((a, b) => b[1] - a[1]);
  return { ...probabilities, label: ranked[0][0], confidence: ranked[0][1] };
}

function calibratedOofPrediction(row, featureProbabilities, fusionWeight) {
  const modelArtsProbabilities = normalizeSemanticScores(row.inference, SEMANTIC_LABELS);
  const probabilities = fuseSemanticProbabilities(modelArtsProbabilities, featureProbabilities, fusionWeight, SEMANTIC_LABELS);
  const ranked = Object.entries(probabilities).sort((a, b) => b[1] - a[1]);
  return { ...probabilities, label: ranked[0][0], confidence: ranked[0][1] };
}

function buildStratifiedFolds(rows, foldCount = 5) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.label)) groups.set(row.label, []);
    groups.get(row.label).push(row);
  }
  const folds = Array.from({ length: foldCount }, () => []);
  for (const group of groups.values()) {
    group.sort((a, b) => String(a.sourceClipId).localeCompare(String(b.sourceClipId)));
    group.forEach((row, index) => folds[index % foldCount].push(row));
  }
  return folds;
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    strict: true,
    options: {
      dataset: { type: 'string', default: 'data/sensitivity/training-dataset.json' },
      savedInference: { type: 'string', default: 'data/benchmark-results-modelarts-v5-run1.json' },
      holdout: { type: 'string', default: 'data/benchmark-holdout-modelarts.json' },
      output: { type: 'string', default: 'data/semantic-calibration' },
      l2: { type: 'string', default: '0.001,0.01,0.1,1' },
      fusion: { type: 'string', default: '0,0.1,0.2,0.35,0.5,0.65,0.8,1' },
      epochs: { type: 'string', default: '800' },
      folds: { type: 'string', default: '5' }
    }
  });
  const l2Values = values.l2.split(',').map(Number);
  const fusionValues = values.fusion.split(',').map(Number);
  const epochs = Number(values.epochs);
  const foldCount = Number(values.folds);
  if (l2Values.some((value) => !Number.isFinite(value) || value < 0) || fusionValues.some((value) => !Number.isFinite(value) || value < 0 || value > 1) || !Number.isInteger(epochs) || !Number.isInteger(foldCount) || foldCount < 2) {
    throw new Error('Invalid --l2, --fusion, --epochs, or --folds value.');
  }
  const outputDirectory = path.resolve(root, values.output);
  await mkdir(outputDirectory, { recursive: true });
  const [dataset, savedInferenceReport, holdoutReport] = await Promise.all([
    readFile(path.resolve(root, values.dataset), 'utf8').then(JSON.parse),
    readFile(path.resolve(root, values.savedInference), 'utf8').then(JSON.parse),
    readFile(path.resolve(root, values.holdout), 'utf8').then(JSON.parse)
  ]);
  const development = attachSavedInference(
    dataset.rows.filter((row) => row.cohort === 'expanded-v5'),
    savedInferenceReport
  );
  const holdout = holdoutReport.results.map((row) => ({
    ...row,
    label: CATEGORY_TO_LABEL[row.category],
    inference: inferenceFromResult(row)
  }));
  if (development.length !== 70 || holdout.length !== 21) {
    throw new Error(`Expected 70 unique development and 21 holdout rows; received ${development.length}, ${holdout.length}.`);
  }
  const uniqueIds = new Set(development.map((row) => row.sourceClipId));
  const uniqueInputs = new Set(development.map((row) => path.resolve(root, row.input)));
  if (uniqueIds.size !== development.length || uniqueInputs.size !== development.length) {
    throw new Error('Development rows contain duplicate sourceClipId or input paths.');
  }
  const overlaps = assertDisjointDevelopmentAndHoldout(development, holdout);
  const inferenceRows = development.filter((row) => row.inference);
  if (!inferenceRows.length) throw new Error('No saved ModelArts inference could be joined to unique development clips.');
  const folds = buildStratifiedFolds(development, foldCount);
  const regularizationSelection = l2Values.map((l2) => {
    const oofProbabilities = new Map();
    const foldMetrics = [];
    for (const validation of folds) {
      const validationIds = new Set(validation.map((row) => row.sourceClipId));
      const train = development.filter((row) => !validationIds.has(row.sourceClipId));
      const classifier = fitSoftmaxClassifier({
        featureNames: SEMANTIC_MEASURED_FEATURE_NAMES,
        rows: train.map(trainingRow),
        labels: SEMANTIC_LABELS,
        l2,
        epochs
      });
      for (const row of validation) oofProbabilities.set(row.sourceClipId, predictSoftmaxClassifier(classifier, row.features));
      foldMetrics.push(predictionMetrics(validation, (row) => {
        const probabilities = oofProbabilities.get(row.sourceClipId);
        const label = Object.entries(probabilities).sort((a, b) => b[1] - a[1])[0][0];
        return { label, confidence: probabilities[label] };
      }));
    }
    const metrics = predictionMetrics(development, (row) => {
      const probabilities = oofProbabilities.get(row.sourceClipId);
      const label = Object.entries(probabilities).sort((a, b) => b[1] - a[1])[0][0];
      return { label, confidence: probabilities[label] };
    });
    return { l2, metrics, foldMetrics, oofProbabilities };
  }).sort((a, b) => b.metrics.macroF1 - a.metrics.macroF1 || b.metrics.accuracy - a.metrics.accuracy || a.l2 - b.l2);
  const selected = regularizationSelection[0];
  const rawInferenceMetrics = predictionMetrics(inferenceRows, (row) => ({ label: row.inference.label, confidence: row.inference.confidence }));
  const fusionSelection = fusionValues.map((fusionWeight) => {
    const metrics = predictionMetrics(inferenceRows, (row) => (
      calibratedOofPrediction(row, selected.oofProbabilities.get(row.sourceClipId), fusionWeight)
    ));
    return { fusionWeight, metrics };
  }).sort((a, b) => b.metrics.macroF1 - a.metrics.macroF1 || b.metrics.accuracy - a.metrics.accuracy || a.fusionWeight - b.fusionWeight);
  const selectedFusion = fusionSelection[0];
  const finalClassifier = fitSoftmaxClassifier({
    featureNames: SEMANTIC_MEASURED_FEATURE_NAMES,
    rows: development.map(trainingRow),
    labels: SEMANTIC_LABELS,
    l2: selected.l2,
    epochs
  });
  const model = {
    schemaVersion: '1.0',
    modelId: 'smartpress-semantic-calibration-v1',
    generatedAt: new Date().toISOString(),
    labels: SEMANTIC_LABELS,
    featureNames: SEMANTIC_MEASURED_FEATURE_NAMES,
    fusionWeight: selectedFusion.fusionWeight,
    l2: selected.l2,
    classifier: finalClassifier,
    trainingRows: development.length,
    trainingCohorts: { uniqueDevelopmentClips: development.length, savedInferenceAvailable: inferenceRows.length },
    selectionProtocol: { folds: foldCount, strategy: 'stratified source-clip out-of-fold' },
    holdoutUsedForSelection: false,
    holdoutRowsUsedForTraining: 0,
    evidenceScope: 'Proxy labels derived from source categories; no human frame-level ground truth is claimed.'
  };
  const rawHoldout = predictionMetrics(holdout, (row) => ({ label: row.inference.label, confidence: row.inference.confidence }));
  const featureHoldout = predictionMetrics(holdout, (row) => featurePrediction(finalClassifier, row));
  const calibratedHoldout = predictionMetrics(holdout, (row) => applySemanticCalibration(model, { features: row.features, inference: row.inference }));
  const report = {
    generatedAt: model.generatedAt,
    experiment: 'Source-clip out-of-fold measured-feature semantic calibration with saved ModelArts score fusion',
    modelId: model.modelId,
    protocol: {
      uniqueDevelopmentRows: development.length,
      savedInferenceRowsJoinedWithoutDuplication: inferenceRows.length,
      sourceClipFolds: foldCount,
      holdoutRows: holdout.length,
      developmentHoldoutOverlap: overlaps,
      holdoutUsedForTrainingOrTuning: false,
      finalRefit: 'All 70 unique development clips after out-of-fold selection'
    },
    selection: {
      regularizationCandidates: regularizationSelection.map((item) => ({ l2: item.l2, accuracy: item.metrics.accuracy, macroF1: item.metrics.macroF1, presentClassMacroF1: item.metrics.presentClassMacroF1 })),
      selectedL2: selected.l2,
      fusionCandidates: fusionSelection.map((item) => ({ fusionWeight: item.fusionWeight, accuracy: item.metrics.accuracy, macroF1: item.metrics.macroF1, presentClassMacroF1: item.metrics.presentClassMacroF1 })),
      selectedFusionWeight: selectedFusion.fusionWeight
    },
    developmentOutOfFold: {
      measuredFeatureOnlyAll70: selected.metrics,
      rawModelArtsOn20JoinedClips: rawInferenceMetrics,
      calibratedOn20JoinedClips: selectedFusion.metrics,
      foldMetrics: selected.foldMetrics
    },
    finalHoldout: {
      rawModelArts: rawHoldout,
      measuredFeatureOnly: featureHoldout,
      calibrated: calibratedHoldout
    },
    limitations: [
      'Category-derived labels are proxy supervision, not frame-level human annotation.',
      'Only 20 of 70 unique development clips have saved real ModelArts scores; fusion is tuned on those clips without duplicating them.',
      'Repeated processes are not independent source clips.',
      'Holdout contains no portrait examples; fixed seven-class Macro-F1 assigns absent classes zero, so presentClassMacroF1 is also reported.',
      'Classification gains do not by themselves establish downstream compression gains.',
      'The holdout was evaluated once after final refitting and must not be reused for tuning.'
    ]
  };
  await Promise.all([
    writeFile(path.join(outputDirectory, 'model.json'), `${JSON.stringify(model, null, 2)}\n`),
    writeFile(path.join(outputDirectory, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
  ]);
  console.log(JSON.stringify({
    output: outputDirectory,
    uniqueDevelopmentRows: development.length,
    savedInferenceRows: inferenceRows.length,
    selectedL2: selected.l2,
    selectedFusionWeight: selectedFusion.fusionWeight,
    developmentOutOfFold: Object.fromEntries(Object.entries(report.developmentOutOfFold).filter(([, value]) => value && typeof value === 'object' && 'accuracy' in value).map(([name, metrics]) => [name, { accuracy: metrics.accuracy, macroF1: metrics.macroF1, presentClassMacroF1: metrics.presentClassMacroF1 }])),
    finalHoldout: Object.fromEntries(Object.entries(report.finalHoldout).map(([name, metrics]) => [name, { accuracy: metrics.accuracy, macroF1: metrics.macroF1, presentClassMacroF1: metrics.presentClassMacroF1, absentLabels: metrics.absentLabels }]))
  }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

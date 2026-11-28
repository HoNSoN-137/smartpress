import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  SEMANTIC_MEASURED_FEATURE_NAMES,
  fitSoftmaxClassifier,
  measuredFeatureSemanticInference
} from '../src/semantic-calibration.mjs';
import {
  MEASURED_FEATURE_NAMES,
  SEMANTIC_FEATURE_NAMES,
  buildSensitivityFeatures,
  fitRidgeHead,
  predictRidgeHead,
  sensitivityCrf
} from '../src/sensitivity-policy.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OBJECTIVES = Object.freeze(['qualityFloor', 'equalSize']);
const OFFSETS = [-4, -2, 0, 2, 4];
const DEFAULT_ALPHAS = [0.1, 1, 10, 100, 1000];

function parseNumbers(value, fallback) {
  return String(value || fallback.join(',')).split(',').map(Number);
}

function semanticTrainingRow(row) {
  return {
    label: row.label,
    features: Object.fromEntries(SEMANTIC_MEASURED_FEATURE_NAMES.map((name) => [name, row.features[name] || 0]))
  };
}

function selectionSemanticModel(rows, finalModel) {
  const classifier = fitSoftmaxClassifier({
    featureNames: SEMANTIC_MEASURED_FEATURE_NAMES,
    rows: rows.map(semanticTrainingRow),
    labels: finalModel.labels,
    l2: finalModel.l2,
    epochs: finalModel.classifier.hyperparameters.epochs
  });
  return { ...finalModel, classifier, trainingRows: rows.length, intendedUse: 'Sensitivity development-validation featurization only' };
}

function featureInput(row, semanticModel) {
  const inference = semanticModel ? measuredFeatureSemanticInference(semanticModel, row.features) : null;
  return { features: row.features, metadata: row.metadata, inference };
}

function trainingRows(rows, semanticModel, featureNames, targetKey) {
  return rows.map((row) => ({
    sourceClipId: row.sourceClipId,
    features: buildSensitivityFeatures(featureInput(row, semanticModel)),
    [targetKey]: row.targets[targetKey],
    targets: row.targets,
    candidates: row.candidates,
    baseline: row.baseline
  }));
}

function evaluateHead(head, rows, targetKey, objective, offset) {
  const errors = [];
  let failedPasses = 0;
  let capViolations = 0;
  let expectedPassRows = 0;
  let allRowPassCount = 0;
  const predictions = [];
  for (const row of rows) {
    const rawCrf = predictRidgeHead(head, row.features);
    const crf = sensitivityCrf(rawCrf, { offset });
    const target = row[targetKey];
    const candidate = row.candidates.find((item) => item.parameters.crf === crf);
    const error = Math.abs(crf - target);
    errors.push(error);
    if (candidate?.qualityPassed) allRowPassCount += 1;
    if (objective === 'qualityFloor' && row.targets.qualityFloorPassed) {
      expectedPassRows += 1;
      if (!candidate?.qualityPassed) failedPasses += 1;
    }
    if (objective === 'equalSize' && candidate && candidate.compressedSize > row.baseline.compressedSize) capViolations += 1;
    predictions.push({ sourceClipId: row.sourceClipId, targetCrf: target, rawCrf, offset, predictedCrf: crf, candidate });
  }
  return {
    alpha: head.alpha,
    offset,
    maeCrf: errors.reduce((sum, error) => sum + error, 0) / errors.length,
    exactCrfRate: predictions.filter((item) => item.targetCrf === item.predictedCrf).length / predictions.length,
    qualityFloorFailedPasses: failedPasses,
    qualityFloorAchievableRows: expectedPassRows,
    qualityFloorUnattainableRows: predictions.length - expectedPassRows,
    qualityFloorAchievablePassRate: expectedPassRows ? 1 - failedPasses / expectedPassRows : null,
    qualityFloorAllRowPassCount: allRowPassCount,
    qualityFloorAllRowPassRate: allRowPassCount / predictions.length,
    equalSizeCapViolations: capViolations,
    equalSizeCapComplianceRate: 1 - capViolations / predictions.length,
    predictions
  };
}

function rankEvaluation(item, objective) {
  const safety = objective === 'qualityFloor'
    ? item.qualityFloorFailedPasses
    : item.equalSizeCapViolations;
  return safety - item.maeCrf * 1000 - Math.abs(item.offset) * 0.001 + item.alpha * 1e-9;
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    strict: true,
    options: {
      dataset: { type: 'string', default: 'data/sensitivity/training-dataset.json' },
      semanticModel: { type: 'string', default: 'data/semantic-calibration/model.json' },
      holdoutManifest: { type: 'string', default: 'data/benchmark/holdout-manifest.json' },
      output: { type: 'string', default: 'data/sensitivity' },
      alpha: { type: 'string', default: DEFAULT_ALPHAS.join(',') }
    }
  });
  const alphas = parseNumbers(values.alpha, DEFAULT_ALPHAS);
  if (alphas.some((alpha) => !Number.isFinite(alpha) || alpha < 0)) throw new Error('Invalid --alpha values.');
  const outputDirectory = path.resolve(root, values.output);
  await mkdir(outputDirectory, { recursive: true });
  const [dataset, semanticModel, holdoutManifest] = await Promise.all([
    readFile(path.resolve(root, values.dataset), 'utf8').then(JSON.parse),
    readFile(path.resolve(root, values.semanticModel), 'utf8').then(JSON.parse),
    readFile(path.resolve(root, values.holdoutManifest), 'utf8').then(JSON.parse)
  ]);
  const rows = dataset.rows.filter((row) => row.cohort === 'expanded-v5');
  if (rows.length !== 70) throw new Error(`Expected 70 unique development rows; received ${rows.length}.`);
  const uniqueIds = new Set(rows.map((row) => row.sourceClipId));
  const uniqueInputs = new Set(rows.map((row) => path.resolve(root, row.input)));
  if (uniqueIds.size !== rows.length || uniqueInputs.size !== rows.length) {
    throw new Error('Development rows contain duplicate sourceClipId or input paths.');
  }
  const holdoutIds = new Set(holdoutManifest.map((item) => item.sourceClipId));
  const holdoutInputs = new Set(holdoutManifest.map((item) => item.input ? path.resolve(root, item.input) : null));
  const overlapping = rows.filter((row) => (
    holdoutIds.has(row.sourceClipId) || holdoutInputs.has(path.resolve(root, row.input))
  ));
  if (overlapping.length) throw new Error(`Refusing holdout leakage in sensitivity training: ${overlapping.map((row) => row.sourceClipId).join(', ')}`);
  const train = rows.filter((row) => row.split === 'train');
  const validation = rows.filter((row) => row.split === 'validation');
  if (train.length !== 56 || validation.length !== 14) {
    throw new Error(`Expected 56/14 development split; received ${train.length}/${validation.length}.`);
  }
  const selectionModel = selectionSemanticModel(train, semanticModel);
  const variants = {};
  const selection = {};

  for (const objective of OBJECTIVES) {
    const targetKey = objective === 'qualityFloor' ? 'qualityFloorCrf' : 'equalSizeCrf';
    selection[objective] = {};
    for (const variant of ['measured', 'learned-semantic']) {
      const featureNames = variant === 'measured' ? MEASURED_FEATURE_NAMES : SEMANTIC_FEATURE_NAMES;
      const variantSelectionModel = variant === 'learned-semantic' ? selectionModel : null;
      const trainRows = trainingRows(train, variantSelectionModel, featureNames, targetKey);
      const validationRows = trainingRows(validation, variantSelectionModel, featureNames, targetKey);
      const candidates = [];
      for (const alpha of alphas) {
        const head = fitRidgeHead({ featureNames, rows: trainRows, targetKey, alpha });
        for (const offset of OFFSETS) candidates.push(evaluateHead(head, validationRows, targetKey, objective, offset));
      }
      candidates.sort((a, b) => rankEvaluation(b, objective) - rankEvaluation(a, objective));
      const selected = candidates[0];
      const variantFinalModel = variant === 'learned-semantic' ? semanticModel : null;
      const finalHead = fitRidgeHead({
        featureNames,
        rows: trainingRows(rows, variantFinalModel, featureNames, targetKey),
        targetKey,
        alpha: selected.alpha
      });
      finalHead.offset = selected.offset;
      const modelId = `smartpress-sensitivity-v1-${objective}-${variant}`;
      variants[modelId] = {
        schemaVersion: '1.0',
        modelId,
        objective,
        variant,
        generatedAt: new Date().toISOString(),
        heads: { [objective]: finalHead },
        semanticModelId: variantFinalModel?.modelId || null,
        semanticFeatureMode: variant === 'learned-semantic' ? 'feature-only-softmax' : null,
        trainingRows: finalHead.trainingRows,
        evidenceScope: 'Actual FFmpeg encoding targets from 70 unique development clips; proxy category labels and local measurement limitations apply.'
      };
      selection[objective][variant] = {
        featureNames,
        selected: {
          alpha: selected.alpha,
          offset: selected.offset,
          maeCrf: selected.maeCrf,
          exactCrfRate: selected.exactCrfRate,
          qualityFloorFailedPasses: selected.qualityFloorFailedPasses,
          qualityFloorAchievableRows: selected.qualityFloorAchievableRows,
          qualityFloorUnattainableRows: selected.qualityFloorUnattainableRows,
          qualityFloorAchievablePassRate: selected.qualityFloorAchievablePassRate,
          qualityFloorAllRowPassCount: selected.qualityFloorAllRowPassCount,
          qualityFloorAllRowPassRate: selected.qualityFloorAllRowPassRate,
          equalSizeCapViolations: selected.equalSizeCapViolations,
          equalSizeCapComplianceRate: selected.equalSizeCapComplianceRate
        },
        validation: candidates.map(({ predictions, ...metrics }) => metrics),
        finalTrainingRows: finalHead.trainingRows
      };
    }
    const chosenVariant = Object.entries(selection[objective]).sort(([, left], [, right]) => {
      const safety = (item) => objective === 'qualityFloor' ? item.selected.qualityFloorFailedPasses : item.selected.equalSizeCapViolations;
      return safety(left) - safety(right) || left.selected.maeCrf - right.selected.maeCrf;
    })[0][0];
    selection[objective].selectedVariant = chosenVariant;
  }

  const selectedModel = {
    schemaVersion: '1.0',
    modelId: 'smartpress-sensitivity-v1',
    generatedAt: new Date().toISOString(),
    heads: {},
    selection: { qualityFloor: selection.qualityFloor.selectedVariant, equalSize: selection.equalSize.selectedVariant },
    trainingRows: rows.length,
    holdoutUsedForTrainingOrTuning: false,
    evidenceScope: 'Actual FFmpeg encoding targets from 70 unique development clips; category-derived labels are proxy supervision.'
  };
  for (const objective of OBJECTIVES) {
    const modelId = `smartpress-sensitivity-v1-${objective}-${selection[objective].selectedVariant}`;
    selectedModel.heads[objective] = variants[modelId].heads[objective];
    selectedModel.heads[objective].variant = selection[objective].selectedVariant;
    selectedModel.heads[objective].semanticModelId = variants[modelId].semanticModelId;
    selectedModel.heads[objective].semanticFeatureMode = variants[modelId].semanticFeatureMode;
  }
  const targetDiagnostics = {
    qualityFloorCrfDistribution: Object.fromEntries([16, 18, 20, 22, 24, 26, 28].map((crf) => [
      crf,
      rows.filter((row) => row.targets.qualityFloorCrf === crf).length
    ])),
    qualityFloorAtMaximumGridCrf: rows.filter((row) => row.targets.qualityFloorCrf === 28).length,
    qualityFloorUnattainableRows: rows.filter((row) => !row.targets.qualityFloorPassed).length,
    equalSizeCrfDistribution: Object.fromEntries([16, 18, 20, 22, 24, 26, 28].map((crf) => [
      crf,
      rows.filter((row) => row.targets.equalSizeCrf === crf).length
    ])),
    equalSizeUnmetRows: rows.filter((row) => !row.targets.equalSizeMet).length,
    note: 'CRF 28 is the maximum tested/policy value; clips at this boundary are right-censored within the supported grid.'
  };
  const report = {
    generatedAt: selectedModel.generatedAt,
    experiment: 'Learned compression sensitivity CRF policy',
    protocol: {
      uniqueDevelopmentRows: rows.length,
      sourceClipSplit: { train: train.length, validation: validation.length },
      holdoutOverlap: 0,
      holdoutUsedForTrainingOrTuning: false,
      semanticSelectionModelTrainingRows: selectionModel.trainingRows,
      semanticFinalModelTrainingRows: semanticModel.trainingRows,
      semanticFeatureMode: 'Feature-only softmax probabilities; no raw ModelArts score is used by the sensitivity head.',
      candidatesCrf: [16, 18, 20, 22, 24, 26, 28],
      qualityTarget: dataset.qualityTarget,
      selectionRule: 'Minimize development-validation quality failures or size-cap violations, then CRF MAE; final refit on all 70 unique development clips.'
    },
    targetDiagnostics,
    selection,
    limitations: [
      'Seventy source clips are a small sample and repeated encodes are not independent samples.',
      'Targets are measured on local FFmpeg/CPU and may shift on other hardware or encoder versions.',
      'Quality-floor targets use both SSIM >= 0.97 and VMAF >= 90; unattainable rows are reported separately.',
      'Equal-size targets cap output at the v4 baseline size but do not guarantee a quality improvement.',
      'The learned-semantic variant uses feature-only softmax probabilities at both training and inference to avoid missing-ModelArts train/serve mismatch.',
      'The holdout must be evaluated once after this development-only selection.'
    ]
  };
  const writes = [
    writeFile(path.join(outputDirectory, 'model.json'), `${JSON.stringify(selectedModel, null, 2)}\n`),
    writeFile(path.join(outputDirectory, 'selection-report.json'), `${JSON.stringify(report, null, 2)}\n`)
  ];
  for (const [modelId, model] of Object.entries(variants)) {
    writes.push(writeFile(path.join(outputDirectory, `${modelId}.json`), `${JSON.stringify(model, null, 2)}\n`));
  }
  await Promise.all(writes);
  console.log(JSON.stringify({
    output: outputDirectory,
    uniqueDevelopmentRows: rows.length,
    selected: Object.fromEntries(OBJECTIVES.map((objective) => [objective, {
      variant: selection[objective].selectedVariant,
      ...selection[objective][selection[objective].selectedVariant].selected
    }]))
  }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

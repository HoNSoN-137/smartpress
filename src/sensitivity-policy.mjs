import { deriveCompressionAttributes, measuredAttributeSummary } from './compression-attributes.mjs';
import { measuredFeatureSemanticInference } from './semantic-calibration.mjs';

export const SEMANTIC_SCORE_LABELS = Object.freeze([
  'city_motion',
  'crowd_motion',
  'high_motion',
  'low_light',
  'nature_detail',
  'portrait',
  'text_screen'
]);

export const MEASURED_FEATURE_NAMES = Object.freeze([
  'duration',
  'width',
  'height',
  'frameRate',
  'inputBitrateMbps',
  'motion',
  'sceneCutRatio',
  'complexity',
  'edgeRatio',
  'textRisk',
  'darkRatio',
  'noise',
  'contrast',
  'entropy',
  'motionSquared',
  'noiseSqrt',
  'darkEdge',
  'textEdge',
  'complexityEntropy',
  'darkLowContrast',
  'staticDetail'
]);

export const SEMANTIC_FEATURE_NAMES = Object.freeze([
  ...SEMANTIC_SCORE_LABELS.map((label) => `semanticScore:${label}`),
  'semanticConfidence',
  'semanticFrameAgreement'
]);

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp01(value) {
  return Math.min(1, Math.max(0, finite(value)));
}

export function buildSensitivityFeatures({ features = {}, metadata = {}, inference = null } = {}) {
  const motion = clamp01(features.motion);
  const sceneCutRatio = clamp01(features.sceneCutRatio);
  const complexity = clamp01(features.complexity);
  const edgeRatio = clamp01(features.edgeRatio);
  const textRisk = clamp01(features.textRisk);
  const darkRatio = clamp01(features.darkRatio);
  const noise = clamp01(features.noise);
  const contrast = clamp01(features.contrast);
  const entropy = clamp01(features.entropy);
  const scores = new Map((inference?.scores || []).map((item) => [item.label, finite(item.score)]));
  const values = {
    duration: finite(metadata.duration),
    width: finite(metadata.width),
    height: finite(metadata.height),
    frameRate: finite(metadata.frameRate),
    inputBitrateMbps: finite(metadata.bitrate) / 1_000_000,
    motion,
    sceneCutRatio,
    complexity,
    edgeRatio,
    textRisk,
    darkRatio,
    noise,
    contrast,
    entropy,
    motionSquared: motion * motion,
    noiseSqrt: Math.sqrt(noise),
    darkEdge: darkRatio * edgeRatio,
    textEdge: textRisk * edgeRatio,
    complexityEntropy: complexity * entropy,
    darkLowContrast: darkRatio * (1 - contrast),
    staticDetail: (1 - motion) * Math.max(complexity, textRisk)
  };
  for (const label of SEMANTIC_SCORE_LABELS) values[`semanticScore:${label}`] = clamp01(scores.get(label));
  values.semanticConfidence = clamp01(inference?.confidence);
  values.semanticFrameAgreement = clamp01(inference?.frameAgreement ?? 1);
  return values;
}

export function solveLinearSystem(matrix, vector) {
  const size = vector.length;
  if (!Array.isArray(matrix) || matrix.length !== size || matrix.some((row) => row.length !== size)) {
    throw new Error('Linear system matrix dimensions do not match the vector.');
  }
  const augmented = matrix.map((row, index) => [...row, vector[index]]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row;
    }
    if (Math.abs(augmented[pivot][column]) < 1e-12) throw new Error('Linear system is singular.');
    [augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]];
    const divisor = augmented[column][column];
    for (let index = column; index <= size; index += 1) augmented[column][index] /= divisor;
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = augmented[row][column];
      if (factor === 0) continue;
      for (let index = column; index <= size; index += 1) augmented[row][index] -= factor * augmented[column][index];
    }
  }
  return augmented.map((row) => row[size]);
}

export function fitRidgeHead({ featureNames, rows, targetKey, alpha = 1 }) {
  if (!Array.isArray(featureNames) || !featureNames.length || rows.length < 2) {
    throw new Error('Ridge training requires feature names and at least two rows.');
  }
  if (!Number.isFinite(Number(alpha)) || Number(alpha) < 0) throw new Error('Ridge alpha must be non-negative.');
  const width = featureNames.length;
  const means = Array.from({ length: width }, (_, index) => (
    rows.reduce((sum, row) => sum + finite(row.features?.[featureNames[index]]), 0) / rows.length
  ));
  const scales = Array.from({ length: width }, (_, index) => {
    const variance = rows.reduce((sum, row) => {
      const delta = finite(row.features?.[featureNames[index]]) - means[index];
      return sum + delta * delta;
    }, 0) / rows.length;
    return Math.sqrt(variance) < 1e-9 ? 1 : Math.sqrt(variance);
  });
  const targets = rows.map((row) => finite(row[targetKey]));
  const targetMean = targets.reduce((sum, value) => sum + value, 0) / targets.length;
  const matrix = Array.from({ length: width }, () => Array(width).fill(0));
  const vector = Array(width).fill(0);
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const standardized = featureNames.map((name, index) => (
      (finite(rows[rowIndex].features?.[name]) - means[index]) / scales[index]
    ));
    for (let left = 0; left < width; left += 1) {
      vector[left] += standardized[left] * (targets[rowIndex] - targetMean);
      for (let right = 0; right < width; right += 1) matrix[left][right] += standardized[left] * standardized[right];
    }
  }
  for (let index = 0; index < width; index += 1) matrix[index][index] += Number(alpha);
  const coefficients = solveLinearSystem(matrix, vector);
  return {
    featureNames,
    means,
    scales,
    coefficients,
    intercept: targetMean,
    alpha: Number(alpha),
    targetKey,
    targetMean,
    trainingRows: rows.length
  };
}

export function predictRidgeHead(head, features) {
  if (!head?.featureNames?.length) throw new Error('Sensitivity model head is missing.');
  const standardizedSum = head.featureNames.reduce((sum, name, index) => {
    const scale = head.scales[index] || 1;
    return sum + ((finite(features[name]) - head.means[index]) / scale) * head.coefficients[index];
  }, 0);
  return head.intercept + standardizedSum;
}

export function sensitivityCrf(rawCrf, { offset = 0, minCrf = 16, maxCrf = 28 } = {}) {
  const rounded = Math.round((finite(rawCrf) + finite(offset)) / 2) * 2;
  return Math.min(maxCrf, Math.max(minCrf, rounded));
}

export function predictSensitivityCrf(model, input, objective = 'qualityFloor') {
  const head = model?.heads?.[objective];
  if (!head) throw new Error(`Sensitivity model does not provide the ${objective} objective.`);
  const features = buildSensitivityFeatures(input);
  const rawCrf = predictRidgeHead(head, features);
  return {
    rawCrf,
    crf: sensitivityCrf(rawCrf, head),
    objective,
    features,
    measuredAttributes: deriveCompressionAttributes(input.features),
    attributeSummary: measuredAttributeSummary(input.features)
  };
}

export function recommendSensitivityParameters({
  kind,
  features,
  metadata,
  inference = null,
  semanticModel = null,
  model,
  objective = 'qualityFloor',
  goal = 'balanced',
  resolution = 'original'
}) {
  if (kind !== 'video') throw new Error('壓縮敏感度模型目前只支援影片。');
  if (goal !== 'balanced') throw new Error('壓縮敏感度 v1 只在 balanced 目標下完成校準。');
  if (resolution !== 'original') throw new Error('壓縮敏感度 v1 只在原始解析度下完成校準。');
  const head = model?.heads?.[objective];
  if (!head) throw new Error(`Sensitivity model does not provide the ${objective} objective.`);
  const semanticFeatureLabels = head.featureNames
    .filter((name) => name.startsWith('semanticScore:'))
    .map((name) => name.slice('semanticScore:'.length));
  let effectiveInference = inference;
  if (semanticFeatureLabels.length) {
    if (!semanticModel?.classifier || !Array.isArray(semanticModel.labels)) {
      throw new Error('learned-semantic sensitivity head requires its measured-feature semanticModel.');
    }
    if (head.semanticModelId && head.semanticModelId !== semanticModel.modelId) {
      throw new Error('Sensitivity head and semanticModel IDs do not match.');
    }
    const missingLabels = semanticFeatureLabels.filter((label) => !semanticModel.labels.includes(label));
    if (missingLabels.length) throw new Error(`Semantic model is missing labels: ${missingLabels.join(', ')}`);
    effectiveInference = measuredFeatureSemanticInference(semanticModel, features);
  }
  const prediction = predictSensitivityCrf(model, { features, metadata, inference: effectiveInference }, objective);
  const audioBitrate = metadata.hasAudio ? 128 : null;
  const objectiveLabel = objective === 'equalSize' ? '同尺寸画质' : '画质门槛下文件大小';
  return {
    mediaKind: 'video',
    codec: 'libx264',
    container: 'mp4',
    crf: prediction.crf,
    preset: 'medium',
    pixelFormat: 'yuv420p',
    audioBitrate,
    scale: null,
    faststart: true,
    model: model.modelId,
    strategy: 'sensitivity',
    scenario: 'compression_sensitivity',
    scenarioLabel: '壓縮敏感度預測',
    semanticLabel: effectiveInference?.label || null,
    semanticConfidence: finite(effectiveInference?.confidence),
    frameAgreement: effectiveInference?.frameAgreement ?? null,
    compressionAttributes: prediction.measuredAttributes,
    sensitivity: {
      objective,
      objectiveLabel,
      rawCrf: prediction.rawCrf,
      predictedCrf: prediction.crf,
      offset: head.offset ?? 0,
      trainingRows: head.trainingRows,
      evidenceScope: model.evidenceScope || 'development-only'
    },
    decision: {
      numericAuthority: 'learned-ridge-policy',
      objective,
      featureNames: head.featureNames,
      semanticFeatureSource: semanticFeatureLabels.length ? 'measured-feature-softmax' : null,
      measuredAttributeSummary: prediction.attributeSummary
    },
    reasons: [
      `輕量回歸模型以「${objectiveLabel}」為目標，預測 CRF ${prediction.crf}。`,
      `輸入包含 v4 實測特徵${semanticFeatureLabels.length ? '、measured-feature softmax 語義分數' : ''}；最終大小與畫質仍由 FFmpeg 編碼後驗證。`,
      `實測壓縮屬性：${prediction.attributeSummary}。`,
      audioBitrate ? '音軌採用 AAC 128 kbps。' : '輸入沒有音軌。'
    ]
  };
}

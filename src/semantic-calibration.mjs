export const SEMANTIC_MEASURED_FEATURE_NAMES = Object.freeze([
  'motion',
  'sceneCutRatio',
  'complexity',
  'edgeRatio',
  'textRisk',
  'darkRatio',
  'noise',
  'contrast',
  'entropy'
]);

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function softmax(logits) {
  const maximum = Math.max(...logits);
  const exponentials = logits.map((value) => Math.exp(value - maximum));
  const total = exponentials.reduce((sum, value) => sum + value, 0);
  return exponentials.map((value) => value / total);
}

export function fitSoftmaxClassifier({
  featureNames = SEMANTIC_MEASURED_FEATURE_NAMES,
  rows,
  labels,
  l2 = 0.01,
  epochs = 800,
  learningRate = 0.05
}) {
  if (!Array.isArray(rows) || rows.length < labels.length || !labels.length) {
    throw new Error('Softmax training requires enough rows and a non-empty label list.');
  }
  if (!Number.isFinite(l2) || l2 < 0 || !Number.isInteger(epochs) || epochs < 1 || !(learningRate > 0)) {
    throw new Error('Invalid softmax hyperparameters.');
  }
  const width = featureNames.length;
  const means = Array.from({ length: width }, (_, index) => (
    rows.reduce((sum, row) => sum + finite(row.features[featureNames[index]]), 0) / rows.length
  ));
  const scales = Array.from({ length: width }, (_, index) => {
    const variance = rows.reduce((sum, row) => {
      const delta = finite(row.features[featureNames[index]]) - means[index];
      return sum + delta * delta;
    }, 0) / rows.length;
    return Math.sqrt(variance) < 1e-9 ? 1 : Math.sqrt(variance);
  });
  const inputs = rows.map((row) => featureNames.map((name, index) => (
    (finite(row.features[name]) - means[index]) / scales[index]
  )));
  const targets = rows.map((row) => {
    const index = labels.indexOf(row.label);
    if (index < 0) throw new Error(`Unsupported semantic label: ${row.label}`);
    return index;
  });
  const classCounts = Array(labels.length).fill(0);
  for (const target of targets) classCounts[target] += 1;
  const weights = Array.from({ length: width }, () => Array(labels.length).fill(0));
  const bias = classCounts.map((count) => Math.log((count + 1) / (rows.length + labels.length)));
  const momentW = Array.from({ length: width }, () => Array(labels.length).fill(0));
  const varianceW = Array.from({ length: width }, () => Array(labels.length).fill(0));
  const momentB = Array(labels.length).fill(0);
  const varianceB = Array(labels.length).fill(0);
  const beta1 = 0.9;
  const beta2 = 0.999;
  const epsilon = 1e-8;

  for (let epoch = 1; epoch <= epochs; epoch += 1) {
    const gradientW = Array.from({ length: width }, () => Array(labels.length).fill(0));
    const gradientB = Array(labels.length).fill(0);
    let loss = 0;
    for (let rowIndex = 0; rowIndex < inputs.length; rowIndex += 1) {
      const logits = labels.map((_, labelIndex) => (
        bias[labelIndex] + inputs[rowIndex].reduce((sum, value, featureIndex) => sum + value * weights[featureIndex][labelIndex], 0)
      ));
      const probabilities = softmax(logits);
      loss -= Math.log(Math.max(1e-12, probabilities[targets[rowIndex]]));
      for (let labelIndex = 0; labelIndex < labels.length; labelIndex += 1) {
        const error = probabilities[labelIndex] - Number(targets[rowIndex] === labelIndex);
        gradientB[labelIndex] += error / inputs.length;
        for (let featureIndex = 0; featureIndex < width; featureIndex += 1) {
          gradientW[featureIndex][labelIndex] += inputs[rowIndex][featureIndex] * error / inputs.length;
        }
      }
    }
    for (let featureIndex = 0; featureIndex < width; featureIndex += 1) {
      for (let labelIndex = 0; labelIndex < labels.length; labelIndex += 1) {
        const gradient = gradientW[featureIndex][labelIndex] + l2 * weights[featureIndex][labelIndex];
        momentW[featureIndex][labelIndex] = beta1 * momentW[featureIndex][labelIndex] + (1 - beta1) * gradient;
        varianceW[featureIndex][labelIndex] = beta2 * varianceW[featureIndex][labelIndex] + (1 - beta2) * gradient * gradient;
        const correctedMoment = momentW[featureIndex][labelIndex] / (1 - beta1 ** epoch);
        const correctedVariance = varianceW[featureIndex][labelIndex] / (1 - beta2 ** epoch);
        weights[featureIndex][labelIndex] -= learningRate * correctedMoment / (Math.sqrt(correctedVariance) + epsilon);
      }
    }
    for (let labelIndex = 0; labelIndex < labels.length; labelIndex += 1) {
      momentB[labelIndex] = beta1 * momentB[labelIndex] + (1 - beta1) * gradientB[labelIndex];
      varianceB[labelIndex] = beta2 * varianceB[labelIndex] + (1 - beta2) * gradientB[labelIndex] ** 2;
      const correctedMoment = momentB[labelIndex] / (1 - beta1 ** epoch);
      const correctedVariance = varianceB[labelIndex] / (1 - beta2 ** epoch);
      bias[labelIndex] -= learningRate * correctedMoment / (Math.sqrt(correctedVariance) + epsilon);
    }
    if (!Number.isFinite(loss)) throw new Error('Softmax training produced a non-finite loss.');
  }

  return {
    featureNames,
    labels,
    means,
    scales,
    weights,
    bias,
    hyperparameters: { l2, epochs, learningRate, optimizer: 'Adam' },
    trainingRows: rows.length
  };
}

export function predictSoftmaxClassifier(model, features) {
  if (!model?.labels?.length) throw new Error('Softmax model is missing.');
  const input = model.featureNames.map((name, index) => (
    (finite(features[name]) - model.means[index]) / model.scales[index]
  ));
  const logits = model.labels.map((_, labelIndex) => (
    model.bias[labelIndex] + input.reduce((sum, value, featureIndex) => sum + value * model.weights[featureIndex][labelIndex], 0)
  ));
  const probabilities = softmax(logits);
  return Object.fromEntries(model.labels.map((label, index) => [label, probabilities[index]]));
}

export function measuredFeatureSemanticInference(model, features = {}) {
  const measured = Object.fromEntries(SEMANTIC_MEASURED_FEATURE_NAMES.map((name) => [name, finite(features[name])]));
  const probabilities = predictSoftmaxClassifier(model.classifier, measured);
  const scores = model.labels.map((label) => ({ label, score: probabilities[label] })).sort((a, b) => b.score - a.score);
  return {
    label: scores[0].label,
    confidence: scores[0].score,
    frameAgreement: 1,
    frameCount: 1,
    scores,
    provider: 'measured-feature-softmax',
    modelId: model.modelId
  };
}

export function normalizeSemanticScores(inference, labels) {
  const source = new Map((inference?.scores || []).map((item) => [item.label, finite(item.score)]));
  if (inference?.label && !source.has(inference.label)) source.set(inference.label, finite(inference.confidence));
  const values = labels.map((label) => Math.max(0, source.get(label) || 0));
  const total = values.reduce((sum, value) => sum + value, 0) || 1;
  return Object.fromEntries(labels.map((label, index) => [label, values[index] / total]));
}

export function fuseSemanticProbabilities(modelArtsProbabilities, featureProbabilities, fusionWeight, labels) {
  const weight = Math.min(1, Math.max(0, finite(fusionWeight)));
  const fused = Object.fromEntries(labels.map((label) => [
    label,
    (1 - weight) * finite(modelArtsProbabilities?.[label]) + weight * finite(featureProbabilities?.[label])
  ]));
  const total = labels.reduce((sum, label) => sum + fused[label], 0) || 1;
  for (const label of labels) fused[label] /= total;
  return fused;
}

export function applySemanticCalibration(model, { features, inference }) {
  const featureOnly = measuredFeatureSemanticInference(model, features);
  const featureProbabilities = Object.fromEntries(featureOnly.scores.map((item) => [item.label, item.score]));
  const modelArtsProbabilities = normalizeSemanticScores(inference, model.labels);
  const probabilities = fuseSemanticProbabilities(
    modelArtsProbabilities,
    featureProbabilities,
    model.fusionWeight,
    model.labels
  );
  const ranked = model.labels.map((label) => ({ label, score: probabilities[label] })).sort((a, b) => b.score - a.score);
  return {
    label: ranked[0].label,
    confidence: ranked[0].score,
    frameAgreement: inference?.frameAgreement ?? 1,
    frameCount: inference?.frameCount || 1,
    scores: ranked,
    probabilities,
    provider: 'huawei-modelarts+measured-feature-calibration',
    modelId: model.modelId,
    serviceId: inference?.serviceId || null,
    calibration: {
      fusionWeight: model.fusionWeight,
      featureOnlyLabel: featureOnly.label,
      modelArtsLabel: inference?.label || null,
      evidenceScope: model.evidenceScope
    }
  };
}

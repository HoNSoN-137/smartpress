import assert from 'node:assert/strict';
import test from 'node:test';
import { COMPRESSION_ATTRIBUTE_LEVELS, deriveCompressionAttributes, measuredAttributeSummary } from '../src/compression-attributes.mjs';
import {
  applySemanticCalibration,
  fitSoftmaxClassifier,
  fuseSemanticProbabilities,
  measuredFeatureSemanticInference,
  predictSoftmaxClassifier
} from '../src/semantic-calibration.mjs';
import {
  MEASURED_FEATURE_NAMES,
  SEMANTIC_FEATURE_NAMES,
  buildSensitivityFeatures,
  fitRidgeHead,
  predictRidgeHead,
  recommendSensitivityParameters,
  sensitivityCrf,
  solveLinearSystem
} from '../src/sensitivity-policy.mjs';

const features = {
  motion: 0.04,
  complexity: 0.16,
  edgeRatio: 0.21,
  textRisk: 0.62,
  darkRatio: 0.72,
  noise: 0.08,
  contrast: 0.3,
  entropy: 0.55,
  sceneCutRatio: 0.06
};
const metadata = { duration: 12, width: 1280, height: 720, frameRate: 30, bitrate: 2_000_000, hasAudio: true };

test('measured compression attributes retain unknown provenance for unobserved semantics', () => {
  const result = deriveCompressionAttributes(features);
  assert.equal(result.schemaVersion, '2.0');
  assert.equal(result.source, 'measured-features');
  assert.equal(result.attributes.fineTexture.value, 'high');
  assert.equal(result.attributes.darkGradients.value, 'high');
  assert.equal(result.attributes.bandingRisk.value, 'high');
  for (const name of ['cameraShake', 'faces', 'crowd', 'foliage', 'water', 'screenContent']) {
    assert.equal(result.attributes[name].value, 'unknown');
    assert.equal(result.attributes[name].confidence, 0);
    assert.equal(result.attributes[name].source, 'unobserved');
  }
  assert.ok(COMPRESSION_ATTRIBUTE_LEVELS.includes(result.attributes.textDetail.value));
  assert.match(measuredAttributeSummary(features), /textDetail:high/);
});

test('sensitivity feature construction exposes measured and semantic inputs', () => {
  const input = buildSensitivityFeatures({
    features,
    metadata,
    inference: {
      label: 'text_screen',
      confidence: 0.8,
      frameAgreement: 0.67,
      scores: [{ label: 'text_screen', score: 0.8 }, { label: 'portrait', score: 0.2 }]
    }
  });
  assert.equal(input.inputBitrateMbps, 2);
  assert.equal(input['semanticScore:text_screen'], 0.8);
  assert.equal(input.semanticConfidence, 0.8);
  assert.equal(input.semanticFrameAgreement, 0.67);
  assert.ok(input.motionSquared > 0);
  assert.ok(input.darkLowContrast > 0);
  assert.equal(MEASURED_FEATURE_NAMES.length, 21);
  assert.equal(SEMANTIC_FEATURE_NAMES.length, 9);
});

test('linear solver and ridge head recover a simple target', () => {
  const solution = solveLinearSystem([[2, 1], [1, 3]], [5, 10]);
  assert.deepEqual(solution, [1, 3]);
  const head = fitRidgeHead({
    featureNames: ['x'],
    rows: [1, 2, 3, 4].map((x) => ({ features: { x }, target: 2 * x + 1 })),
    targetKey: 'target',
    alpha: 0.000001
  });
  assert.ok(Math.abs(predictRidgeHead(head, { x: 5 }) - 11) < 0.001);
});

test('CRF prediction rounds to encoder steps and clamps to supported bounds', () => {
  assert.equal(sensitivityCrf(20.4), 20);
  assert.equal(sensitivityCrf(21.6), 22);
  assert.equal(sensitivityCrf(35), 28);
  assert.equal(sensitivityCrf(10), 16);
  assert.equal(sensitivityCrf(20, { offset: 4 }), 24);
});

test('sensitivity recommendation is restricted to its calibrated production scope', () => {
  const head = fitRidgeHead({
    featureNames: ['motion'],
    rows: [
      { features: { motion: 0.01 }, target: 20 },
      { features: { motion: 0.02 }, target: 22 },
      { features: { motion: 0.03 }, target: 24 }
    ],
    targetKey: 'target',
    alpha: 1
  });
  const model = {
    modelId: 'test-sensitivity',
    heads: { qualityFloor: head },
    evidenceScope: 'test-only'
  };
  const recommendation = recommendSensitivityParameters({ kind: 'video', features, metadata, model, objective: 'qualityFloor' });
  assert.equal(recommendation.strategy, 'sensitivity');
  assert.equal(recommendation.codec, 'libx264');
  assert.equal(recommendation.audioBitrate, 128);
  assert.equal(recommendation.compressionAttributes.source, 'measured-features');
  assert.throws(() => recommendSensitivityParameters({ kind: 'image', features, metadata, model }), /只支持影片/);
  assert.throws(() => recommendSensitivityParameters({ kind: 'video', features, metadata, model, goal: 'smallest' }), /balanced/);
  assert.throws(() => recommendSensitivityParameters({ kind: 'video', features, metadata, model, resolution: '720' }), /原始分辨率/);
});

test('learned-semantic recommendations derive their own measured-feature probabilities', () => {
  const semanticModel = {
    modelId: 'test-semantic',
    labels: ['low', 'high'],
    classifier: {
      labels: ['low', 'high'],
      featureNames: ['motion'], means: [0], scales: [1],
      weights: [[0, 0]], bias: [Math.log(0.75), Math.log(0.25)]
    }
  };
  const inference = measuredFeatureSemanticInference(semanticModel, { motion: 0.5 });
  assert.equal(inference.label, 'low');
  assert.equal(inference.provider, 'measured-feature-softmax');
  const head = fitRidgeHead({
    featureNames: ['semanticScore:low'],
    rows: [
      { features: { 'semanticScore:low': 0.7 }, target: 20 },
      { features: { 'semanticScore:low': 0.8 }, target: 22 }
    ],
    targetKey: 'target',
    alpha: 1
  });
  const model = {
    modelId: 'test-learned-semantic',
    heads: { qualityFloor: { ...head, semanticModelId: semanticModel.modelId } }
  };
  const input = {
    kind: 'video', features, metadata, model,
    inference: { label: 'high', confidence: 0.9, scores: [{ label: 'high', score: 0.9 }] }
  };
  assert.throws(() => recommendSensitivityParameters(input), /requires its measured-feature semanticModel/);
  const recommendation = recommendSensitivityParameters({ ...input, semanticModel });
  assert.equal(recommendation.semanticLabel, 'low');
  assert.equal(recommendation.decision.semanticFeatureSource, 'measured-feature-softmax');
  assert.ok(recommendation.reasons.some((reason) => reason.includes('measured-feature softmax')));
  assert.ok(!recommendation.reasons.some((reason) => reason.includes('ModelArts 语义分数')));
  assert.throws(() => recommendSensitivityParameters({
    ...input,
    semanticModel: { ...semanticModel, modelId: 'other-semantic' }
  }), /IDs do not match/);
});

test('softmax classifier learns measured features and score fusion respects its weight', () => {
  const rows = [
    { label: 'low', features: { x: 0 } },
    { label: 'low', features: { x: 0.1 } },
    { label: 'high', features: { x: 0.9 } },
    { label: 'high', features: { x: 1 } }
  ];
  const classifier = fitSoftmaxClassifier({ featureNames: ['x'], rows, labels: ['low', 'high'], l2: 0.01, epochs: 400 });
  const probabilities = predictSoftmaxClassifier(classifier, { x: 0.05 });
  assert.ok(probabilities.low > probabilities.high);
  assert.ok(Math.abs(probabilities.low + probabilities.high - 1) < 1e-9);
  const fused = fuseSemanticProbabilities({ low: 1, high: 0 }, { low: 0, high: 1 }, 0.25, ['low', 'high']);
  assert.deepEqual(fused, { low: 0.75, high: 0.25 });
});

test('semantic calibration keeps inference frame agreement and exposes fusion evidence', () => {
  const classifier = fitSoftmaxClassifier({
    featureNames: ['motion'],
    rows: [
      { label: 'low_motion', features: { motion: 0 } },
      { label: 'low_motion', features: { motion: 0.02 } },
      { label: 'high_motion', features: { motion: 0.12 } },
      { label: 'high_motion', features: { motion: 0.2 } }
    ],
    labels: ['low_motion', 'high_motion'],
    l2: 0.01,
    epochs: 300
  });
  const calibrated = applySemanticCalibration({
    modelId: 'test-calibration',
    labels: ['low_motion', 'high_motion'],
    fusionWeight: 0.5,
    classifier,
    evidenceScope: 'test-only'
  }, {
    features: { motion: 0.15 },
    inference: { label: 'high_motion', confidence: 0.8, frameAgreement: 0.67, frameCount: 3, scores: [{ label: 'high_motion', score: 0.8 }, { label: 'low_motion', score: 0.2 }] }
  });
  assert.equal(calibrated.label, 'high_motion');
  assert.equal(calibrated.frameAgreement, 0.67);
  assert.equal(calibrated.calibration.fusionWeight, 0.5);
  assert.equal(calibrated.calibration.modelArtsLabel, 'high_motion');
  assert.equal(calibrated.provider, 'huawei-modelarts+measured-feature-calibration');
});

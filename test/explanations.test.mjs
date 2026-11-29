import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCodecPolicy, selectCodecPolicy } from '../src/codec-policy.mjs';
import { buildGroundedExplanation } from '../src/explanations.mjs';
import { recommendModelArtsParameters } from '../src/modelarts-recommender.mjs';
import { normalizeStructuredSemantics } from '../src/semantic-schema.mjs';
import { recommendTargetSizeParameters } from '../src/target-size.mjs';

function baseJob() {
  const inference = {
    label: 'text_screen',
    confidence: 0.9,
    frameCount: 1,
    frameAgreement: 1,
    provider: 'huawei-modelarts',
    modelId: 'model-test',
    semanticProfile: normalizeStructuredSemantics({
      attributes: { textDetail: 'high' },
      risks: [{ id: 'text_edge_bleed', severity: 'high', evidence: '细小文字；CRF 12 不应该被执行' }],
      evidence: 'GOP 8 都不应该被执行',
      parameters: { crf: 12, gop: 8 }
    }, { label: 'text_screen', confidence: 0.9, provider: 'huawei-modelarts', modelId: 'model-test' })
  };
  const recommendation = recommendModelArtsParameters({
    kind: 'video',
    inference,
    metadata: { width: 1280, height: 720, duration: 6, hasAudio: true },
    goal: 'balanced',
    resolution: 'original'
  });
  return {
    kind: 'video',
    strategy: 'modelarts-only',
    goal: 'balanced',
    resolution: 'original',
    modelArts: inference,
    recommendation,
    analysis: { features: null },
    metrics: {
      ssim: 0.982,
      vmaf: 93,
      sizeReductionPercent: 41.2,
      compressedSize: 1000,
      encodingSeconds: 0.2,
      totalSeconds: 0.4
    },
    qualityLoop: {
      target: { ssim: 0.97, vmaf: 90, crfStep: 2 },
      adjusted: false,
      attempts: 1,
      history: []
    }
  };
}

test('grounded explanation copies only executed recommendation parameters', () => {
  const job = baseJob();
  const snapshot = structuredClone(job.recommendation);
  const explanation = buildGroundedExplanation(job);
  assert.deepEqual(job.recommendation, snapshot);
  assert.equal(explanation.parameters.crf, job.recommendation.crf);
  assert.equal(explanation.parameters.preset, job.recommendation.preset);
  assert.equal(explanation.parameters.audioBitrate, job.recommendation.audioBitrate);
  assert.equal(explanation.parameters.gop, undefined);
  assert.equal(explanation.parameters.bitrate, undefined);
  assert.equal(explanation.verification.passed, true);
  assert.equal(explanation.provenance.externalLlmUsed, false);
  assert.equal(explanation.measuredFeatures.length, 0);
  const serialized = JSON.stringify(explanation);
  assert.ok(!serialized.includes('CRF 12'));
  assert.ok(!serialized.includes('GOP 8'));
});

test('closed-loop explanations report the final CRF rather than the initial value', () => {
  const job = baseJob();
  job.initialRecommendation = { ...job.recommendation, crf: job.recommendation.crf + 2 };
  job.recommendation = { ...job.recommendation, crf: job.recommendation.crf };
  job.qualityLoop.adjusted = true;
  job.qualityLoop.attempts = 2;
  job.qualityLoop.reason = '首次編码未达画质门槛。';
  const explanation = buildGroundedExplanation(job);
  const crfEvidence = explanation.parameterEvidence.filter((item) => item.parameter === 'crf');
  assert.equal(crfEvidence[0].value, job.initialRecommendation.crf);
  assert.equal(crfEvidence[0].basis, 'rule-engine');
  assert.equal(crfEvidence.at(-1).value, job.recommendation.crf);
  assert.equal(crfEvidence.at(-1).basis, 'quality-closed-loop');
  assert.equal(explanation.refinement.adjusted, true);
});

test('unavailable VMAF is reported as unmeasured rather than zero or failed', () => {
  const job = baseJob();
  job.metrics.vmaf = null;
  const explanation = buildGroundedExplanation(job);
  assert.equal(explanation.verification.vmafMeasured, false);
  assert.equal(explanation.verification.measured.vmaf, null);
  assert.equal(explanation.verification.passed, true);
  assert.ok(!explanation.limitations.some((item) => item.includes('VMAF 未达标')));
});

test('explanation distinguishes label priors from provider observations', () => {
  const job = baseJob();
  job.modelArts.semanticProfile.source = 'label-prior';
  job.modelArts.semanticProfile.risks = job.modelArts.semanticProfile.risks.map((risk) => ({ ...risk, basis: 'label-prior' }));
  const explanation = buildGroundedExplanation(job);
  assert.equal(explanation.provenance.semanticAuthority, 'label-prior');
  assert.ok(explanation.limitations.some((item) => item.includes('类别先验')));
});

test('target-size explanation reports executed ABR parameters and actual size verification', () => {
  const job = baseJob();
  job.goal = 'target';
  job.targetSizeBytes = 2 * 1024 * 1024;
  job.recommendation = recommendTargetSizeParameters({
    baseRecommendation: job.recommendation,
    metadata: { width: 1280, height: 720, duration: 6, hasAudio: true },
    targetSizeBytes: job.targetSizeBytes
  });
  job.sizeLoop = {
    targetBytes: job.targetSizeBytes,
    attempts: 1,
    adjusted: false,
    met: true,
    qualityPassed: true,
    reason: '首次編码已符合目标大小及画质门槛。',
    history: []
  };
  const explanation = buildGroundedExplanation(job);
  assert.equal(explanation.parameters.crf, undefined);
  assert.equal(explanation.parameters.rateControl, 'two-pass-abr');
  assert.equal(explanation.parameters.bitrateKbps, job.recommendation.bitrateKbps);
  assert.equal(explanation.sizeVerification.passed, true);
  assert.equal(explanation.provenance.parameterAuthority, 'recommendation-and-size-loop');
  assert.ok(explanation.summary.includes('Two-pass ABR'));
});

test('codec auto explanation includes the selected codec and automatic-selection evidence', () => {
  const job = baseJob();
  const policy = selectCodecPolicy({
    profile: 'compatibility',
    requestedCodec: 'auto',
    availableEncoders: new Set(['libx264'])
  });
  job.recommendation = applyCodecPolicy(job.recommendation, policy);
  const explanation = buildGroundedExplanation(job);
  const codecEvidence = explanation.parameterEvidence.find((item) => item.parameter === 'codec');
  assert.equal(codecEvidence.basis, 'codec-policy');
  assert.equal(codecEvidence.value, 'libx264');
  assert.ok(codecEvidence.evidence.some((text) => text.includes('兼容性优先')));
  assert.ok(codecEvidence.evidence.some((text) => text.includes('自动选择')));
  assert.ok(codecEvidence.evidence.some((text) => text.includes('H.264')));
});

test('manual AV1 explanation records the override and CPU compatibility limitation', () => {
  const job = baseJob();
  const policy = selectCodecPolicy({
    profile: 'storage',
    requestedCodec: 'av1',
    availableEncoders: new Set(['libx264', 'libsvtav1'])
  });
  job.recommendation = applyCodecPolicy(job.recommendation, policy);
  const explanation = buildGroundedExplanation(job);
  const codecEvidence = explanation.parameterEvidence.find((item) => item.parameter === 'codec');
  assert.equal(codecEvidence.value, 'libsvtav1');
  assert.ok(codecEvidence.evidence.some((text) => text.includes('用户进阶指定')));
  assert.ok(explanation.limitations.some((text) => text.includes('AV1 CPU 编码时间')));
});

test('single-pass AV1 target-size explanation omits unsupported VBV parameters', () => {
  const job = baseJob();
  job.goal = 'target';
  job.targetSizeBytes = 2 * 1024 * 1024;
  const codecPolicy = selectCodecPolicy({
    profile: 'storage',
    requestedCodec: 'av1',
    metadata: { width: 1280, height: 720, duration: 6, hasAudio: true },
    targetSizeMode: true,
    availableEncoders: new Set(['libx264', 'libsvtav1'])
  });
  job.recommendation = recommendTargetSizeParameters({
    baseRecommendation: job.recommendation,
    metadata: { width: 1280, height: 720, duration: 6, hasAudio: true },
    targetSizeBytes: job.targetSizeBytes,
    codecPolicy
  });
  job.sizeLoop = {
    targetBytes: job.targetSizeBytes,
    attempts: 1,
    adjusted: false,
    met: true,
    qualityPassed: true,
    reason: '首次編码已符合目标大小及画质门槛。',
    history: []
  };
  const explanation = buildGroundedExplanation(job);
  assert.equal(explanation.parameters.rateControl, 'single-pass-abr');
  assert.equal(explanation.parameters.maxrateKbps, undefined);
  assert.equal(explanation.parameters.bufsizeKbps, undefined);
  assert.ok(explanation.summary.includes('单次 ABR'));
  assert.ok(explanation.summary.includes('核对实际大小'));
  assert.ok(explanation.limitations.some((text) => text.includes('AV1 CPU 编码时间')));
});

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { CompressionQueue } from '../src/compressor.mjs';
import { recommendHybridParameters } from '../src/hybrid-recommender.mjs';
import { normalizeModelArtsPrediction } from '../src/modelarts.mjs';
import { recommendParameters } from '../src/recommender.mjs';
import { createStore } from '../src/store.mjs';

const execFileAsync = promisify(execFile);
const metadata = { width: 1280, height: 720, duration: 6, hasAudio: true };
const features = { motion: 0.03, complexity: 0.12, textRisk: 0.2, edgeRatio: 0.2, darkRatio: 0.15, noise: 0.04, sceneCutRatio: 0.02 };

function inference(label, confidence = 0.9, frameAgreement = 1) {
  return { label, confidence, frameAgreement, frameCount: 3 };
}

test('aligned ModelArts semantics conservatively refine the v4 video recommendation', () => {
  const base = recommendParameters({ kind: 'video', features, metadata, goal: 'balanced' });
  const hybrid = recommendHybridParameters({ kind: 'video', features, metadata, goal: 'balanced', inference: inference('text_screen') });
  assert.equal(base.scenario, 'high_detail');
  assert.equal(hybrid.strategy, 'v4-modelarts');
  assert.equal(hybrid.semanticAlignment, 'aligned');
  assert.ok(hybrid.crf < base.crf);
  assert.equal(hybrid.preset, base.preset);
  assert.equal(hybrid.featureConfidence, base.confidence);
  assert.ok(hybrid.reasons.some((reason) => reason.includes('ModelArts')));
});

test('conflicting or low-confidence semantics do not override measured v4 features', () => {
  const base = recommendParameters({ kind: 'video', features, metadata, goal: 'balanced' });
  const conflict = recommendHybridParameters({ kind: 'video', features, metadata, goal: 'balanced', inference: inference('portrait') });
  const lowConfidence = recommendHybridParameters({ kind: 'video', features, metadata, goal: 'balanced', inference: inference('text_screen', 0.2) });
  assert.equal(conflict.semanticAlignment, 'conflict');
  assert.equal(conflict.semanticCrfDelta, 0);
  assert.equal(conflict.crf, base.crf);
  assert.equal(lowConfidence.semanticAlignment, 'low_confidence');
  assert.equal(lowConfidence.crf, base.crf);
});

test('hybrid image policy applies a bounded semantic quality adjustment', () => {
  const base = recommendParameters({ kind: 'image', features, metadata, goal: 'balanced' });
  const hybrid = recommendHybridParameters({ kind: 'image', features, metadata, goal: 'balanced', inference: inference('text_screen') });
  assert.ok(hybrid.quality > base.quality);
  assert.ok(hybrid.quality <= 95);
  assert.equal(hybrid.semanticQualityDelta, hybrid.quality - base.quality);
});

async function createHybridJob(directory) {
  const input = path.join(directory, 'sample.png');
  await execFileAsync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x180', '-frames:v', '1', input]);
  const store = await createStore(path.join(directory, 'data'));
  const job = await store.create({
    id: '00000000-0000-4000-8000-000000000097',
    originalName: 'sample.png',
    kind: 'image',
    goal: 'balanced',
    resolution: 'original',
    strategy: 'v4-modelarts',
    status: 'queued',
    stage: 'queued',
    progress: 0,
    inputPath: input,
    createdAt: new Date().toISOString()
  });
  return { job, store };
}

test('hybrid queue retains v4 features and completes real compression', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-hybrid-'));
  try {
    const { job, store } = await createHybridJob(directory);
    const queue = new CompressionQueue({
      store,
      enableVmaf: false,
      modelArtsClient: {
        predict: async () => normalizeModelArtsPrediction({ predicted_label: 'text_screen', scores: [['text_screen', 0.92], ['portrait', 0.08]] })
      }
    });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    assert.ok(completed.analysis.features);
    assert.equal(completed.modelArts.label, 'text_screen');
    assert.equal(completed.recommendation.strategy, 'v4-modelarts');
    assert.equal(completed.recommendation.model, 'smartpress-v4-modelarts-v2');
    assert.equal(completed.recommendation.semanticProfile.source, 'label-prior');
    assert.equal(completed.explanation.provenance.externalLlmUsed, false);
    assert.ok(completed.metrics.compressedSize > 0);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('hybrid inference failure does not fall back to a v4-only recommendation', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-hybrid-failure-'));
  try {
    const { job, store } = await createHybridJob(directory);
    const queue = new CompressionQueue({
      store,
      enableVmaf: false,
      modelArtsClient: { predict: async () => { throw new Error('ModelArts unavailable'); } }
    });
    await queue.process(job);
    const failed = store.get(job.id);
    assert.equal(failed.status, 'failed');
    assert.ok(failed.analysis.features);
    assert.equal(failed.recommendation, undefined);
    // 对外错误已脱敏：不暴露上游实现细节，但保留可理解的说明。
    assert.match(failed.error, /内容语义服务当前不可用/);
    assert.doesNotMatch(failed.error, /ModelArts|unavailable/);
    // 原始信息留在 errorDetail 供排查。
    assert.match(failed.errorDetail, /ModelArts unavailable/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

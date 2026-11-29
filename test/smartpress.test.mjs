import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { analyzeMedia } from '../src/analyzer.mjs';
import { CompressionQueue, needsQualityRefinement, refineVideoRecommendation } from '../src/compressor.mjs';
import { recommendParameters } from '../src/recommender.mjs';
import { createStore } from '../src/store.mjs';

const execFileAsync = promisify(execFile);

const baseFeatures = {
  motion: 0.03,
  complexity: 0.12,
  textRisk: 0.2,
  darkRatio: 0.15,
  noise: 0.04,
  sceneCutRatio: 0.02
};

const baseMetadata = {
  width: 1920,
  height: 1080,
  duration: 10,
  frameRate: 30,
  hasAudio: true
};

test('text-heavy video receives a more conservative CRF', () => {
  const normal = recommendParameters({ kind: 'video', features: baseFeatures, metadata: baseMetadata, goal: 'balanced' });
  const text = recommendParameters({ kind: 'video', features: { ...baseFeatures, textRisk: 0.8 }, metadata: baseMetadata, goal: 'balanced' });
  assert.ok(text.crf < normal.crf);
  assert.ok(text.reasons.some((reason) => reason.includes('文字')));
});

test('low-motion and general content receive distinct feature profiles', () => {
  const interview = recommendParameters({
    kind: 'video',
    features: { motion: 0.024, complexity: 0.026, textRisk: 0.242, darkRatio: 0.161, noise: 0.0004, sceneCutRatio: 0 },
    metadata: baseMetadata,
    goal: 'balanced'
  });
  const scenic = recommendParameters({
    kind: 'video',
    features: { motion: 0.062, complexity: 0.042, textRisk: 0.174, darkRatio: 0.082, noise: 0.0046, sceneCutRatio: 0 },
    metadata: baseMetadata,
    goal: 'balanced'
  });
  assert.equal(interview.scenario, 'low_motion');
  assert.equal(scenic.scenario, 'general');
});

test('quality goal preserves more detail than smallest goal', () => {
  const smallest = recommendParameters({ kind: 'video', features: baseFeatures, metadata: baseMetadata, goal: 'smallest' });
  const quality = recommendParameters({ kind: 'video', features: baseFeatures, metadata: baseMetadata, goal: 'quality' });
  assert.ok(quality.crf < smallest.crf);
});

test('mixed scenes use conservative segment features and expose confidence', () => {
  const recommendation = recommendParameters({
    kind: 'video',
    features: { motion: 0.08, complexity: 0.08, textRisk: 0.35, darkRatio: 0.3, noise: 0.03, sceneCutRatio: 0.5 },
    metadata: baseMetadata,
    goal: 'balanced',
    segments: [
      { frameCount: 1, features: { ...baseFeatures, motion: 0.01, complexity: 0.03, textRisk: 0.2, edgeRatio: 0.05 } },
      { frameCount: 1, features: { ...baseFeatures, motion: 0.01, complexity: 0.22, textRisk: 0.82, edgeRatio: 0.32, darkRatio: 0.2, noise: 0.01, sceneCutRatio: 0 } }
    ]
  });
  assert.equal(recommendation.mixedContent, true);
  assert.equal(recommendation.segmentCount, 2);
  assert.equal(recommendation.scenarioDistribution.length, 2);
  assert.ok(recommendation.policyFeatures.textRisk > 0.35);
  assert.ok(recommendation.confidence >= 35 && recommendation.confidence <= 96);
  assert.ok(recommendation.reasons.some((reason) => reason.includes('内容片段')));
});

test('quality policy triggers one conservative video refinement', () => {
  const metrics = { ssim: 0.95, vmaf: 85 };
  assert.equal(needsQualityRefinement(metrics, 'balanced'), true);
  const recommendation = refineVideoRecommendation({ crf: 23, reasons: [] }, 'balanced');
  assert.equal(recommendation.crf, 21);
  assert.ok(recommendation.reasons.some((reason) => reason.includes('重编')));
});

test('image recommendation respects requested resolution', () => {
  const recommendation = recommendParameters({ kind: 'image', features: baseFeatures, metadata: baseMetadata, goal: 'balanced', resolution: '720' });
  assert.equal(recommendation.format, 'webp');
  assert.equal(recommendation.scale, 'scale=-2:720');
});

test('image compression completes with an available encoder', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-image-test-'));
  try {
    const input = path.join(directory, 'sample.png');
    await execFileAsync('ffmpeg', [
      '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=320x180',
      '-frames:v', '1', input
    ]);

    const store = await createStore(path.join(directory, 'data'));
    const job = await store.create({
      id: '00000000-0000-4000-8000-000000000002',
      originalName: 'sample.png',
      kind: 'image',
      goal: 'balanced',
      resolution: 'original',
      status: 'queued',
      stage: 'queued',
      progress: 0,
      inputPath: input,
      createdAt: new Date().toISOString()
    });
    const queue = new CompressionQueue({ store, maxConcurrent: 1, enableVmaf: false });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    assert.ok(['webp', 'jpeg'].includes(completed.recommendation.format));
    assert.ok(completed.metrics.compressedSize > 0);
    assert.ok(completed.metrics.ssim !== null);
    assert.equal(completed.metrics.vmaf, null);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('video analysis, compression and quality verification complete', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-test-'));
  try {
    const input = path.join(directory, 'sample.mp4');
    await execFileAsync('ffmpeg', [
      '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24:duration=3',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3',
      '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast',
      '-c:a', 'aac', '-shortest', input
    ]);

    const analysis = await analyzeMedia(input, 'video');
    assert.ok(analysis.sampleCount >= 8);
    assert.equal(analysis.metadata.width, 320);
    assert.ok(analysis.features.complexity >= 0);
    assert.ok(analysis.sampleIntervalSeconds > 0 && analysis.sampleIntervalSeconds < 1);

    const store = await createStore(path.join(directory, 'data'));
    const job = await store.create({
      id: '00000000-0000-4000-8000-000000000001',
      originalName: 'sample.mp4',
      kind: 'video',
      goal: 'balanced',
      resolution: 'original',
      status: 'queued',
      stage: 'queued',
      progress: 0,
      inputPath: input,
      createdAt: new Date().toISOString()
    });
    const queue = new CompressionQueue({
      store,
      maxConcurrent: 1,
      enableVmaf: false,
      qualityTargets: { balanced: { ssim: 1.01, vmaf: null, crfStep: 2 } }
    });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    assert.ok(completed.analysis.segmentCount >= 1);
    assert.ok(completed.recommendation.crf >= 16);
    assert.equal(completed.qualityLoop.mode, 'fast');
    assert.equal(completed.metrics.qualitySampling.profile, 'fast');
    assert.equal(completed.qualityLoop.adjusted, true);
    assert.equal(completed.qualityLoop.attempts, 2);
    assert.ok(completed.initialRecommendation.crf > completed.recommendation.crf);
    assert.ok(completed.metrics.compressedSize > 0);
    assert.ok(completed.metrics.ssim !== null);
    assert.ok(completed.explanation.limitations.some((item) => item.includes('快速验证') && item.includes('VMAF')));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

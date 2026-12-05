import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { detectEncoders, probeMedia } from '../src/analyzer.mjs';
import { selectCodecPolicy } from '../src/codec-policy.mjs';
import { CompressionQueue } from '../src/compressor.mjs';
import { recommendParameters } from '../src/recommender.mjs';
import { createStore } from '../src/store.mjs';
import {
  adjustTargetSizeRecommendation,
  calculateTargetSizeBudget,
  minimumFeasibleTargetBytes,
  recommendTargetSizeParameters,
  targetSizeResult
} from '../src/target-size.mjs';

const execFileAsync = promisify(execFile);
const availableEncoders = await detectEncoders();
const features = { motion: 0.03, complexity: 0.12, textRisk: 0.2, edgeRatio: 0.2, darkRatio: 0.15, noise: 0.04, sceneCutRatio: 0.02 };
const metadata = { width: 1280, height: 720, duration: 600, frameRate: 30, hasAudio: true };

function baseRecommendation() {
  return recommendParameters({ kind: 'video', features, metadata, goal: 'balanced', resolution: 'original' });
}

test('target-size budget reserves safety margin and subtracts audio from total bitrate', () => {
  const targetSizeBytes = 50 * 1024 * 1024;
  const budget = calculateTargetSizeBudget({ durationSeconds: 600, targetSizeBytes, hasAudio: true });
  assert.equal(budget.workingSizeBytes, Math.floor(targetSizeBytes * 0.95));
  assert.equal(budget.audioBitrateKbps, 96);
  assert.equal(budget.videoBitrateKbps, Math.floor(budget.totalBitrateKbps - budget.audioBitrateKbps));
  assert.equal(budget.maxrateKbps, Math.ceil(budget.videoBitrateKbps * 1.25));
  assert.equal(budget.bufsizeKbps, Math.ceil(budget.videoBitrateKbps * 2));
});

test('target-size budget rejects a size that cannot support minimum video quality', () => {
  assert.throws(
    () => calculateTargetSizeBudget({ durationSeconds: 600, targetSizeBytes: 1024, hasAudio: false }),
    /目标文件太小/
  );
});

test('minimum feasible target grows with clip length', () => {
  // 128 kbps（80 影片 + 48 音轨）÷ 8 × 时长，再除以 0.95 安全边际
  assert.equal(minimumFeasibleTargetBytes({ durationSeconds: 120, hasAudio: true }), Math.ceil(16_000 * 120 / 0.95));
  assert.equal(minimumFeasibleTargetBytes({ durationSeconds: 120, hasAudio: false }), Math.ceil(10_000 * 120 / 0.95));
  assert.ok(minimumFeasibleTargetBytes({ durationSeconds: 247.714286, hasAudio: true }) > 1024 * 1024);
  assert.throws(() => minimumFeasibleTargetBytes({ durationSeconds: 0 }), /影片长度不足/);
});

test('target-size queue relaxes an impossible target to the feasible floor instead of failing', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-target-relax-test-'));
  try {
    const input = path.join(directory, 'long.mp4');
    await execFileAsync('ffmpeg', [
      '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=120',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=120',
      '-c:v', 'libx264', '-crf', '10', '-preset', 'veryfast',
      '-c:a', 'aac', '-shortest', input
    ]);

    const store = await createStore(path.join(directory, 'data'));
    const impossibleTargetBytes = 1024 * 1024;
    const job = await store.create({
      id: '00000000-0000-4000-8000-000000000099',
      originalName: 'long.mp4',
      kind: 'video',
      goal: 'target',
      targetSizeBytes: impossibleTargetBytes,
      resolution: 'original',
      strategy: 'features',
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
    assert.ok(completed.targetSizeBytes > impossibleTargetBytes);
    assert.equal(completed.targetSizeRelaxedFromBytes, impossibleTargetBytes);
    assert.equal(completed.sizeLoop.targetBytes, completed.targetSizeBytes);
    assert.equal(completed.sizeLoop.met, true);
    assert.ok(completed.metrics.compressedSize <= completed.targetSizeBytes);
    assert.ok(completed.explanation.parameterEvidence
      .find((item) => item.parameter === 'targetSizeMb')
      .evidence.some((text) => text.includes('已自动放宽')));
    assert.ok(completed.recommendation.reasons
      .some((text) => text.includes('已自动放宽')));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('target recommendation replaces CRF with two-pass ABR and explains the budget', () => {
  const recommendation = recommendTargetSizeParameters({
    baseRecommendation: baseRecommendation(),
    metadata,
    targetSizeBytes: 50 * 1024 * 1024
  });
  assert.equal(recommendation.codec, 'libx264');
  assert.equal(recommendation.rateControl, 'two-pass-abr');
  assert.equal('crf' in recommendation, false);
  assert.ok(recommendation.bitrateKbps > 0);
  assert.ok(recommendation.reasons.some((reason) => reason.includes('Two-pass ABR')));
  assert.ok(recommendation.reasons.some((reason) => reason.includes('安全空间')));
  assert.ok(!recommendation.reasons.some((reason) => /\bCRF\b|AAC 128/.test(reason)));
  assert.ok(recommendation.reasons.some((reason) => reason.includes('AAC 96 kbps')));
});

test('target recommendation lowers bitrate after an oversized result and can spend headroom on quality', () => {
  const recommendation = recommendTargetSizeParameters({
    baseRecommendation: baseRecommendation(),
    metadata,
    targetSizeBytes: 50 * 1024 * 1024
  });
  const smaller = adjustTargetSizeRecommendation(recommendation, { compressedSize: recommendation.targetSizeBytes * 1.2 });
  assert.ok(smaller.bitrateKbps < recommendation.bitrateKbps);
  assert.ok(smaller.reasons.at(-1).includes('超出目标'));

  const higherQuality = adjustTargetSizeRecommendation(recommendation, { compressedSize: recommendation.targetSizeBytes * 0.8 }, { improveQuality: true });
  assert.ok(higherQuality.bitrateKbps > recommendation.bitrateKbps);
  assert.ok(higherQuality.bitrateKbps <= recommendation.bitrateKbps * 1.25);
});

test('target-size storage auto uses H.265 two-pass ABR and exposes the codec reason', () => {
  const codecPolicy = selectCodecPolicy({
    profile: 'storage',
    requestedCodec: 'auto',
    metadata,
    targetSizeMode: true,
    availableEncoders
  });
  const recommendation = recommendTargetSizeParameters({
    baseRecommendation: baseRecommendation(),
    metadata,
    targetSizeBytes: 50 * 1024 * 1024,
    codecPolicy
  });
  assert.equal(recommendation.codec, 'libx265');
  assert.equal(recommendation.codecChoice, 'h265');
  assert.equal(recommendation.codecProfile, 'storage');
  assert.equal(recommendation.codecAuto, true);
  assert.equal(recommendation.rateControl, 'two-pass-abr');
  assert.equal('crf' in recommendation, false);
  assert.ok(recommendation.codecReason.includes('Two-pass ABR'));
  assert.ok(recommendation.reasons.some((reason) => reason.includes('存储优先')));
});

test('target-size manual SVT-AV1 uses single-pass ABR and verifies size without unsupported VBV flags', () => {
  const codecPolicy = selectCodecPolicy({
    profile: 'storage',
    requestedCodec: 'av1',
    metadata,
    targetSizeMode: true,
    availableEncoders: new Set(['libx264', 'libx265', 'libsvtav1'])
  });
  const recommendation = recommendTargetSizeParameters({
    baseRecommendation: baseRecommendation(),
    metadata,
    targetSizeBytes: 50 * 1024 * 1024,
    codecPolicy
  });
  assert.equal(recommendation.codec, 'libsvtav1');
  assert.equal(recommendation.codecChoice, 'av1');
  assert.equal(recommendation.codecAuto, false);
  assert.equal(recommendation.rateControl, 'single-pass-abr');
  assert.equal(recommendation.vbvSupported, false);
  assert.equal('crf' in recommendation, false);
  assert.ok(recommendation.codecReason.includes('单次 ABR'));
  assert.ok(recommendation.codecReason.includes('核对实际大小'));
  assert.equal(recommendation.maxrateKbps, null);
  assert.equal(recommendation.bufsizeKbps, null);
  const adjusted = adjustTargetSizeRecommendation(recommendation, {
    compressedSize: recommendation.targetSizeBytes * 1.2
  });
  assert.ok(adjusted.bitrateKbps < recommendation.bitrateKbps);
  assert.equal(adjusted.vbvSupported, false);
  assert.equal(adjusted.maxrateKbps, null);
  assert.equal(adjusted.bufsizeKbps, null);
});

test('target-size result compares actual bytes against the user limit', () => {
  const result = targetSizeResult({ compressedSize: 950 }, 1000);
  assert.equal(result.passed, true);
  assert.equal(result.remainingBytes, 50);
});

test('target-size queue runs real H.264 two-pass ABR and verifies the actual file limit', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-target-test-'));
  try {
    const input = path.join(directory, 'sample.mp4');
    await execFileAsync('ffmpeg', [
      '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=4',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4',
      '-c:v', 'libx264', '-crf', '10', '-preset', 'veryfast',
      '-c:a', 'aac', '-shortest', input
    ]);

    const store = await createStore(path.join(directory, 'data'));
    const targetSizeBytes = 400 * 1024;
    const job = await store.create({
      id: '00000000-0000-4000-8000-000000000003',
      originalName: 'sample.mp4',
      kind: 'video',
      goal: 'target',
      targetSizeBytes,
      resolution: 'original',
      strategy: 'features',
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
    assert.equal(completed.recommendation.rateControl, 'two-pass-abr');
    assert.equal(completed.recommendation.codec, 'libx264');
    assert.equal(completed.sizeLoop.attempts, 1);
    assert.equal(completed.sizeLoop.met, true);
    assert.ok(completed.metrics.compressedSize <= targetSizeBytes);
    assert.ok(completed.metrics.ssim !== null);
    assert.equal(completed.explanation.provenance.externalLlmUsed, false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

for (const config of [
  { codec: 'h265', choice: 'auto', requiredEncoder: 'libx265', rateControl: 'two-pass-abr', id: '00000000-0000-4000-8000-000000000031' },
  { codec: 'av1', choice: 'av1', requiredEncoder: 'libsvtav1', rateControl: 'single-pass-abr', id: '00000000-0000-4000-8000-000000000032' }
]) {
  test(`target-size queue runs real ${config.codec} ${config.rateControl} and verifies actual size`, { skip: !availableEncoders.has(config.requiredEncoder) }, async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), `smartpress-target-${config.codec}-test-`));
    try {
      const input = path.join(directory, 'sample.mp4');
      await execFileAsync('ffmpeg', [
        '-v', 'error', '-y',
        '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=4',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4',
        '-c:v', 'libx264', '-crf', '10', '-preset', 'veryfast',
        '-c:a', 'aac', '-shortest', input
      ]);

      const store = await createStore(path.join(directory, 'data'));
      const targetSizeBytes = 512 * 1024;
      const job = await store.create({
        id: config.id,
        originalName: 'sample.mp4',
        kind: 'video',
        goal: 'target',
        targetSizeBytes,
        codecProfile: 'storage',
        codecChoice: config.choice,
        resolution: 'original',
        strategy: 'features',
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
      assert.equal(completed.recommendation.codec, config.requiredEncoder);
      assert.equal(completed.recommendation.codecChoice, config.codec);
      assert.equal(completed.recommendation.rateControl, config.rateControl);
      if (config.codec === 'av1') {
        assert.equal(completed.recommendation.vbvSupported, false);
        assert.equal(completed.recommendation.maxrateKbps, null);
      }
      assert.ok(completed.sizeLoop.attempts >= 1 && completed.sizeLoop.attempts <= 2);
      assert.equal(completed.sizeLoop.met, true, JSON.stringify({
        targetBytes: targetSizeBytes,
        actualBytes: completed.metrics.compressedSize,
        attempts: completed.sizeLoop.attempts,
        history: completed.sizeLoop.history.map((item) => ({
          bitrateKbps: item.bitrateKbps,
          compressedSize: item.metrics.compressedSize,
          sizePassed: item.sizePassed
        }))
      }));
      assert.equal(completed.explanation.sizeVerification.passed, true);
      assert.ok(completed.metrics.ssim !== null);
      const outputProbe = await probeMedia(completed.outputPath);
      assert.equal(outputProbe.videoCodec, config.codec === 'h265' ? 'hevc' : 'av1');
      const codecEvidence = completed.explanation.parameterEvidence.find((item) => item.parameter === 'codec');
      assert.equal(codecEvidence.basis, 'codec-policy');
      assert.ok(codecEvidence.evidence.some((text) => text.includes(config.choice === 'auto' ? '自动选择' : '用户进阶指定')));
      assert.equal(completed.explanation.provenance.externalLlmUsed, false);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
}

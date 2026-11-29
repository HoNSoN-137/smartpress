import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { CompressionQueue } from '../src/compressor.mjs';
import { buildGroundedExplanation } from '../src/explanations.mjs';
import { sizeDelta } from '../src/metrics.mjs';
import { createStore } from '../src/store.mjs';

const execFileAsync = promisify(execFile);

test('sizeDelta reports real growth instead of clamping to zero', () => {
  const grown = sizeDelta(1_238_065, 1_935_342);
  assert.equal(grown.sizeGrowth, true);
  assert.ok(grown.sizeReductionPercent < 0);
  assert.ok(grown.expandedPercent > 56 && grown.expandedPercent < 57);

  const shrunk = sizeDelta(1_000_000, 250_000);
  assert.equal(shrunk.sizeGrowth, false);
  assert.equal(shrunk.sizeReductionPercent, 75);
  assert.equal(shrunk.expandedPercent, 0);
});

test('verification marks an enlarged output as a failed deliverable', () => {
  const job = {
    kind: 'video',
    goal: 'quality',
    strategy: 'features',
    targetSizeBytes: null,
    qualityLoop: { target: { ssim: 0.985, vmaf: 95, crfStep: 2 }, attempts: 1, adjusted: false },
    metrics: {
      originalSize: 1_238_065,
      compressedSize: 1_935_342,
      sizeReductionPercent: -56.32,
      sizeGrowth: true,
      expandedPercent: 56.32,
      ssim: 0.9932,
      vmaf: 88.93,
      encodingSeconds: 4.2
    },
    recommendation: { codec: 'libx264', crf: 18, preset: 'slow', pixelFormat: 'yuv420p', audioBitrate: null, scale: null },
    // 与 notes8 实测特征同型：暗部高、对比与熵极低。
    analysis: { features: { motion: 0.01, complexity: 0.002, textRisk: 0.001, darkRatio: 0.746, noise: 0.001, sceneCutRatio: 0, contrast: 0.0018, entropy: 0.116 } },    explanation: null
  };
  const explanation = buildGroundedExplanation(job);
  assert.equal(explanation.verification.sizeGrowth, true);
  assert.equal(explanation.verification.deliverablePassed, false);
  assert.ok(explanation.limitations.some((item) => item.includes('压缩后文件由')));
  assert.ok(explanation.limitations.some((item) => item.includes('暗部＋低对比')));
  assert.match(explanation.summary, /压缩后文件反而增大/);
});

test('queue exposes growth and refuses to call an enlarged result a success', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-expansion-'));
  try {
    const input = path.join(directory, 'flat.png');
    // 单色 PNG 体积极小，用高 webp 品质重新编码会得到更大的文件，正好触发 expansion guard。
    await execFileAsync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0x101010:size=640x360', '-frames:v', '1', input]);
    const store = await createStore(path.join(directory, 'data'));
    const job = await store.create({
      id: '00000000-0000-4000-8000-0000000000a1',
      originalName: 'flat.png',
      kind: 'image',
      goal: 'quality',
      resolution: 'original',
      strategy: 'features',
      status: 'queued',
      stage: 'queued',
      progress: 0,
      inputPath: input,
      createdAt: new Date().toISOString()
    });
    const queue = new CompressionQueue({ store, enableVmaf: false });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    const { metrics, explanation } = completed;
    assert.equal(typeof metrics.sizeGrowth, 'boolean');
    assert.equal(typeof metrics.sizeReductionPercent, 'number');
    if (metrics.sizeGrowth) {
      assert.ok(metrics.sizeReductionPercent < 0, '增长时必须输出负的缩减百分比');
      assert.equal(explanation.verification.deliverablePassed, false);
      assert.ok(explanation.limitations.some((item) => item.includes('压缩后文件由')));
    } else {
      assert.ok(metrics.sizeReductionPercent >= 0);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

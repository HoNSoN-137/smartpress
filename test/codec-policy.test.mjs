import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { detectEncoders, probeMedia } from '../src/analyzer.mjs';
import {
  applyCodecPolicy,
  CODECS,
  selectCodecPolicy
} from '../src/codec-policy.mjs';
import { CompressionQueue } from '../src/compressor.mjs';
import { recommendParameters } from '../src/recommender.mjs';
import { createStore } from '../src/store.mjs';

const execFileAsync = promisify(execFile);
const availableEncoders = await detectEncoders();
const features = { motion: 0.03, complexity: 0.12, textRisk: 0.2, edgeRatio: 0.2, darkRatio: 0.15, noise: 0.04, sceneCutRatio: 0.02 };
const metadata = { width: 1280, height: 720, duration: 6, hasAudio: true };

function baseRecommendation() {
  return recommendParameters({ kind: 'video', features, metadata, goal: 'balanced', resolution: 'original' });
}

test('compatibility profile with auto codec selects H.264', () => {
  const policy = selectCodecPolicy({ availableEncoders });
  assert.equal(policy.profile, 'compatibility');
  assert.equal(policy.codec, 'h264');
  assert.equal(policy.encoder, 'libx264');
  assert.equal(policy.auto, true);
  assert.equal(policy.rateControl, 'crf');
  assert.ok(policy.reason.includes('H.264'));
});

test('storage auto selects H.265 for long or high-motion content', () => {
  for (const candidate of [
    { ...metadata, duration: 900 },
    { ...metadata, duration: 60 },
    { ...metadata, width: 1920, height: 1080 }
  ]) {
    const policy = selectCodecPolicy({
      profile: 'storage',
      metadata: candidate,
      features: { ...features, motion: 0.2 },
      availableEncoders
    });
    assert.equal(policy.codec, 'h265');
    assert.equal(policy.auto, true);
    assert.ok(policy.reason.includes('H.265'));
  }
});

test('storage auto selects AV1 for short low-resolution low-motion content', () => {
  const policy = selectCodecPolicy({
    profile: 'storage',
    metadata: { ...metadata, width: 640, height: 360, duration: 60 },
    features: { ...features, motion: 0.03 },
    availableEncoders: new Set(['libx264', 'libx265', 'libsvtav1'])
  });
  assert.equal(policy.codec, 'av1');
  assert.equal(policy.encoder, 'libsvtav1');
  assert.ok(policy.reason.includes('AV1'));
});

test('storage auto can use metadata without pretending to measure v4 motion', () => {
  const policy = selectCodecPolicy({
    profile: 'storage',
    metadata: { ...metadata, width: 640, height: 360, duration: 60 },
    features: null,
    availableEncoders: new Set(['libx264', 'libx265', 'libsvtav1'])
  });
  assert.equal(policy.codec, 'av1');
  assert.ok(policy.reason.includes('没有使用 v4 运动特征'));
});

test('manual H.265 and AV1 choices override automatic profile decisions', () => {
  const h265 = selectCodecPolicy({
    profile: 'compatibility',
    requestedCodec: 'h265',
    availableEncoders
  });
  assert.equal(h265.codec, 'h265');
  assert.equal(h265.auto, false);
  assert.ok(h265.reason.includes('用户进阶指定'));

  const av1 = selectCodecPolicy({
    profile: 'compatibility',
    requestedCodec: 'av1',
    availableEncoders: new Set(['libx264', 'libaom-av1'])
  });
  assert.equal(av1.codec, 'av1');
  assert.equal(av1.encoder, 'libaom-av1');
  assert.equal(av1.auto, false);
});

test('manual unavailable codec fails explicitly instead of silently falling back', () => {
  assert.throws(
    () => selectCodecPolicy({
      requestedCodec: 'av1',
      availableEncoders: new Set(['libx264', 'libx265'])
    }),
    /FFmpeg 未提供所选的 AV1 编码器/
  );
});

test('automatic selection may fall back when its preferred encoder is unavailable', () => {
  const policy = selectCodecPolicy({
    profile: 'compatibility',
    requestedCodec: 'auto',
    availableEncoders: new Set(['libx265'])
  });
  assert.equal(policy.codec, 'h265');
  assert.equal(policy.auto, true);
  assert.ok(policy.reason.includes('已退回 H.265'));
});

test('codec policy applies bounded CRF mapping and removes stale numeric reasons', () => {
  const base = baseRecommendation();
  base.reasons.push('语义策略表将 CRF 设为 22、Preset 设为 medium。');
  const policy = selectCodecPolicy({
    profile: 'storage',
    requestedCodec: 'h265',
    availableEncoders
  });
  const recommendation = applyCodecPolicy(base, policy);
  assert.equal(recommendation.codec, 'libx265');
  assert.equal(recommendation.codecChoice, 'h265');
  assert.equal(recommendation.codecProfile, 'storage');
  assert.equal(recommendation.codecAuto, false);
  assert.equal(recommendation.crf, Math.min(CODECS.h265.maxCrf, base.crf + CODECS.h265.crfOffset));
  assert.equal(recommendation.preset, 'medium');
  assert.equal(recommendation.rateControl, 'crf');
  assert.ok(!recommendation.reasons.some((reason) => reason.includes('CRF 设为 22')));
  assert.ok(recommendation.reasons.some((reason) => reason.includes('用户进阶指定')));
});

for (const codec of ['h264', 'h265', 'av1']) {
  const profile = CODECS[codec];
  const encoder = profile.encoders.find((candidate) => availableEncoders.has(candidate));
  test(`queue completes real ${profile.label} compression with codec-policy evidence`, { skip: !encoder }, async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), `smartpress-${codec}-policy-test-`));
    try {
      const input = path.join(directory, 'sample.mp4');
      await execFileAsync('ffmpeg', [
        '-v', 'error', '-y',
        '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24:duration=2',
        '-c:v', 'libx264', '-crf', '10', '-preset', 'veryfast',
        '-pix_fmt', 'yuv420p', input
      ]);
      const store = await createStore(path.join(directory, 'data'));
      const isDefault = codec === 'h264';
      const job = await store.create({
        id: codec === 'h264' ? '00000000-0000-4000-8000-000000000021' : codec === 'h265' ? '00000000-0000-4000-8000-000000000022' : '00000000-0000-4000-8000-000000000023',
        originalName: 'sample.mp4',
        kind: 'video',
        goal: 'balanced',
        codecProfile: isDefault ? 'compatibility' : 'storage',
        codecChoice: isDefault ? 'auto' : codec,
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
      assert.equal(completed.recommendation.codec, encoder);
      assert.equal(completed.recommendation.codecChoice, codec);
      assert.equal(completed.recommendation.codecAuto, isDefault);
      assert.equal(completed.analysis.metadata.videoCodec, 'h264');
      const outputProbe = await probeMedia(completed.outputPath);
      assert.equal(outputProbe.videoCodec, codec === 'h264' ? 'h264' : codec === 'h265' ? 'hevc' : 'av1');
      assert.ok(completed.metrics.compressedSize > 0);
      assert.notEqual(completed.metrics.ssim, null);
      assert.equal(completed.explanation.parameters.codec, encoder);
      assert.ok(completed.explanation.parameterEvidence.some((item) => item.parameter === 'codec' && item.basis === 'codec-policy'));
      assert.ok(completed.explanation.parameterEvidence.find((item) => item.parameter === 'codec').evidence.some((text) => (
        isDefault ? text.includes('自动选择') : text.includes('用户进阶指定')
      )));
      assert.equal(completed.explanation.provenance.externalLlmUsed, false);
      if (codec === 'av1') {
        assert.ok(completed.explanation.limitations.some((item) => item.includes('AV1 CPU 编码时间')));
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
}

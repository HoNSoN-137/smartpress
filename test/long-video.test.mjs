import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { analyzeMedia, extractInferenceFrames, probeMedia } from '../src/analyzer.mjs';
import { buildLongQualitySegments, calculateMetrics } from '../src/metrics.mjs';

const execFileAsync = promisify(execFile);

function assertClose(actual, expected, tolerance = 0.001) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);
}

test('fast and full quality profiles expose their sampling tradeoff', () => {
  const fast = buildLongQualitySegments(247.714286, 247.714286, 'fast');
  const full = buildLongQualitySegments(247.714286, 247.714286, 'full');
  assert.equal(fast.length, 3);
  assert.equal(full.length, 6);
  assert.ok(fast.every((segment) => segment.endSeconds - segment.startSeconds <= 10.001));
  assert.ok(full.every((segment) => segment.endSeconds - segment.startSeconds <= 30.001));
});

test('ten-minute video uses uniform frame and quality samples', { timeout: 120000 }, async (t) => {
  const { stdout: filters } = await execFileAsync('ffmpeg', ['-hide_banner', '-filters']);
  if (!filters.includes('libvmaf')) {
    t.skip('FFmpeg does not provide libvmaf');
    return;
  }

  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-long-video-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const original = path.join(directory, 'original.mp4');
  const compressed = path.join(directory, 'compressed.mp4');
  const durationSeconds = 600;

  await execFileAsync('ffmpeg', [
    '-v', 'error', '-y',
    '-f', 'lavfi', '-i', `testsrc2=size=160x90:rate=1:duration=${durationSeconds}`,
    '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '16',
    '-pix_fmt', 'yuv420p', '-an', original
  ]);
  await execFileAsync('ffmpeg', [
    '-v', 'error', '-y',
    '-i', original,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '32',
    '-pix_fmt', 'yuv420p', '-an', compressed
  ]);

  const [originalProbe, compressedProbe] = await Promise.all([
    probeMedia(original),
    probeMedia(compressed)
  ]);
  assert.ok(originalProbe.duration > 90);

  const analysis = await analyzeMedia(original, 'video');
  assert.equal(analysis.sampleCount, 12);
  assert.equal(analysis.sampleTimestamps.length, 12);
  assert.equal(analysis.samplingStrategy, 'uniform-adaptive');
  assertClose(analysis.sampledDurationSeconds, originalProbe.duration);
  assertClose(analysis.sampleIntervalSeconds, originalProbe.duration / 12);
  for (let index = 1; index < analysis.sampleTimestamps.length; index += 1) {
    assert.ok(analysis.sampleTimestamps[index] > analysis.sampleTimestamps[index - 1]);
  }
  const lastTimestamp = analysis.sampleTimestamps.at(-1);
  assert.ok(lastTimestamp > originalProbe.duration * 0.95);
  assert.ok(originalProbe.duration - lastTimestamp < analysis.sampleIntervalSeconds);
  assertClose(analysis.segments.at(-1).endSeconds, originalProbe.duration);

  const inferenceFrames = await extractInferenceFrames(original, 'video', originalProbe);
  assert.equal(inferenceFrames.length, 6);
  assert.ok(inferenceFrames[0].timestampSeconds > 0);
  assert.ok(inferenceFrames.at(-1).timestampSeconds < originalProbe.duration);
  assert.ok(inferenceFrames.at(-1).timestampSeconds > originalProbe.duration * 0.8);

  const metrics = await calculateMetrics({ original, compressed, originalProbe, compressedProbe });
  assert.ok(Number.isFinite(metrics.ssim));
  assert.ok(Number.isFinite(metrics.vmaf));
  assert.equal(metrics.originalSize, originalProbe.size);
  assert.equal(metrics.compressedSize, compressedProbe.size);
  assert.equal(metrics.originalDuration, originalProbe.duration);
  assert.equal(metrics.compressedDuration, compressedProbe.duration);
  assert.equal(metrics.originalBitrate, originalProbe.bitrate);
  assert.equal(metrics.compressedBitrate, compressedProbe.bitrate);

  const sampling = metrics.qualitySampling;
  assert.equal(sampling.strategy, 'uniform-segmented');
  assert.equal(sampling.segmentCount, 6);
  assert.equal(sampling.segments.length, 6);
  assertClose(sampling.measuredDurationSeconds, 180);
  assertClose(sampling.coveragePercent, 30);
  assert.equal(sampling.segments[0].startSeconds, 0);
  assert.ok(originalProbe.duration - sampling.segments.at(-1).endSeconds < 10);
  for (const [index, segment] of sampling.segments.entries()) {
    assert.ok(segment.endSeconds > segment.startSeconds);
    assert.ok(segment.endSeconds - segment.startSeconds <= 30);
    assert.ok(Number.isFinite(segment.ssim));
    assert.ok(Number.isFinite(segment.vmaf));
    if (index > 0) assert.ok(segment.startSeconds > sampling.segments[index - 1].endSeconds);
  }

  for (const metric of ['ssim', 'vmaf']) {
    const weighted = sampling.segments.reduce(
      (total, segment) => total + segment[metric] * (segment.endSeconds - segment.startSeconds),
      0
    ) / sampling.measuredDurationSeconds;
    assertClose(metrics[metric], weighted, 1e-9);
  }

  const fastMetrics = await calculateMetrics({
    original,
    compressed,
    originalProbe,
    compressedProbe,
    qualityMode: 'fast',
    vmafThreads: 2
  });
  assert.ok(Number.isFinite(fastMetrics.ssim));
  assert.ok(Number.isFinite(fastMetrics.vmaf));
  assert.equal(fastMetrics.qualitySampling.profile, 'fast');
  assert.equal(fastMetrics.qualitySampling.segmentCount, 3);
  assert.equal(fastMetrics.qualitySampling.vmafThreads, 2);
  assert.equal(fastMetrics.qualitySampling.vmafFrameSubsample, 2);
  assertClose(fastMetrics.qualitySampling.measuredDurationSeconds, 30);
  assertClose(fastMetrics.qualitySampling.coveragePercent, 5);

  const missingFfmpeg = path.join(directory, 'missing-ffmpeg');
  await assert.rejects(
    analyzeMedia(original, 'video', { ffmpegPath: missingFfmpeg }),
    /长影片于 .* 秒抽帧失败/
  );
});

test('failed long-video quality samples return null and retain failure records', async () => {
  const originalProbe = { duration: 600, size: 1000, bitrate: 100, frameRate: 1 };
  const compressedProbe = { duration: 600, size: 800, bitrate: 80, frameRate: 1 };
  const metrics = await calculateMetrics({
    original: '/missing/original.mp4',
    compressed: '/missing/compressed.mp4',
    originalProbe,
    compressedProbe,
    ffmpegPath: '/missing/smartpress-test-ffmpeg'
  });

  assert.equal(metrics.ssim, null);
  assert.equal(metrics.vmaf, null);
  assert.equal(metrics.qualitySampling.segmentCount, 0);
  assert.equal(metrics.qualitySampling.measuredDurationSeconds, 0);
  assert.equal(metrics.qualitySampling.coveragePercent, 0);
  assert.equal(metrics.qualitySampling.failures.length, 6);
});

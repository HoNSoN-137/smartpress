import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const FULL_VIDEO_THRESHOLD_SECONDS = 90;
const DEFAULT_VMAF_THREADS = 2;

export const QUALITY_PROFILES = Object.freeze({
  fast: {
    label: '快速',
    maxSegments: 3,
    maxSegmentSeconds: 10,
    vmafFrameSubsample: 2
  },
  full: {
    label: '完整',
    maxSegments: 6,
    maxSegmentSeconds: 30,
    vmafFrameSubsample: 1
  }
});

function normalizeQualityMode(qualityMode) {
  return Object.hasOwn(QUALITY_PROFILES, qualityMode) ? qualityMode : 'full';
}

function normalizeVmafThreads(vmafThreads) {
  const value = Number(vmafThreads);
  return Number.isFinite(value) && value >= 1 ? Math.min(8, Math.trunc(value)) : DEFAULT_VMAF_THREADS;
}

function execute(command, args, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, ['-nostdin', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    const stderr = [];
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      child.kill('SIGKILL');
      reject(new Error('画质计算超时。'));
    }, timeoutMs);

    child.stderr.on('data', (chunk) => stderr.push(chunk));
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const output = Buffer.concat(stderr).toString('utf8');
      if (code === 0) resolve(output);
      else reject(new Error(output.trim() || `FFmpeg exited with code ${code}`));
    });
  });
}

function seekArguments(segment) {
  if (!segment) return [];
  return [
    '-ss', segment.startSeconds.toFixed(3),
    '-t', (segment.endSeconds - segment.startSeconds).toFixed(3)
  ];
}

async function calculateSsim(original, compressed, ffmpegPath, segment = null) {
  const output = await execute(ffmpegPath, [
    '-v', 'info',
    ...seekArguments(segment),
    '-i', compressed,
    ...seekArguments(segment),
    '-i', original,
    '-lavfi', '[0:v]setpts=PTS-STARTPTS[distorted];[1:v]setpts=PTS-STARTPTS[reference];[distorted][reference]ssim',
    '-f', 'null',
    '-'
  ]);
  const match = output.match(/All:([0-9.]+)/);
  return match ? Number(match[1]) : null;
}

function escapeFilterPath(value) {
  return value.replaceAll('\\', '\\\\').replaceAll(':', '\\:').replaceAll("'", "\\'").replaceAll(',', '\\,');
}

async function calculateVmaf(original, compressed, ffmpegPath, enabled, {
  segment = null,
  throwOnError = false,
  threads = DEFAULT_VMAF_THREADS,
  frameSubsample = 1
} = {}) {
  if (!enabled) return null;
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-vmaf-'));
  const reportPath = path.join(directory, 'report.json');
  const normalizedThreads = normalizeVmafThreads(threads);
  const normalizedSubsample = Number.isFinite(Number(frameSubsample)) && Number(frameSubsample) >= 1
    ? Math.trunc(Number(frameSubsample))
    : 1;
  try {
    await execute(ffmpegPath, [
      '-v', 'error',
      ...seekArguments(segment),
      '-i', compressed,
      ...seekArguments(segment),
      '-i', original,
      '-lavfi', `[0:v]setpts=PTS-STARTPTS[distorted];[1:v]setpts=PTS-STARTPTS[reference];[distorted][reference]libvmaf=n_threads=${normalizedThreads}:n_subsample=${normalizedSubsample}:log_fmt=json:log_path=${escapeFilterPath(reportPath)}`,
      '-f', 'null',
      '-'
    ], 180000);
    const report = JSON.parse(await readFile(reportPath, 'utf8'));
    const score = report.pooled_metrics?.vmaf?.mean ?? null;
    if (throwOnError && (typeof score !== 'number' || !Number.isFinite(score))) {
      throw new Error('FFmpeg VMAF 报告没有有效分数。');
    }
    return score;
  } catch (error) {
    if (throwOnError) throw error;
    return null;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function roundSeconds(value) {
  return Number(value.toFixed(3));
}

export function buildLongQualitySegments(originalDuration, compressedDuration, qualityMode = 'full') {
  const profile = QUALITY_PROFILES[normalizeQualityMode(qualityMode)];
  const segmentCount = Math.min(profile.maxSegments, Math.ceil(originalDuration / profile.maxSegmentSeconds));
  const windowSeconds = originalDuration / segmentCount;
  const segmentSeconds = Math.min(profile.maxSegmentSeconds, windowSeconds);
  const availableDuration = Number.isFinite(compressedDuration) && compressedDuration > 0
    ? Math.min(originalDuration, compressedDuration)
    : originalDuration;
  const gapSeconds = segmentCount > 1
    ? (availableDuration - segmentSeconds) / (segmentCount - 1)
    : 0;
  const segments = [];

  for (let index = 0; index < segmentCount; index += 1) {
    // Space segments uniformly from the beginning through the end of the available video.
    const startSeconds = roundSeconds(index * gapSeconds);
    const endSeconds = roundSeconds(startSeconds + segmentSeconds);
    if (endSeconds > startSeconds) segments.push({ startSeconds, endSeconds });
  }

  return segments;
}

function weightedAverage(segments, metric) {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const segment of segments) {
    const value = segment[metric];
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const weight = segment.endSeconds - segment.startSeconds;
    weightedSum += value * weight;
    totalWeight += weight;
  }
  return totalWeight > 0 ? weightedSum / totalWeight : null;
}

function errorMessage(error) {
  return String(error?.message || error).trim().slice(0, 1000);
}

async function calculateLongVideoQuality({
  original,
  compressed,
  originalProbe,
  compressedProbe,
  ffmpegPath,
  enableVmaf,
  qualityMode = 'full',
  vmafThreads = DEFAULT_VMAF_THREADS
}) {
  const normalizedMode = normalizeQualityMode(qualityMode);
  const profile = QUALITY_PROFILES[normalizedMode];
  const normalizedThreads = normalizeVmafThreads(vmafThreads);
  const plannedSegments = buildLongQualitySegments(originalProbe.duration, compressedProbe.duration, normalizedMode);
  const segments = [];
  const failures = [];

  for (const segment of plannedSegments) {
    const results = await Promise.allSettled([
      calculateSsim(original, compressed, ffmpegPath, segment),
      calculateVmaf(original, compressed, ffmpegPath, enableVmaf, {
        segment,
        throwOnError: true,
        threads: normalizedThreads,
        frameSubsample: profile.vmafFrameSubsample
      })
    ]);
    const errors = {};
    const ssim = results[0].status === 'fulfilled' ? results[0].value : null;
    const vmaf = results[1].status === 'fulfilled' ? results[1].value : null;

    if (results[0].status === 'rejected') errors.ssim = errorMessage(results[0].reason);
    else if (ssim === null) errors.ssim = 'FFmpeg SSIM 输出没有有效分数。';
    if (results[1].status === 'rejected') errors.vmaf = errorMessage(results[1].reason);
    else if (enableVmaf && vmaf === null) errors.vmaf = 'FFmpeg VMAF 输出没有有效分数。';

    if (Object.keys(errors).length) {
      failures.push({ ...segment, errors });
      continue;
    }
    segments.push({ ...segment, ssim, vmaf });
  }

  const measuredDurationSeconds = segments.reduce(
    (total, segment) => total + segment.endSeconds - segment.startSeconds,
    0
  );
  return {
    ssim: weightedAverage(segments, 'ssim'),
    vmaf: weightedAverage(segments, 'vmaf'),
    qualitySampling: {
      strategy: 'uniform-segmented',
      profile: normalizedMode,
      vmafThreads: normalizedThreads,
      vmafFrameSubsample: profile.vmafFrameSubsample,
      segmentCount: segments.length,
      measuredDurationSeconds: roundSeconds(measuredDurationSeconds),
      coveragePercent: roundSeconds(originalProbe.duration > 0 ? measuredDurationSeconds / originalProbe.duration * 100 : 0),
      segments,
      ...(failures.length ? { failures } : {})
    }
  };
}

function fullVideoQualitySampling({ originalProbe, ssim, vmaf, qualityMode, vmafThreads }) {
  const normalizedMode = normalizeQualityMode(qualityMode);
  const normalizedThreads = normalizeVmafThreads(vmafThreads);
  const sampling = {
    strategy: 'full-video',
    profile: normalizedMode,
    vmafThreads: normalizedThreads,
    vmafFrameSubsample: QUALITY_PROFILES[normalizedMode].vmafFrameSubsample
  };
  if (originalProbe.duration <= 0) {
    return {
      ...sampling,
      segmentCount: 0,
      measuredDurationSeconds: 0,
      coveragePercent: 0,
      segments: []
    };
  }
  return {
    ...sampling,
    segmentCount: 1,
    measuredDurationSeconds: originalProbe.duration,
    coveragePercent: 100,
    segments: [{ startSeconds: 0, endSeconds: originalProbe.duration, ssim, vmaf }]
  };
}

export function sizeDelta(originalSize, compressedSize) {
  const original = Number(originalSize);
  const compressed = Number(compressedSize);
  if (!Number.isFinite(original) || original <= 0 || !Number.isFinite(compressed)) {
    return { sizeReductionPercent: 0, sizeGrowth: false, expandedPercent: 0 };
  }
  const rawReduction = (1 - compressed / original) * 100;
  const grew = compressed >= original;
  return {
    // 真实的缩减百分比；文件变大时为负值，绝不用 0 掩盖增长。
    sizeReductionPercent: Number(rawReduction.toFixed(4)),
    // 是否出现「压缩后反而更大」，上层据此判失败并给出建议。
    sizeGrowth: grew,
    expandedPercent: grew ? Number((((compressed / original) - 1) * 100).toFixed(4)) : 0
  };
}

export async function calculateMetrics({
  original,
  compressed,
  originalProbe,
  compressedProbe,
  mediaKind = 'video',
  ffmpegPath = 'ffmpeg',
  enableVmaf = true,
  qualityMode = 'full',
  vmafThreads = DEFAULT_VMAF_THREADS
}) {
  const normalizedMode = normalizeQualityMode(qualityMode);
  const normalizedThreads = normalizeVmafThreads(vmafThreads);
  const profile = QUALITY_PROFILES[normalizedMode];
  const isLongVideo = mediaKind === 'video' && originalProbe.duration > FULL_VIDEO_THRESHOLD_SECONDS;
  if (isLongVideo) {
    const quality = await calculateLongVideoQuality({
      original,
      compressed,
      originalProbe,
      compressedProbe,
      ffmpegPath,
      enableVmaf,
      qualityMode: normalizedMode,
      vmafThreads: normalizedThreads
    });
    const originalSize = originalProbe.size;
    const compressedSize = compressedProbe.size;
    return {
      originalSize,
      compressedSize,
      ...sizeDelta(originalSize, compressedSize),
      ssim: quality.ssim,
      vmaf: quality.vmaf,
      originalDuration: originalProbe.duration,
      compressedDuration: compressedProbe.duration,
      originalBitrate: originalProbe.bitrate,
      compressedBitrate: compressedProbe.bitrate,
      qualitySampling: quality.qualitySampling
    };
  }

  const [ssim, vmaf] = await Promise.all([
    calculateSsim(original, compressed, ffmpegPath),
    mediaKind === 'video' && originalProbe.frameRate > 0
      ? calculateVmaf(original, compressed, ffmpegPath, enableVmaf, {
          threads: normalizedThreads,
          frameSubsample: profile.vmafFrameSubsample
        })
      : Promise.resolve(null)
  ]);

  const originalSize = originalProbe.size;
  const compressedSize = compressedProbe.size;
  return {
    originalSize,
    compressedSize,
    ...sizeDelta(originalSize, compressedSize),
    ssim,
    vmaf,
    originalDuration: originalProbe.duration,
    compressedDuration: compressedProbe.duration,
    originalBitrate: originalProbe.bitrate,
    compressedBitrate: compressedProbe.bitrate,
    ...(mediaKind === 'video' ? {
      qualitySampling: fullVideoQualitySampling({
        originalProbe,
        ssim,
        vmaf,
        qualityMode: normalizedMode,
        vmafThreads: normalizedThreads
      })
    } : {})
  };
}

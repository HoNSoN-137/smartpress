#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { analyzeMedia, detectEncoders, probeMedia } from './src/analyzer.mjs';
import { CODECS, isCodecAvailable, selectCodecPolicy } from './src/codec-policy.mjs';
import { needsQualityRefinement, QUALITY_TARGETS } from './src/compressor.mjs';
import { calculateMetrics } from './src/metrics.mjs';
import { recommendParameters } from './src/recommender.mjs';
import {
  adjustTargetSizeRecommendation,
  recommendTargetSizeParameters,
  targetSizeResult
} from './src/target-size.mjs';

const execFileAsync = promisify(execFile);
const root = path.dirname(fileURLToPath(import.meta.url));
const MIB = 1024 * 1024;
const DEFAULT_RATIOS = [0.7, 0.5, 0.3];
const DEFAULT_MANIFEST_SELECTION = [
  'city_traffic_las_vegas_4251',
  'water_crowds_street_junction_4401',
  'sports_runner_track_609'
];
const CODEC_ARMS = [
  {
    id: 'compatibility-auto',
    profile: 'compatibility',
    requestedCodec: 'auto',
    expectedCodec: 'h264',
    requiredEncoder: 'libx264'
  },
  {
    id: 'storage-auto',
    profile: 'storage',
    requestedCodec: 'auto',
    expectedCodec: 'h265',
    requiredEncoder: 'libx265'
  },
  {
    id: 'storage-av1',
    profile: 'storage',
    requestedCodec: 'av1',
    expectedCodec: 'av1',
    requiredEncoder: null
  }
];
const STRATEGIES = ['fixedBudget', 'smartpressClosedLoop'];

function usage() {
  return [
    'Usage: node target-size-benchmark.mjs [options]',
    '',
    '  --full                 Add every clip in data/benchmark/real-manifest.json',
    '  --ratios=0.7,0.5,0.3   Original-size ratios used as target caps',
    '  --repetitions=1        Independent paired runs per video/cap/codec arm',
    '  --output=PATH          JSON report path (default: data/target-size-benchmark.json)',
    '  --markdown=PATH        Markdown summary path (default: data/target-size-benchmark.md)',
    '  --skip-av1             Explicitly skip the manual AV1 arm',
    '  --help                 Show this help',
    '',
    'Default corpus: CC0 flower plus three small real-manifest development clips and one generated synthetic audio fixture.',
    '--full still uses the development corpus; it is not an unseen test.'
  ].join('\n');
}

export function parseOptions(argv) {
  const options = {
    full: false,
    ratios: [...DEFAULT_RATIOS],
    repetitions: 1,
    output: null,
    markdown: null,
    skipAv1: false,
    help: false
  };
  const takeValue = (index, argument) => {
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) throw new Error(`${argument} 需要一個值。`);
    return next;
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--full') options.full = true;
    else if (argument === '--skip-av1') options.skipAv1 = true;
    else if (argument === '--help' || argument === '-h') options.help = true;
    else if (argument.startsWith('--ratios=')) options.ratios = argument.slice('--ratios='.length).split(',');
    else if (argument === '--ratios') {
      options.ratios = takeValue(index, argument).split(',');
      index += 1;
    } else if (argument.startsWith('--repetitions=')) options.repetitions = argument.slice('--repetitions='.length);
    else if (argument === '--repetitions') {
      options.repetitions = takeValue(index, argument);
      index += 1;
    } else if (argument.startsWith('--output=')) options.output = argument.slice('--output='.length);
    else if (argument === '--output') {
      options.output = takeValue(index, argument);
      index += 1;
    } else if (argument.startsWith('--markdown=')) options.markdown = argument.slice('--markdown='.length);
    else if (argument === '--markdown') {
      options.markdown = takeValue(index, argument);
      index += 1;
    } else throw new Error(`未支援嘅參數：${argument}`);
  }

  options.ratios = options.ratios.map((value) => Number(String(value).trim()));
  if (!options.ratios.length || options.ratios.some((ratio) => !Number.isFinite(ratio) || ratio <= 0 || ratio >= 1)) {
    throw new Error('--ratios 必須係以逗號分隔、介乎 0 同 1 之間嘅數值。');
  }
  if (new Set(options.ratios).size !== options.ratios.length) throw new Error('--ratios 唔可以包含重複數值。');
  options.repetitions = Number(options.repetitions);
  if (!Number.isInteger(options.repetitions) || options.repetitions < 1) {
    throw new Error('--repetitions 必須係正整數。');
  }
  if (options.output !== null && !options.output.trim()) throw new Error('--output 唔可以係空路徑。');
  if (options.markdown !== null && !options.markdown.trim()) throw new Error('--markdown 唔可以係空路徑。');
  options.outputPath = options.output
    ? path.resolve(options.output)
    : path.join(root, 'data/target-size-benchmark.json');
  options.markdownPath = options.markdown
    ? path.resolve(options.markdown)
    : path.join(root, 'data/target-size-benchmark.md');
  return options;
}

function rounded(value, digits = 6) {
  return Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
}

function median(values) {
  const finite = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!finite.length) return null;
  const middle = Math.floor(finite.length / 2);
  return finite.length % 2 ? finite[middle] : (finite[middle - 1] + finite[middle]) / 2;
}

function average(values) {
  const finite = values.filter(Number.isFinite);
  return finite.length ? finite.reduce((sum, value) => sum + value, 0) / finite.length : null;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return 'N/A';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MIB) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / MIB).toFixed(2)} MiB`;
}

function formatMetric(value, digits = 4) {
  return Number.isFinite(value) ? value.toFixed(digits) : '—';
}

function formatPercent(value, digits = 1) {
  return Number.isFinite(value) ? `${(value * 100).toFixed(digits)}%` : '—';
}

function errorMessage(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message.trim().slice(0, 4000) || 'Unknown error';
}

function addError(errors, scope, stage, error, context = {}) {
  const entry = { scope, stage, message: errorMessage(error), ...context };
  errors.push(entry);
  return entry;
}

function fingerprint(recommendation) {
  return createHash('sha256').update(JSON.stringify(recommendation)).digest('hex');
}

function normalizeCodec(codecName) {
  if (['h264', 'avc'].includes(codecName)) return 'h264';
  if (['hevc', 'h265'].includes(codecName)) return 'h265';
  return codecName || null;
}

function executionEnvironment() {
  const declared = process.env.SMARTPRESS_BENCHMARK_ENV || null;
  const huaweiMarker = Boolean(process.env.HUAWEI_CLOUD_ECS_INSTANCE_ID);
  const isHuaweiEcs = declared === 'huawei-ecs' || huaweiMarker;
  return {
    type: isHuaweiEcs ? 'Huawei ECS' : 'local',
    label: isHuaweiEcs ? 'Huawei ECS（聲明／標記；需另附驗證證據）' : '本機',
    detection: declared === 'huawei-ecs'
      ? 'SMARTPRESS_BENCHMARK_ENV=huawei-ecs user declaration; not independently verified'
      : huaweiMarker
        ? 'HUAWEI_CLOUD_ECS_INSTANCE_ID marker detected; not independently verified'
        : 'No Huawei ECS declaration or marker detected',
    instanceId: isHuaweiEcs ? (process.env.SMARTPRESS_ECS_INSTANCE_ID || process.env.HUAWEI_CLOUD_ECS_INSTANCE_ID || null) : null,
    region: isHuaweiEcs ? (process.env.SMARTPRESS_ECS_REGION || null) : null,
    verification: isHuaweiEcs ? 'user-declared or environment-marker evidence only; attach console or metadata proof' : null
  };
}

async function commandOutput(command, args, errors, scope) {
  try {
    const result = await execFileAsync(command, args, { maxBuffer: 16 * MIB });
    return result.stdout.toString('utf8');
  } catch (error) {
    addError(errors, scope, 'environment-probe', error, { command });
    return null;
  }
}

async function collectEnvironment(errors) {
  const [ffmpegVersionOutput, ffprobeVersionOutput, filterOutput] = await Promise.all([
    commandOutput('ffmpeg', ['-version'], errors, 'ffmpeg-version'),
    commandOutput('ffprobe', ['-version'], errors, 'ffprobe-version'),
    commandOutput('ffmpeg', ['-hide_banner', '-filters'], errors, 'ffmpeg-filters')
  ]);
  let availableEncoders = new Set();
  try {
    availableEncoders = await detectEncoders();
  } catch (error) {
    addError(errors, 'ffmpeg-encoders', 'environment-probe', error);
  }
  const execution = executionEnvironment();
  return {
    ...execution,
    node: process.version,
    platform: `${os.platform()} ${os.arch()}`,
    osRelease: os.release(),
    cpu: os.cpus()[0]?.model || null,
    logicalCpuCount: os.cpus().length,
    ffmpegVersion: ffmpegVersionOutput?.split('\n')[0] || null,
    ffmpegConfiguration: ffmpegVersionOutput?.split('\n').find((line) => line.startsWith('configuration:')) || null,
    ffprobeVersion: ffprobeVersionOutput?.split('\n')[0] || null,
    vmafFilterAvailable: Boolean(filterOutput && /\blibvmaf\b/.test(filterOutput)),
    aacEncoderAvailable: availableEncoders.has('aac'),
    relevantEncoders: Object.values(CODECS).flatMap((codec) => [
      ...codec.encoders.filter((encoder) => availableEncoders.has(encoder)).map((encoder) => `${codec.id}:${encoder}`)
    ]).sort(),
    codecArms: CODEC_ARMS.map((arm) => {
      if (arm.id === 'storage-av1') {
        const available = isCodecAvailable('av1', availableEncoders);
        return { ...arm, available, status: available ? 'available' : 'skipped', reason: available ? null : 'FFmpeg 未提供 AV1 encoder。' };
      }
      const available = availableEncoders.has(arm.requiredEncoder);
      return {
        ...arm,
        available,
        status: available ? 'available' : 'failed',
        reason: available ? null : `缺少 ${arm.requiredEncoder}；自動模式唔會冒充指定 codec 或退回其他 codec。`
      };
    })
  };
}

async function loadCorpus(full, errors) {
  const manifestPath = path.join(root, 'data/benchmark/real-manifest.json');
  let manifest = [];
  try {
    manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') addError(errors, 'real-manifest', 'corpus-load', error);
  }
  const selected = full
    ? manifest
    : manifest.filter((item) => DEFAULT_MANIFEST_SELECTION.includes(item.name));
  for (const name of DEFAULT_MANIFEST_SELECTION) {
    if (!full && !selected.some((item) => item.name === name)) {
      addError(errors, 'real-manifest', 'corpus-load', new Error(`預設 corpus 缺少 ${name}。`));
    }
  }
  const base = [{
    name: 'cc0_flower',
    input: 'data/benchmark/flower.mp4',
    category: 'nature/detail',
    source: 'https://interactive-examples.mdn.mozilla.org/media/cc0-videos/flower.mp4',
    license: 'CC0',
    attribution: 'MDN interactive-examples CC0 video',
    synthetic: false,
    origin: 'benchmark-base'
  }];
  const seen = new Set();
  const items = [...base, ...selected.map((item) => ({ ...item, origin: 'real-manifest' }))].filter((item) => {
    const input = path.resolve(root, item.input);
    if (seen.has(input)) return false;
    seen.add(input);
    return true;
  });
  return {
    items,
    manifestCount: manifest.length,
    selectedManifestCount: selected.length,
    defaultManifestSelection: DEFAULT_MANIFEST_SELECTION,
    manifestPath: path.relative(root, manifestPath)
  };
}

async function generateSyntheticAudioCorpus(temporaryDirectory, errors) {
  const input = path.join(temporaryDirectory, 'synthetic-audio-768x432.mp4');
  const item = {
    name: 'synthetic_audio_768x432',
    input,
    category: 'synthetic/audio',
    source: 'Generated in-process with FFmpeg lavfi testsrc2 video and sine audio',
    license: 'Synthetic benchmark fixture; no third-party source',
    attribution: null,
    synthetic: true,
    origin: 'generated-synthetic'
  };
  try {
    await execFileAsync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=768x432:rate=24:duration=5',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=5',
      '-map', '0:v:0', '-map', '1:a:0',
      '-c:v', 'libx264', '-b:v', '3000k', '-maxrate', '3000k', '-bufsize', '6000k',
      '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart',
      input
    ], { maxBuffer: 8 * MIB });
  } catch (error) {
    addError(errors, item.name, 'synthetic-source-generation', error);
  }
  return item;
}

async function probeOutputDetails(output) {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,codec_name,pix_fmt:format=format_name',
    '-of', 'json',
    output
  ], { maxBuffer: 4 * MIB });
  const probe = JSON.parse(stdout);
  const video = probe.streams?.find((stream) => stream.codec_type === 'video');
  const audio = probe.streams?.find((stream) => stream.codec_type === 'audio');
  return {
    container: probe.format?.format_name || null,
    videoCodecName: video?.codec_name || null,
    actualCodec: normalizeCodec(video?.codec_name),
    pixelFormat: video?.pix_fmt || null,
    audioCodec: audio?.codec_name || null
  };
}

async function prepareCorpus(items, ratios, errors) {
  const videos = [];
  const targetCases = [];
  const prepared = [];
  for (let videoIndex = 0; videoIndex < items.length; videoIndex += 1) {
    const item = items[videoIndex];
    const input = path.resolve(root, item.input);
    const video = {
      index: videoIndex,
      name: item.name,
      input: path.relative(root, input),
      source: item.source || null,
      license: item.license || null,
      attribution: item.attribution || null,
      category: item.category || null,
      synthetic: Boolean(item.synthetic),
      origin: item.origin,
      status: 'pending'
    };
    videos.push(video);
    let metadata;
    try {
      metadata = await probeMedia(input);
    } catch (error) {
      video.status = 'failed';
      video.error = errorMessage(error);
      addError(errors, video.name, 'input-probe', error, { input: video.input });
      for (const ratio of ratios) {
        targetCases.push({
          caseId: `case-${String(targetCases.length + 1).padStart(3, '0')}`,
          videoIndex,
          name: video.name,
          input: video.input,
          source: video.source,
          license: video.license,
          category: video.category,
          ratio,
          originalBytes: null,
          targetBytes: null,
          status: 'failed',
          reason: `原片 probe 失敗：${errorMessage(error)}`
        });
      }
      continue;
    }

    video.originalBytes = metadata.size;
    video.durationSeconds = metadata.duration;
    video.width = metadata.width;
    video.height = metadata.height;
    video.frameRate = metadata.frameRate;
    video.videoCodec = metadata.videoCodec;
    video.audioCodec = metadata.audioCodec;
    video.hasAudio = metadata.hasAudio;
    const readyCases = [];
    for (const ratio of ratios) {
      const targetBytes = Number.isFinite(metadata.size) ? Math.floor(metadata.size * ratio) : null;
      let status = 'ready';
      let reason = null;
      if (!Number.isFinite(targetBytes) || targetBytes <= MIB) {
        status = 'skipped';
        reason = `target ${formatBytes(targetBytes)} 唔大於 1 MiB（原片 ${formatBytes(metadata.size)}）。`;
      } else if (targetBytes >= metadata.size) {
        status = 'skipped';
        reason = `target ${formatBytes(targetBytes)} 唔細於原片 ${formatBytes(metadata.size)}。`;
      }
      const targetCase = {
        caseId: `case-${String(targetCases.length + 1).padStart(3, '0')}`,
        videoIndex,
        name: video.name,
        input: video.input,
        source: video.source,
        license: video.license,
        category: video.category,
        ratio,
        originalBytes: metadata.size,
        targetBytes,
        status,
        reason
      };
      targetCases.push(targetCase);
      if (status === 'ready') readyCases.push(targetCase);
    }

    if (!readyCases.length) {
      video.status = 'skipped-all-targets';
      continue;
    }

    const analysisStartedAt = performance.now();
    try {
      const analysis = await analyzeMedia(input, 'video');
      const baseRecommendation = recommendParameters({
        kind: 'video',
        features: analysis.features,
        metadata: analysis.metadata,
        goal: 'balanced',
        resolution: 'original',
        segments: analysis.segments
      });
      video.status = 'ready';
      video.analysisMs = rounded(performance.now() - analysisStartedAt, 1);
      video.sampleCount = analysis.sampleCount;
      video.segmentCount = analysis.segmentCount;
      video.scenario = baseRecommendation.scenarioLabel;
      video.baseRecommendation = baseRecommendation;
      prepared.push({ video, item, input, metadata: analysis.metadata, analysis, baseRecommendation, readyCases });
    } catch (error) {
      video.status = 'failed';
      video.error = errorMessage(error);
      addError(errors, video.name, 'content-analysis', error, { input: video.input });
      for (const targetCase of readyCases) {
        targetCase.status = 'failed';
        targetCase.reason = `內容分析失敗：${errorMessage(error)}`;
      }
    }
  }
  return { videos, targetCases, prepared };
}

function validateTargetRecommendation(recommendation, policy) {
  if (!['two-pass-abr', 'single-pass-abr'].includes(recommendation?.rateControl)) {
    throw new Error(`Target benchmark 只接受 ABR rate control，收到 ${recommendation?.rateControl || 'unknown'}。`);
  }
  if (Object.hasOwn(recommendation, 'crf')) throw new Error('Target recommendation 意外包含 CRF；拒絕冒充 target mode。');
  if (recommendation.codec !== policy.encoder || recommendation.codecChoice !== policy.codec) {
    throw new Error('Target recommendation codec 同 codec policy 不一致。');
  }
  if (!Number.isFinite(recommendation.bitrateKbps) || recommendation.bitrateKbps <= 0) {
    throw new Error('Target recommendation 缺少有效影片碼率。');
  }
  if (recommendation.vbvSupported !== false) {
    if (!(recommendation.maxrateKbps > 0) || !(recommendation.bufsizeKbps > 0)) {
      throw new Error('VBV-capable encoder 缺少 maxrate/bufsize。');
    }
  } else if (recommendation.maxrateKbps !== null || recommendation.bufsizeKbps !== null) {
    throw new Error('不支援 VBV 嘅 encoder 仍然帶有 VBV 參數。');
  }
}

function targetVideoArguments(input, recommendation, hasAudio, { pass, passLog, outputPath }) {
  const args = [
    '-i', input,
    '-map', '0:v:0',
    '-c:v', recommendation.codec,
    '-b:v', `${recommendation.bitrateKbps}k`
  ];
  if (recommendation.vbvSupported !== false) {
    args.push('-maxrate', `${recommendation.maxrateKbps}k`, '-bufsize', `${recommendation.bufsizeKbps}k`);
  }
  args.push('-preset', String(recommendation.preset), '-pix_fmt', recommendation.pixelFormat);
  if (recommendation.codec === 'libx265') args.push('-tag:v', 'hvc1');
  if (recommendation.rateControl === 'two-pass-abr') args.push('-pass', String(pass), '-passlogfile', passLog);
  if (recommendation.scale) args.push('-vf', recommendation.scale);
  if (pass === 1) {
    args.push('-an', '-f', 'null', '-');
    return args;
  }
  if (hasAudio) args.push('-map', '0:a:0?');
  if (recommendation.audioBitrate) args.push('-c:a', 'aac', '-b:a', `${recommendation.audioBitrate}k`);
  args.push('-shortest', '-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', outputPath);
  return args;
}

async function encodeTarget(input, recommendation, hasAudio, outputPath, passLog) {
  const commands = [];
  const startedAt = performance.now();
  const runPass = async (pass) => {
    const args = targetVideoArguments(input, recommendation, hasAudio, { pass, passLog, outputPath });
    const command = {
      pass,
      arguments: ['-hide_banner', '-loglevel', 'error', '-y', ...args],
      exitCode: null,
      encodingMs: null
    };
    commands.push(command);
    const passStartedAt = performance.now();
    try {
      await execFileAsync('ffmpeg', command.arguments, { maxBuffer: 8 * MIB });
      command.exitCode = 0;
    } catch (error) {
      command.exitCode = error.code ?? null;
      command.error = errorMessage(error);
      throw error;
    } finally {
      command.encodingMs = rounded(performance.now() - passStartedAt, 1);
    }
  };

  try {
    if (recommendation.rateControl === 'two-pass-abr') {
      await runPass(1);
      await runPass(2);
    } else {
      await runPass(null);
    }
  } catch (error) {
    error.encodingMs = rounded(performance.now() - startedAt, 1);
    error.commands = commands;
    throw error;
  }
  return {
    encodingMs: rounded(performance.now() - startedAt, 1),
    passCount: recommendation.rateControl === 'two-pass-abr' ? 2 : 1,
    commands
  };
}

async function measureOutput({
  input,
  outputPath,
  originalProbe,
  targetBytes,
  recommendation,
  expectedCodec,
  environment,
  errors,
  scope
}) {
  const compressedProbe = await probeMedia(outputPath);
  const fileSize = (await stat(outputPath)).size;
  const details = await probeOutputDetails(outputPath);
  const sizeResult = targetSizeResult({ compressedSize: fileSize }, targetBytes);
  let metrics;
  let metricsError = null;
  try {
    metrics = await calculateMetrics({
      original: input,
      compressed: outputPath,
      originalProbe,
      compressedProbe,
      mediaKind: 'video',
      enableVmaf: environment.vmafFilterAvailable
    });
    metrics.compressedSize = fileSize;
  } catch (error) {
    metricsError = error;
    addError(errors, scope, 'quality-metrics', error, { output: path.basename(outputPath) });
    metrics = {
      originalSize: originalProbe.size,
      compressedSize: fileSize,
      sizeReductionPercent: originalProbe.size ? Math.max(0, (1 - fileSize / originalProbe.size) * 100) : 0,
      ssim: null,
      vmaf: null,
      originalDuration: originalProbe.duration,
      compressedDuration: compressedProbe.duration,
      originalBitrate: originalProbe.bitrate,
      compressedBitrate: compressedProbe.bitrate
    };
  }

  const qualityPassed = metricsError
    ? null
    : !needsQualityRefinement(metrics, 'balanced', QUALITY_TARGETS);
  const vmafStatus = Number.isFinite(metrics.vmaf)
    ? 'measured'
    : !environment.vmafFilterAvailable
      ? 'unavailable-filter'
      : originalProbe.duration > 90
        ? 'long-video-segmented-measurement-unavailable-or-failed'
        : 'unavailable-or-failed';
  if (!metricsError && environment.vmafFilterAvailable && originalProbe.duration <= 90 && !Number.isFinite(metrics.vmaf)) {
    addError(errors, scope, 'vmaf-metric', new Error('已要求 VMAF，但 calculateMetrics 沒有回傳分數。'), {
      output: path.basename(outputPath)
    });
  }
  const verification = {
    codecMatches: details.actualCodec === expectedCodec,
    pixelFormatMatches: details.pixelFormat === recommendation.pixelFormat,
    audioMatches: originalProbe.hasAudio ? details.audioCodec === 'aac' : details.audioCodec === null,
    faststartFlagUsed: true
  };
  if (!verification.codecMatches || !verification.pixelFormatMatches || !verification.audioMatches) {
    addError(errors, scope, 'output-verification', new Error('實際輸出 codec／pixel format／audio codec 同預期唔一致。'), {
      expectedCodec,
      expectedPixelFormat: recommendation.pixelFormat,
      expectedAudioCodec: originalProbe.hasAudio ? 'aac' : null,
      ...details
    });
  }
  return {
    fileSize,
    compressedProbe,
    details,
    sizeResult,
    metrics,
    qualityPassed,
    metricsError,
    qualityMeasurement: {
      ssim: Number.isFinite(metrics.ssim) ? 'measured' : metricsError ? 'failed' : 'unavailable',
      vmaf: vmafStatus
    },
    verification
  };
}

function emptyOutcome(strategy, targetBytes, initialRecommendation, initialHash) {
  return {
    strategy,
    status: 'failed',
    completed: false,
    targetBytes,
    actualBytes: null,
    passed: null,
    overshootBytes: null,
    signedOvershootBytes: null,
    remainingBytes: null,
    qualityPassed: null,
    ssim: null,
    vmaf: null,
    attempts: 0,
    initialBitrateKbps: initialRecommendation.bitrateKbps,
    finalBitrateKbps: null,
    rateControl: initialRecommendation.rateControl,
    codec: initialRecommendation.codec,
    codecChoice: initialRecommendation.codecChoice,
    actualCodec: null,
    actualCodecName: null,
    pixelFormat: null,
    audioCodec: null,
    encodingMs: 0,
    encodingSeconds: 0,
    initialRecommendationSha256: initialHash,
    finalRecommendation: null,
    adjustment: null,
    loopReason: null,
    attemptHistory: [],
    errors: [],
    warnings: []
  };
}

async function runMethod({
  strategy,
  input,
  originalProbe,
  targetBytes,
  initialRecommendation,
  initialHash,
  expectedCodec,
  environment,
  temporaryDirectory,
  filePrefix,
  errors
}) {
  const outcome = emptyOutcome(strategy, targetBytes, initialRecommendation, initialHash);
  const maxAttempts = strategy === 'fixedBudget' ? 1 : 2;
  let currentRecommendation = structuredClone(initialRecommendation);
  let lastSuccessfulRecommendation = null;
  let finalMeasurement = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const outputPath = path.join(temporaryDirectory, `${filePrefix}-a${attempt}.${currentRecommendation.container}`);
    const passLog = path.join(temporaryDirectory, `${filePrefix}-a${attempt}-2pass`);
    let encoding;
    try {
      encoding = await encodeTarget(input, currentRecommendation, originalProbe.hasAudio, outputPath, passLog);
      outcome.encodingMs = rounded(outcome.encodingMs + encoding.encodingMs, 1);
    } catch (error) {
      outcome.attempts = attempt;
      outcome.encodingMs = rounded(outcome.encodingMs + (error.encodingMs || 0), 1);
      addError(outcome.errors, strategy, 'encoding', error, { attempt });
      addError(errors, filePrefix, 'encoding', error, { strategy, attempt });
      outcome.attemptHistory.push({
        attempt,
        status: 'failed',
        bitrateKbps: currentRecommendation.bitrateKbps,
        rateControl: currentRecommendation.rateControl,
        maxrateKbps: currentRecommendation.maxrateKbps,
        bufsizeKbps: currentRecommendation.bufsizeKbps,
        encodingMs: error.encodingMs || 0,
        commands: error.commands || [],
        error: errorMessage(error)
      });
      outcome.loopReason = `第 ${attempt} 次編碼失敗。`;
      break;
    }

    outcome.attempts = attempt;
    let measurement;
    try {
      measurement = await measureOutput({
        input,
        outputPath,
        originalProbe,
        targetBytes,
        recommendation: currentRecommendation,
        expectedCodec,
        environment,
        errors: outcome.errors,
        scope: `${filePrefix}-${strategy}-a${attempt}`
      });
    } catch (error) {
      addError(outcome.errors, strategy, 'output-probe', error, { attempt });
      addError(errors, filePrefix, 'output-probe', error, { strategy, attempt });
      outcome.attemptHistory.push({
        attempt,
        status: 'failed',
        bitrateKbps: currentRecommendation.bitrateKbps,
        rateControl: currentRecommendation.rateControl,
        encodingMs: encoding.encodingMs,
        passCount: encoding.passCount,
        commands: encoding.commands,
        error: errorMessage(error)
      });
      outcome.loopReason = `第 ${attempt} 次編碼後 probe 失敗。`;
      break;
    }

    finalMeasurement = measurement;
    lastSuccessfulRecommendation = structuredClone(currentRecommendation);
    const history = {
      attempt,
      status: measurement.verification.codecMatches && measurement.verification.pixelFormatMatches && measurement.verification.audioMatches
        ? 'completed'
        : 'verification-failed',
      bitrateKbps: currentRecommendation.bitrateKbps,
      rateControl: currentRecommendation.rateControl,
      maxrateKbps: currentRecommendation.maxrateKbps,
      bufsizeKbps: currentRecommendation.bufsizeKbps,
      vbvSupported: currentRecommendation.vbvSupported,
      audioBitrateKbps: currentRecommendation.audioBitrate,
      pixelFormat: currentRecommendation.pixelFormat,
      encodingMs: encoding.encodingMs,
      passCount: encoding.passCount,
      actualBytes: measurement.fileSize,
      passed: measurement.sizeResult.passed,
      overshootBytes: Math.max(0, measurement.fileSize - targetBytes),
      qualityPassed: measurement.qualityPassed,
      ssim: measurement.metrics.ssim,
      vmaf: measurement.metrics.vmaf,
      actualCodec: measurement.details.actualCodec,
      actualCodecName: measurement.details.videoCodecName,
      actualPixelFormat: measurement.details.pixelFormat,
      actualAudioCodec: measurement.details.audioCodec,
      qualityMeasurement: measurement.qualityMeasurement,
      verification: measurement.verification,
      commands: encoding.commands
    };
    outcome.attemptHistory.push(history);

    if (strategy === 'fixedBudget') {
      outcome.loopReason = 'fixedBudget 只執行初始推薦，不做閉環修正。';
      break;
    }
    if (measurement.sizeResult.passed && measurement.qualityPassed === true) {
      outcome.loopReason = '首次編碼已符合目標大小及 balanced 畫質門檻。';
      break;
    }
    if (measurement.sizeResult.passed && measurement.qualityPassed === null) {
      outcome.loopReason = '首次編碼已細過目標，但畫質指標不可用；不進行未經量測嘅畫質提升。';
      break;
    }

    const adjusted = adjustTargetSizeRecommendation(currentRecommendation, {
      compressedSize: measurement.fileSize
    }, { improveQuality: measurement.sizeResult.passed });
    if (!adjusted) {
      outcome.loopReason = measurement.sizeResult.passed
        ? '首次編碼已細過目標，但可用碼率餘量不足以再提升畫質。'
        : '已到達最低影片碼率，無法再縮細；最終檔案仍超過目標。';
      break;
    }
    outcome.adjustment = {
      fromBitrateKbps: currentRecommendation.bitrateKbps,
      toBitrateKbps: adjusted.bitrateKbps,
      improveQuality: measurement.sizeResult.passed,
      reason: adjusted.reasons.at(-1)
    };
    currentRecommendation = adjusted;
    if (attempt === maxAttempts) outcome.loopReason = '已完成一次閉環修正；不會再進行第三次編碼。';
  }

  outcome.encodingSeconds = rounded(outcome.encodingMs / 1000, 3);
  if (finalMeasurement) {
    const finalRecommendation = lastSuccessfulRecommendation;
    outcome.actualBytes = finalMeasurement.fileSize;
    outcome.passed = finalMeasurement.sizeResult.passed;
    outcome.overshootBytes = Math.max(0, finalMeasurement.fileSize - targetBytes);
    outcome.signedOvershootBytes = finalMeasurement.fileSize - targetBytes;
    outcome.remainingBytes = finalMeasurement.sizeResult.remainingBytes;
    outcome.qualityPassed = finalMeasurement.qualityPassed;
    outcome.ssim = finalMeasurement.metrics.ssim;
    outcome.vmaf = finalMeasurement.metrics.vmaf;
    outcome.actualCodec = finalMeasurement.details.actualCodec;
    outcome.actualCodecName = finalMeasurement.details.videoCodecName;
    outcome.pixelFormat = finalMeasurement.details.pixelFormat;
    outcome.audioCodec = finalMeasurement.details.audioCodec;
    outcome.finalBitrateKbps = finalRecommendation.bitrateKbps;
    outcome.rateControl = finalRecommendation.rateControl;
    outcome.codec = finalRecommendation.codec;
    outcome.codecChoice = finalRecommendation.codecChoice;
    outcome.finalRecommendation = finalRecommendation;
    outcome.qualityMeasurement = finalMeasurement.qualityMeasurement;
    outcome.verification = finalMeasurement.verification;
    outcome.metrics = finalMeasurement.metrics;
    const verificationPassed = finalMeasurement.verification.codecMatches &&
      finalMeasurement.verification.pixelFormatMatches &&
      finalMeasurement.verification.audioMatches;
    const failedAttempt = outcome.attemptHistory.some((attempt) => attempt.status === 'failed');
    if (verificationPassed && !failedAttempt) {
      outcome.status = 'completed';
      outcome.completed = true;
    } else {
      outcome.loopReason = `${outcome.loopReason || ''} 實際輸出驗證或編碼嘗試未全部成功。`.trim();
    }
  }
  for (const error of outcome.errors) {
    if (!errors.some((entry) => (
      entry.scope === error.scope && entry.stage === error.stage && entry.message === error.message
    ))) errors.push(error);
  }
  return outcome;
}

export function compareMethods(fixedBudget, smartpressClosedLoop) {
  if (fixedBudget.status !== 'completed' || smartpressClosedLoop.status !== 'completed') {
    return {
      comparable: false,
      outcome: null,
      criterion: null,
      reason: '其中一個方法未成功完成，唔納入勝平負。'
    };
  }
  const comparison = {
    comparable: true,
    outcome: 'tie',
    criterion: null,
    actualBytesDelta: smartpressClosedLoop.actualBytes - fixedBudget.actualBytes,
    overshootBytesDelta: smartpressClosedLoop.overshootBytes - fixedBudget.overshootBytes,
    ssimDelta: Number.isFinite(fixedBudget.ssim) && Number.isFinite(smartpressClosedLoop.ssim)
      ? rounded(smartpressClosedLoop.ssim - fixedBudget.ssim)
      : null,
    vmafDelta: Number.isFinite(fixedBudget.vmaf) && Number.isFinite(smartpressClosedLoop.vmaf)
      ? rounded(smartpressClosedLoop.vmaf - fixedBudget.vmaf)
      : null,
    attemptsDelta: smartpressClosedLoop.attempts - fixedBudget.attempts,
    encodingMsDelta: rounded(smartpressClosedLoop.encodingMs - fixedBudget.encodingMs, 1),
    finalBitrateDelta: smartpressClosedLoop.finalBitrateKbps - fixedBudget.finalBitrateKbps
  };
  const decide = (candidate, criterion) => {
    comparison.outcome = candidate > 0 ? 'win' : candidate < 0 ? 'loss' : 'tie';
    comparison.criterion = criterion;
  };

  if (fixedBudget.passed !== smartpressClosedLoop.passed) {
    decide(Number(smartpressClosedLoop.passed) - Number(fixedBudget.passed), 'target-cap-pass');
  } else if (!fixedBudget.passed && fixedBudget.overshootBytes !== smartpressClosedLoop.overshootBytes) {
    decide(fixedBudget.overshootBytes - smartpressClosedLoop.overshootBytes, 'smaller-overshoot-when-both-miss');
  } else if (
    typeof fixedBudget.qualityPassed === 'boolean' &&
    typeof smartpressClosedLoop.qualityPassed === 'boolean' &&
    fixedBudget.qualityPassed !== smartpressClosedLoop.qualityPassed
  ) {
    decide(Number(smartpressClosedLoop.qualityPassed) - Number(fixedBudget.qualityPassed), 'balanced-quality-pass');
  } else if (Number.isFinite(comparison.vmafDelta)) {
    if (Math.abs(comparison.vmafDelta) <= 0.1) {
      comparison.outcome = 'tie';
      comparison.criterion = 'vmaf-within-0.1-tie-tolerance';
    } else {
      decide(comparison.vmafDelta, 'vmaf');
    }
  } else if (Number.isFinite(comparison.ssimDelta)) {
    if (Math.abs(comparison.ssimDelta) <= 0.0005) {
      comparison.outcome = 'tie';
      comparison.criterion = 'ssim-within-0.0005-tie-tolerance';
    } else {
      decide(comparison.ssimDelta, 'ssim');
    }
  } else {
    comparison.criterion = 'no-comparable-quality-score';
  }
  return comparison;
}

function armAvailability(arm, environment, options) {
  if (arm.id === 'storage-av1' && options.skipAv1) {
    return { status: 'skipped', reason: '--skip-av1 明確略過手動 AV1 arm。' };
  }
  if (arm.id === 'storage-av1' && !isCodecAvailable('av1', new Set(environment.relevantEncoders.map((entry) => entry.split(':')[1])))) {
    return { status: 'skipped', reason: 'FFmpeg 未提供 libsvtav1／libaom-av1／librav1e。' };
  }
  if (arm.id === 'storage-av1') return { status: 'available', reason: null };
  if (!environment.relevantEncoders.some((entry) => entry === `${arm.expectedCodec}:${arm.requiredEncoder}`)) {
    return { status: 'failed', reason: `缺少 ${arm.requiredEncoder}；唔以其他 codec 冒充 ${arm.expectedCodec}。` };
  }
  return { status: 'available', reason: null };
}

async function runBenchmark(prepared, options, environment, temporaryDirectory, errors) {
  const results = [];
  const availableEncoders = new Set(environment.relevantEncoders.map((entry) => entry.split(':')[1]));
  for (const item of prepared) {
    for (const targetCase of item.readyCases) {
      for (const arm of CODEC_ARMS) {
        const availability = armAvailability(arm, environment, options);
        for (let repetition = 1; repetition <= options.repetitions; repetition += 1) {
          const context = {
            caseId: targetCase.caseId,
            name: item.video.name,
            input: item.video.input,
            source: item.video.source,
            license: item.video.license,
            category: item.video.category,
            ratio: targetCase.ratio,
            originalBytes: targetCase.originalBytes,
            targetBytes: targetCase.targetBytes,
            codecArm: arm.id,
            codecProfile: arm.profile,
            requestedCodec: arm.requestedCodec,
            expectedCodec: arm.expectedCodec,
            repetition
          };
          if (availability.status !== 'available') {
            if (availability.status === 'failed') {
              addError(errors, targetCase.caseId, 'codec-availability', new Error(availability.reason), {
                codecArm: arm.id,
                repetition
              });
            }
            results.push({
              ...context,
              status: availability.status,
              skipReason: availability.reason,
              fixedBudget: null,
              smartpressClosedLoop: null,
              comparison: { comparable: false, outcome: null, criterion: null, reason: availability.reason }
            });
            continue;
          }

          let policy;
          let initialRecommendation;
          let initialHash;
          try {
            policy = selectCodecPolicy({
              profile: arm.profile,
              requestedCodec: arm.requestedCodec,
              metadata: item.metadata,
              features: item.analysis.features,
              targetSizeMode: true,
              availableEncoders
            });
            if (policy.codec !== arm.expectedCodec) {
              throw new Error(`${arm.id} 預期 ${arm.expectedCodec}，但 policy 選擇 ${policy.codec}；拒絕當作成功。`);
            }
            initialRecommendation = recommendTargetSizeParameters({
              baseRecommendation: item.baseRecommendation,
              metadata: item.metadata,
              targetSizeBytes: targetCase.targetBytes,
              codecPolicy: policy
            });
            validateTargetRecommendation(initialRecommendation, policy);
            initialHash = fingerprint(initialRecommendation);
          } catch (error) {
            addError(errors, targetCase.caseId, 'recommendation', error, { codecArm: arm.id, repetition });
            results.push({
              ...context,
              status: 'failed',
              error: errorMessage(error),
              fixedBudget: null,
              smartpressClosedLoop: null,
              comparison: { comparable: false, outcome: null, criterion: null, reason: errorMessage(error) }
            });
            continue;
          }

          const filePrefix = `${targetCase.caseId}-r${repetition}-${arm.id}`;
          const fixedBudget = await runMethod({
            strategy: 'fixedBudget',
            input: item.input,
            originalProbe: item.metadata,
            targetBytes: targetCase.targetBytes,
            initialRecommendation,
            initialHash,
            expectedCodec: arm.expectedCodec,
            environment,
            temporaryDirectory,
            filePrefix: `${filePrefix}-fixed`,
            errors
          });
          const smartpressClosedLoop = await runMethod({
            strategy: 'smartpressClosedLoop',
            input: item.input,
            originalProbe: item.metadata,
            targetBytes: targetCase.targetBytes,
            initialRecommendation,
            initialHash,
            expectedCodec: arm.expectedCodec,
            environment,
            temporaryDirectory,
            filePrefix: `${filePrefix}-closed`,
            errors
          });
          const comparison = compareMethods(fixedBudget, smartpressClosedLoop);
          results.push({
            ...context,
            status: fixedBudget.status === 'completed' && smartpressClosedLoop.status === 'completed'
              ? 'completed'
              : 'failed',
            sharedInitialRecommendation: true,
            initialRecommendation,
            initialRecommendationSha256: initialHash,
            codecPolicy: {
              profile: policy.profile,
              requestedCodec: policy.requestedCodec,
              codec: policy.codec,
              encoder: policy.encoder,
              auto: policy.auto,
              twoPass: policy.twoPass,
              vbvSupported: policy.vbvSupported,
              reason: policy.reason
            },
            fixedBudget,
            smartpressClosedLoop,
            comparison
          });
        }
      }
    }
  }
  return results;
}

export function methodStats(outcomes) {
  const completed = outcomes.filter((outcome) => outcome?.status === 'completed');
  const measuredSsim = completed.map((outcome) => outcome.ssim).filter(Number.isFinite);
  const measuredVmaf = completed.map((outcome) => outcome.vmaf).filter(Number.isFinite);
  const knownQuality = completed.filter((outcome) => typeof outcome.qualityPassed === 'boolean');
  const overshootRatios = completed.map((outcome) => outcome.overshootBytes / outcome.targetBytes);
  const signedOvershootRatios = completed.map((outcome) => outcome.signedOvershootBytes / outcome.targetBytes);
  const actualCodecs = {};
  for (const outcome of completed) actualCodecs[outcome.actualCodec || 'unknown'] = (actualCodecs[outcome.actualCodec || 'unknown'] || 0) + 1;
  return {
    resultRows: outcomes.length,
    completedCount: completed.length,
    failedCount: outcomes.filter((outcome) => outcome?.status === 'failed').length,
    targetHitCount: completed.filter((outcome) => outcome.passed).length,
    targetHitRate: completed.length ? completed.filter((outcome) => outcome.passed).length / completed.length : null,
    medianOvershootRatio: median(overshootRatios),
    medianOvershootPercent: rounded(median(overshootRatios) === null ? null : median(overshootRatios) * 100, 4),
    medianSignedOvershootRatio: median(signedOvershootRatios),
    ssimMeasuredCount: measuredSsim.length,
    medianSsim: rounded(median(measuredSsim)),
    vmafMeasuredCount: measuredVmaf.length,
    medianVmaf: rounded(median(measuredVmaf), 4),
    qualityKnownCount: knownQuality.length,
    qualityPassCount: knownQuality.filter((outcome) => outcome.qualityPassed).length,
    qualityPassRate: knownQuality.length ? knownQuality.filter((outcome) => outcome.qualityPassed).length / knownQuality.length : null,
    averageAttempts: rounded(average(completed.map((outcome) => outcome.attempts)), 4),
    medianInitialBitrateKbps: rounded(median(completed.map((outcome) => outcome.initialBitrateKbps)), 1),
    medianFinalBitrateKbps: rounded(median(completed.map((outcome) => outcome.finalBitrateKbps)), 1),
    medianEncodingMs: rounded(median(completed.map((outcome) => outcome.encodingMs)), 1),
    actualCodecs
  };
}

function buildSummary(results, targetCases, videos, options) {
  const perCapCodec = [];
  const pairedComparisons = [];
  for (const ratio of options.ratios) {
    const cases = targetCases.filter((targetCase) => targetCase.ratio === ratio);
    for (const arm of CODEC_ARMS) {
      const rows = results.filter((result) => result.ratio === ratio && result.codecArm === arm.id);
      const fixedBudget = { strategy: 'fixedBudget', ...methodStats(rows.map((row) => row.fixedBudget)) };
      const smartpressClosedLoop = { strategy: 'smartpressClosedLoop', ...methodStats(rows.map((row) => row.smartpressClosedLoop)) };
      const readyInputCount = cases.filter((targetCase) => targetCase.status === 'ready').length;
      perCapCodec.push({
        ratio,
        codecArm: arm.id,
        expectedCodec: arm.expectedCodec,
        inputCount: cases.length,
        readyInputCount,
        skippedInputCount: cases.filter((targetCase) => targetCase.status === 'skipped').length,
        failedInputCount: cases.filter((targetCase) => targetCase.status === 'failed').length,
        plannedRuns: readyInputCount * options.repetitions,
        skippedRuns: rows.filter((row) => row.status === 'skipped').length,
        failedRuns: rows.filter((row) => row.status === 'failed').length,
        fixedBudget,
        smartpressClosedLoop
      });
      const comparable = rows.filter((row) => row.comparison?.comparable);
      pairedComparisons.push({
        ratio,
        codecArm: arm.id,
        comparableCount: comparable.length,
        notComparableCount: rows.length - comparable.length,
        wins: comparable.filter((row) => row.comparison.outcome === 'win').length,
        ties: comparable.filter((row) => row.comparison.outcome === 'tie').length,
        losses: comparable.filter((row) => row.comparison.outcome === 'loss').length,
        winRate: comparable.length ? comparable.filter((row) => row.comparison.outcome === 'win').length / comparable.length : null,
        fixedPassClosedMissCount: comparable.filter((row) => row.fixedBudget.passed && !row.smartpressClosedLoop.passed).length,
        fixedMissClosedPassCount: comparable.filter((row) => !row.fixedBudget.passed && row.smartpressClosedLoop.passed).length,
        medianActualBytesDelta: rounded(median(comparable.map((row) => row.comparison.actualBytesDelta)), 1),
        medianSsimDelta: rounded(median(comparable.map((row) => row.comparison.ssimDelta).filter(Number.isFinite))),
        medianVmafDelta: rounded(median(comparable.map((row) => row.comparison.vmafDelta).filter(Number.isFinite)), 4),
        medianAttemptsDelta: rounded(median(comparable.map((row) => row.comparison.attemptsDelta)), 4),
        medianEncodingMsDelta: rounded(median(comparable.map((row) => row.comparison.encodingMsDelta)), 1),
        criteria: comparable.reduce((counts, row) => {
          counts[row.comparison.criterion] = (counts[row.comparison.criterion] || 0) + 1;
          return counts;
        }, {})
      });
    }
  }
  const outcomes = results.flatMap((row) => STRATEGIES.map((strategy) => row[strategy]).filter(Boolean));
  const allComparisons = results.map((row) => row.comparison).filter((comparison) => comparison?.comparable);
  return {
    perCapCodec,
    pairedComparisons,
    overall: {
      videoCount: videos.length,
      readyVideoCount: videos.filter((video) => video.status === 'ready').length,
      failedVideoCount: videos.filter((video) => video.status === 'failed').length,
      targetCaseCount: targetCases.length,
      readyTargetCount: targetCases.filter((targetCase) => targetCase.status === 'ready').length,
      skippedTargetCount: targetCases.filter((targetCase) => targetCase.status === 'skipped').length,
      failedTargetCount: targetCases.filter((targetCase) => targetCase.status === 'failed').length,
      resultRowCount: results.length,
      completedResultRows: results.filter((row) => row.status === 'completed').length,
      skippedResultRows: results.filter((row) => row.status === 'skipped').length,
      failedResultRows: results.filter((row) => row.status === 'failed').length,
      failedMethodCount: outcomes.filter((outcome) => outcome.status === 'failed').length,
      completedMethodCount: outcomes.filter((outcome) => outcome.status === 'completed').length,
      totalEncodingMs: rounded(outcomes.reduce((sum, outcome) => sum + outcome.encodingMs, 0), 1),
      closedLoopWins: allComparisons.filter((comparison) => comparison.outcome === 'win').length,
      closedLoopTies: allComparisons.filter((comparison) => comparison.outcome === 'tie').length,
      closedLoopLosses: allComparisons.filter((comparison) => comparison.outcome === 'loss').length,
      comparablePairCount: allComparisons.length
    }
  };
}

function markdownPair(left, right, formatter) {
  return `${formatter(left)}/${formatter(right)}`;
}

export function compactMarkdown(report) {
  const { environment, options, corpus, summary } = report;
  const outputLabel = options.output || report.options.output || path.basename(report.options.output || 'data/target-size-benchmark.json');
  const lines = [
    '## SmartPress Target Size / Codec Auto Benchmark',
    '',
    `- Corpus：**development corpus**；本機同 ECS 都唔係 unseen test。--full 加入完整 real-manifest 後仍屬 development corpus。`,
    `- 環境：**${environment.label}**（${environment.platform}；Node ${environment.node}）。`,
    `- FFmpeg：\`${environment.ffmpegVersion || 'unavailable'}\`；VMAF filter：${environment.vmafFilterAvailable ? 'available' : 'unavailable'}。`,
    `- 素材：\`data/benchmark/flower.mp4\`（MDN，CC0）；\`${corpus.manifestPath}\`（Mixkit，${corpus.selectedManifestCount}/${corpus.manifestCount} 條）；另有 1 條本腳本生成嘅 synthetic audio fixture。逐條 URL／license 見 JSON。`,
    `- 設定：ratios=${options.ratios.join(',')}；repetitions=${options.repetitions}；skip-av1=${options.skipAv1}；target 必須 >1 MiB 且 <原片。`,
    `- 畫質門檻：balanced SSIM≥${QUALITY_TARGETS.balanced.ssim}、VMAF≥${QUALITY_TARGETS.balanced.vmaf}（有 VMAF 分數時；缺少 VMAF 沿用現有 SSIM 邏輯）。`,
    `- Cases：${summary.overall.videoCount} 條影片／${summary.overall.targetCaseCount} 個 target；ready ${summary.overall.readyTargetCount}、skipped ${summary.overall.skippedTargetCount}、failed ${summary.overall.failedTargetCount}。`,
    '',
    '| Cap | Codec arm | n F/C | 命中率 F/C | 中位超出比例 F/C | 中位 SSIM F/C | 中位 VMAF F/C | 平均 attempts F/C | Closed vs Fixed W/T/L |',
    '|---:|---|---:|---:|---:|---:|---:|---:|---:|'
  ];
  for (const group of summary.perCapCodec) {
    const fixed = group.fixedBudget;
    const closed = group.smartpressClosedLoop;
    const paired = summary.pairedComparisons.find((item) => item.ratio === group.ratio && item.codecArm === group.codecArm);
    const sample = `${fixed.completedCount}/${closed.completedCount}${group.skippedInputCount ? ` (skip ${group.skippedInputCount} input)` : ''}${group.skippedRuns ? `; codec skip ${group.skippedRuns}` : ''}${group.failedRuns ? `; fail ${group.failedRuns}` : ''}`;
    lines.push(`| ${group.ratio.toFixed(2)} | ${group.codecArm} | ${sample} | ${markdownPair(fixed.targetHitRate, closed.targetHitRate, formatPercent)} | ${markdownPair(fixed.medianOvershootRatio, closed.medianOvershootRatio, formatPercent)} | ${markdownPair(fixed.medianSsim, closed.medianSsim, (value) => formatMetric(value))} | ${markdownPair(fixed.medianVmaf, closed.medianVmaf, (value) => formatMetric(value, 2))} | ${markdownPair(fixed.averageAttempts, closed.averageAttempts, (value) => formatMetric(value, 2))} | ${paired.wins}/${paired.ties}/${paired.losses} |`);
  }
  lines.push(
    '',
    `- 結果：${summary.overall.completedMethodCount} 個方法完成、${summary.overall.failedMethodCount} 個方法失敗；closed-loop vs fixed 可比對 ${summary.overall.comparablePairCount} 對。`,
    `- 命中率分母：成功完成嘅 runs。超出比例：max(0, actual-target)/target。Two-pass 嘅兩次 FFmpeg pass 計為 1 個 encoding attempt。`,
    '- W/T/L 規則：先看 target 是否命中；兩者都未命中時較小 overshoot 勝；兩者都命中時先看 balanced quality pass，再以 VMAF（欠缺則 SSIM）較高者勝；VMAF 差≤0.1 或 SSIM 差≤0.0005 視平。',
    `- JSON：\`${outputLabel}\``,
    `- Markdown：\`${options.markdown || report.options.markdownOutput || 'data/target-size-benchmark.md'}\``
  );
  if (report.errors.length) {
    lines.push('', '### Errors');
    for (const error of report.errors) lines.push(`- ${error.scope} / ${error.stage}: ${error.message.replaceAll('\n', ' ').slice(0, 240)}`);
  }
  return lines.join('\n');
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }
  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-target-size-benchmark-'));
  const errors = [];
  try {
    const environment = await collectEnvironment(errors);
    const corpus = await loadCorpus(options.full, errors);
    corpus.items.push(await generateSyntheticAudioCorpus(temporaryDirectory, errors));
    const { videos, targetCases, prepared } = await prepareCorpus(corpus.items, options.ratios, errors);
    const results = await runBenchmark(prepared, options, environment, temporaryDirectory, errors);
    const summary = buildSummary(results, targetCases, videos, options);
    const report = {
      schemaVersion: 1,
      benchmark: 'smartpress-target-size-codec-auto',
      generatedAt: new Date().toISOString(),
      corpus: {
        label: 'development corpus',
        purpose: 'Target Size / Codec Auto paired development benchmark',
        isUnseenTest: false,
        full: options.full,
        note: options.full
          ? '--full includes all real-manifest clips plus the generated synthetic audio fixture, but they are the same development corpus and must not be called an unseen test.'
          : 'Default run uses CC0 flower, three real-manifest development clips and one generated synthetic audio fixture; it is not an unseen test.',
        manifestPath: corpus.manifestPath,
        manifestCount: corpus.manifestCount,
        selectedManifestCount: corpus.selectedManifestCount,
        defaultManifestSelection: corpus.defaultManifestSelection,
        videos
      },
      environment,
      options: {
        full: options.full,
        ratios: options.ratios,
        repetitions: options.repetitions,
        skipAv1: options.skipAv1,
        output: path.relative(root, options.outputPath),
        markdownOutput: path.relative(root, options.markdownPath),
        minimumTargetBytesExclusive: MIB,
        targetMustBeSmallerThanOriginal: true,
        qualityTarget: QUALITY_TARGETS.balanced,
        timingStatistic: 'JSON retains every run; summary uses medians except average attempts',
        vmafEnabled: environment.vmafFilterAvailable
      },
      methodology: {
        targetCap: 'Math.floor(originalBytes * ratio); skip unless targetBytes > 1 MiB and targetBytes < originalBytes',
        codecArms: CODEC_ARMS,
        fixedBudget: 'Encode exactly once from the shared initial target recommendation; no closed-loop adjustment. A two-pass encode is one attempt with two FFmpeg passes.',
        smartpressClosedLoop: 'Start from the identical shared recommendation; verify size/quality; at most one retry through adjustTargetSizeRecommendation, including quality improvement when already under cap.',
        targetEncoding: 'ABR only; no CRF. libx264/libx265 use two-pass and VBV when supported; AV1 follows codec-policy two-pass/single-pass and VBV capability. AAC, yuv420p and +faststart are passed explicitly.',
        qualityPassed: '!needsQualityRefinement(metrics, balanced, QUALITY_TARGETS); missing VMAF is ignored by existing logic, missing SSIM does not pass.',
        overshootBytes: 'max(0, actualBytes - targetBytes)',
        overshootRatio: 'max(0, actualBytes - targetBytes) / targetBytes; summary median includes successful under-cap runs as zero',
        pairedOutcome: 'Target pass first; if both miss, smaller overshoot; if both pass, balanced quality pass then VMAF (SSIM fallback); VMAF deltas within 0.1 or SSIM deltas within 0.0005 are ties.',
        sharedRecommendationProof: 'Both methods receive the same initialRecommendation object and initialRecommendationSha256; only smartpressClosedLoop can call adjustTargetSizeRecommendation.',
        temporaryOutputs: 'All encoded media and two-pass logs live in an OS temporary directory removed in finally.'
      },
      targetCases,
      results,
      summary,
      errors
    };
    await mkdir(path.dirname(options.outputPath), { recursive: true });
    await writeFile(options.outputPath, `${JSON.stringify(report, null, 2)}\n`);
    const markdown = compactMarkdown(report);
    await mkdir(path.dirname(options.markdownPath), { recursive: true });
    await writeFile(options.markdownPath, `${markdown}\n`);
    console.log(markdown);
    console.log(`\nJSON: ${path.relative(root, options.outputPath)}`);
    console.log(`Markdown: ${path.relative(root, options.markdownPath)}`);
    if (
      summary.overall.failedMethodCount ||
      summary.overall.failedVideoCount ||
      summary.overall.failedTargetCount ||
      summary.overall.failedResultRows
    ) {
      process.exitCode = 1;
    }
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Target-size benchmark failed: ${errorMessage(error)}`);
    if (process.env.SMARTPRESS_BENCHMARK_DEBUG) console.error(error.stack);
    process.exitCode = 1;
  });
}

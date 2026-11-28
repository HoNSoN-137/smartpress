import { execFile } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { analyzeMedia, probeMedia } from '../src/analyzer.mjs';
import { needsQualityRefinement, refineVideoRecommendation } from '../src/compressor.mjs';
import { calculateMetrics } from '../src/metrics.mjs';
import { recommendParameters } from '../src/recommender.mjs';

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_CRFS = [16, 18, 20, 22, 24, 26, 28];
const QUALITY_TARGET = Object.freeze({ ssim: 0.97, vmaf: 90 });
const CATEGORY_TO_LABEL = Object.freeze({
  'nature/detail': 'nature_detail',
  'city/traffic': 'city_motion',
  'people/talking-head': 'portrait',
  'sports/high-motion': 'high_motion',
  'night/low-light': 'low_light',
  'water/crowds': 'crowd_motion',
  'text/screens': 'text_screen'
});

function positiveInteger(value, name, minimum = 1) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum) throw new Error(`${name} must be an integer >= ${minimum}`);
  return parsed;
}

export function parseCrfs(value) {
  const values = String(value || DEFAULT_CRFS.join(',')).split(',').map(Number);
  if (!values.length || values.some((item) => !Number.isInteger(item) || item < 16 || item > 28 || item % 2 !== 0)) {
    throw new Error('--crfs must be a comma-separated list of even integers between 16 and 28.');
  }
  return [...new Set(values)].sort((a, b) => a - b);
}

export function qualityPassed(metrics, target = QUALITY_TARGET) {
  return Number.isFinite(metrics?.ssim) && metrics.ssim >= target.ssim &&
    Number.isFinite(metrics?.vmaf) && metrics.vmaf >= target.vmaf;
}

export async function encodeAndMeasure({ input, metadata, recommendation, outputPath }) {
  const startedAt = Date.now();
  const args = ['-v', 'error', '-y', '-i', input, '-map', '0:v:0'];
  if (metadata.hasAudio) args.push('-map', '0:a:0?');
  args.push(
    '-c:v', 'libx264',
    '-crf', String(recommendation.crf),
    '-preset', recommendation.preset || 'medium',
    '-pix_fmt', 'yuv420p'
  );
  if (recommendation.scale) args.push('-vf', recommendation.scale);
  if (metadata.hasAudio) args.push('-c:a', 'aac', '-b:a', `${recommendation.audioBitrate || 128}k`);
  args.push('-movflags', '+faststart', outputPath);
  await execFileAsync('ffmpeg', args);
  const compressedProbe = await probeMedia(outputPath);
  const metrics = await calculateMetrics({
    original: input,
    compressed: outputPath,
    originalProbe: metadata,
    compressedProbe,
    mediaKind: 'video',
    enableVmaf: true,
    qualityMode: 'full',
    vmafThreads: 2
  });
  return {
    parameters: {
      crf: recommendation.crf,
      preset: recommendation.preset || 'medium',
      audioBitrate: metadata.hasAudio ? recommendation.audioBitrate || 128 : null
    },
    encodingMs: Date.now() - startedAt,
    compressedSize: metrics.compressedSize,
    sizeReductionPercent: metrics.sizeReductionPercent,
    ssim: metrics.ssim,
    vmaf: metrics.vmaf,
    qualityPassed: qualityPassed(metrics),
    qualitySampling: metrics.qualitySampling
  };
}

function normalized(value) {
  return typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
}

function holdoutIndex(manifest) {
  return {
    ids: new Set(manifest.map((item) => item.sourceClipId).filter(Boolean)),
    urls: new Set(manifest.map((item) => normalized(item.source)).filter(Boolean)),
    inputs: new Set(manifest.map((item) => item.input ? path.resolve(root, item.input) : null).filter(Boolean))
  };
}

export function assertNotHoldout(item, holdout) {
  const input = path.resolve(root, item.input);
  const reasons = [];
  if (item.sourceClipId && holdout.ids.has(item.sourceClipId)) reasons.push('sourceClipId');
  if (normalized(item.source) && holdout.urls.has(normalized(item.source))) reasons.push('source URL');
  if (holdout.inputs.has(input)) reasons.push('input path');
  if (reasons.length) throw new Error(`Refusing holdout leakage (${reasons.join(', ')}): ${item.sourceClipId || item.name}`);
}

export function assertUniqueSources(items) {
  const inputs = new Map();
  const urls = new Map();
  const ids = new Map();
  for (const item of items) {
    const input = path.resolve(root, item.input);
    const url = normalized(item.source);
    const id = item.sourceClipId || '';
    for (const [index, key, label] of [[inputs, input, 'input path'], [urls, url, 'source URL'], [ids, id, 'sourceClipId']]) {
      if (!key) continue;
      if (index.has(key)) throw new Error(`Duplicate development source (${label}): ${item.sourceClipId || item.name} overlaps ${index.get(key)}`);
      index.set(key, item.sourceClipId || item.name);
    }
  }
}

export function validatedResumeRows(previousRows, selectedJobs, crfs, holdout) {
  const allowed = new Map(selectedJobs.map((job) => [
    `${job.kind === 'expanded' ? 'expanded-v5' : 'benchmark-v5'}:${job.item.sourceClipId || job.item.name}`,
    job.item
  ]));
  const seen = new Set();
  const rows = [];
  for (const row of previousRows) {
    const key = `${row.cohort}:${row.sourceClipId || row.name}`;
    const item = allowed.get(key);
    if (!item) continue;
    if (seen.has(key)) throw new Error(`Duplicate resumed development source (${row.cohort}): ${key}`);
    if (path.resolve(root, row.input) !== path.resolve(root, item.input) || normalized(row.source) !== normalized(item.source)) {
      throw new Error(`Resumed source identity changed: ${key}`);
    }
    assertNotHoldout(row, holdout);
    const rowCrfs = row.candidates?.map((candidate) => candidate.parameters?.crf);
    if (JSON.stringify(rowCrfs) !== JSON.stringify(crfs) || !row.targets || !row.baseline) {
      throw new Error(`Resumed row is incomplete or uses a different CRF grid: ${key}`);
    }
    seen.add(key);
    rows.push(row);
  }
  assertUniqueSources(rows);
  return rows;
}

function inferenceFromBenchmark(row) {
  return {
    label: row.modelArtsOnly.semanticLabel,
    confidence: row.modelArtsOnly.semanticConfidence,
    frameAgreement: row.modelArtsOnly.frameAgreement,
    frameCount: row.modelArtsOnly.inferenceFrameCount,
    scores: row.modelArtsOnly.scores,
    provider: 'huawei-modelarts',
    modelId: row.modelArtsOnly.modelId,
    serviceId: row.modelArtsOnly.serviceId
  };
}

async function expandedJob(clip, holdout, temporaryDirectory, index) {
  assertNotHoldout(clip, holdout);
  const input = path.resolve(root, clip.input);
  const analysis = await analyzeMedia(input, 'video');
  const baselineRecommendation = recommendParameters({
    kind: 'video',
    features: analysis.features,
    metadata: analysis.metadata,
    goal: 'balanced',
    resolution: 'original',
    segments: analysis.segments
  });
  let baseline = await encodeAndMeasure({
    input,
    metadata: analysis.metadata,
    recommendation: baselineRecommendation,
    outputPath: path.join(temporaryDirectory, `baseline-${index}.mp4`)
  });
  if (needsQualityRefinement(baseline, 'balanced')) {
    const refined = refineVideoRecommendation(baselineRecommendation, 'balanced');
    baseline = await encodeAndMeasure({
      input,
      metadata: analysis.metadata,
      recommendation: refined,
      outputPath: path.join(temporaryDirectory, `baseline-refined-${index}.mp4`)
    });
    baseline.refined = true;
  } else {
    baseline.refined = false;
  }
  await rm(path.join(temporaryDirectory, `baseline-${index}.mp4`), { force: true });
  await rm(path.join(temporaryDirectory, `baseline-refined-${index}.mp4`), { force: true });
  return {
    cohort: 'expanded-v5',
    name: clip.name,
    sourceClipId: clip.sourceClipId,
    input: clip.input,
    source: clip.source,
    category: clip.category,
    label: clip.label,
    split: clip.split,
    durationSeconds: analysis.metadata.duration,
    inputBytes: analysis.metadata.size,
    metadata: analysis.metadata,
    features: analysis.features,
    segments: analysis.segments,
    inference: null,
    baseline
  };
}

async function benchmarkJob(row, holdout, index) {
  assertNotHoldout(row, holdout);
  const input = path.resolve(root, row.input);
  const metadata = await probeMedia(input);
  return {
    cohort: 'benchmark-v5',
    name: row.name,
    sourceClipId: row.sourceClipId || row.name,
    input: row.input,
    source: row.source,
    category: row.category,
    label: CATEGORY_TO_LABEL[row.category],
    split: 'development',
    durationSeconds: metadata.duration,
    inputBytes: metadata.size,
    metadata,
    features: row.features,
    segments: row.segments,
    inference: inferenceFromBenchmark(row),
    baseline: {
      parameters: row.smartpress.parameters,
      compressedSize: row.smartpress.compressedSize,
      sizeReductionPercent: row.smartpress.sizeReductionPercent,
      ssim: row.smartpress.ssim,
      vmaf: row.smartpress.vmaf,
      qualityPassed: qualityPassed(row.smartpress),
      refined: Boolean(row.smartpress.qualityLoop?.adjusted),
      reusedFrom: 'data/benchmark-results-modelarts-v5-run1.json'
    }
  };
}

function addTargets(row, candidates) {
  const sorted = [...candidates].sort((a, b) => a.parameters.crf - b.parameters.crf);
  const passing = sorted.filter((candidate) => candidate.qualityPassed);
  const qualityFloor = passing.at(-1) || sorted[0];
  const fitting = sorted.filter((candidate) => candidate.compressedSize <= row.baseline.compressedSize);
  const equalSize = fitting[0] || sorted[0];
  return {
    ...row,
    candidates: sorted,
    targets: {
      qualityFloorCrf: qualityFloor.parameters.crf,
      qualityFloorPassed: qualityFloor.qualityPassed,
      equalSizeCrf: equalSize.parameters.crf,
      equalSizeMet: fitting.length > 0,
      equalSizeVmaf: equalSize.vmaf,
      equalSizeSsim: equalSize.ssim,
      baselineSize: row.baseline.compressedSize
    }
  };
}

async function processCandidates(job, crfs, temporaryDirectory, index) {
  const input = path.resolve(root, job.input);
  const candidates = [];
  for (const crf of crfs) {
    const outputPath = path.join(temporaryDirectory, `candidate-${index}-${crf}.mp4`);
    const candidate = await encodeAndMeasure({
      input,
      metadata: job.metadata,
      recommendation: { crf, preset: 'medium', audioBitrate: job.metadata.hasAudio ? 128 : null },
      outputPath
    });
    candidates.push(candidate);
    await rm(outputPath, { force: true });
  }
  return addTargets(job, candidates);
}

async function atomicWrite(output, report) {
  const temporary = `${output}.tmp`;
  await writeFile(temporary, `${JSON.stringify(report, null, 2)}\n`);
  await rename(temporary, output);
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    strict: true,
    options: {
      manifest: { type: 'string', default: 'data/modelarts/development-v5-manifest.json' },
      benchmark: { type: 'string', default: '' },
      holdout: { type: 'string', default: 'data/benchmark/holdout-manifest.json' },
      output: { type: 'string', default: 'data/sensitivity/training-dataset.json' },
      crfs: { type: 'string', default: DEFAULT_CRFS.join(',') },
      concurrency: { type: 'string', default: '2' },
      limit: { type: 'string' },
      resume: { type: 'boolean', default: false }
    }
  });
  const crfs = parseCrfs(values.crfs);
  const concurrency = positiveInteger(values.concurrency, '--concurrency');
  const limit = values.limit ? positiveInteger(values.limit, '--limit') : null;
  const output = path.resolve(root, values.output);
  await mkdir(path.dirname(output), { recursive: true });
  const [manifest, holdout, benchmark] = await Promise.all([
    readFile(path.resolve(root, values.manifest), 'utf8').then(JSON.parse),
    readFile(path.resolve(root, values.holdout), 'utf8').then(JSON.parse),
    values.benchmark ? readFile(path.resolve(root, values.benchmark), 'utf8').then(JSON.parse) : Promise.resolve(null)
  ]);
  const holdoutLookup = holdoutIndex(holdout);
  const benchmarkItems = benchmark
    ? benchmark.results.filter((row) => row.category && row.modelArtsOnly)
    : [];
  const jobs = [
    ...manifest.map((clip) => ({ kind: 'expanded', item: clip })),
    ...benchmarkItems.map((row) => ({ kind: 'benchmark', item: row }))
  ];
  assertUniqueSources(jobs.map((job) => job.item));
  const selected = limit ? jobs.slice(0, limit) : jobs;
  for (const job of selected) assertNotHoldout(job.item, holdoutLookup);
  let report = {
    generatedAt: new Date().toISOString(),
    experiment: 'Local compression-sensitivity training dataset',
    sources: { manifest: values.manifest, benchmark: values.benchmark || null },
    holdoutExclusion: { manifest: values.holdout, overlappingClips: 0 },
    qualityTarget: QUALITY_TARGET,
    candidateCrfs: crfs,
    codec: 'libx264',
    preset: 'medium',
    audioBitrate: 128,
    rows: []
  };
  if (values.resume) {
    let previous = null;
    try {
      previous = JSON.parse(await readFile(output, 'utf8'));
    } catch {
      // A missing or unreadable report starts a fresh dataset.
    }
    if (previous && JSON.stringify(previous.candidateCrfs) === JSON.stringify(crfs)) {
      report = {
        ...previous,
        sources: { manifest: values.manifest, benchmark: values.benchmark || null },
        rows: validatedResumeRows(previous.rows, selected, crfs, holdoutLookup)
      };
    }
  }
  await Promise.all(report.rows.map((row) => access(path.resolve(root, row.input))));
  const completed = new Set(report.rows.map((row) => `${row.cohort}:${row.sourceClipId}`));
  const pending = selected.filter((job) => !completed.has(`${job.kind === 'expanded' ? 'expanded-v5' : 'benchmark-v5'}:${job.item.sourceClipId || job.item.name}`));
  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-sensitivity-'));
  let nextIndex = 0;
  let saveChain = Promise.resolve();
  let completedCount = report.rows.length;
  try {
    async function worker() {
      while (nextIndex < pending.length) {
        const index = nextIndex;
        nextIndex += 1;
        const job = pending[index];
        let row = job.kind === 'expanded'
          ? await expandedJob(job.item, holdoutLookup, temporaryDirectory, index)
          : await benchmarkJob(job.item, holdoutLookup, index);
        row = await processCandidates(row, crfs, temporaryDirectory, index);
        report.rows.push(row);
        completedCount += 1;
        report.generatedAt = new Date().toISOString();
        saveChain = saveChain.then(() => atomicWrite(output, report));
        console.log(JSON.stringify({ completed: completedCount, total: selected.length, cohort: row.cohort, name: row.name, qualityFloorCrf: row.targets.qualityFloorCrf, equalSizeCrf: row.targets.equalSizeCrf }));
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, () => worker()));
    await saveChain;
    report.generatedAt = new Date().toISOString();
    await atomicWrite(output, report);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
  console.log(JSON.stringify({ output, rows: report.rows.length, candidateCrfs: crfs }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

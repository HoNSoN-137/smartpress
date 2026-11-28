import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const CATEGORY_LABELS = {
  'nature/detail': 'nature_detail',
  'city/traffic': 'city_motion',
  'people/talking-head': 'portrait',
  'sports/high-motion': 'high_motion',
  'night/low-light': 'low_light',
  'water/crowds': 'crowd_motion',
  'text/screens': 'text_screen'
};

export const EXPECTED_LABELS = [
  'city_motion',
  'crowd_motion',
  'high_motion',
  'low_light',
  'nature_detail',
  'portrait',
  'text_screen'
];

function positiveInteger(value, name, minimum = 1) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum) {
    throw new Error(`${name} must be an integer >= ${minimum}`);
  }
  return parsed;
}

function resolveFromRoot(rootDirectory, value) {
  return path.isAbsolute(value) ? path.normalize(value) : path.resolve(rootDirectory, value);
}

export function parseDatasetArgs(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    allowPositionals: false,
    strict: true,
    options: {
      manifest: { type: 'string' },
      'manifest-output': { type: 'string' },
      'output-dir': { type: 'string' },
      'holdout-manifest': { type: 'string' },
      'frames-per-clip': { type: 'string' },
      'validation-clips-per-class': { type: 'string' },
      'min-clips-per-class': { type: 'string' },
      'require-balanced': { type: 'boolean' },
      'require-source-clip-id': { type: 'boolean' },
      'dry-run': { type: 'boolean' }
    }
  });
  return {
    manifest: values.manifest || 'data/benchmark/real-manifest.json',
    manifestOutput: values['manifest-output'] || 'data/modelarts/dataset-manifest.json',
    outputDir: values['output-dir'] || 'data/modelarts/dataset',
    holdoutManifest: values['holdout-manifest'] || 'data/benchmark/holdout-manifest.json',
    framesPerClip: positiveInteger(values['frames-per-clip'] || 8, '--frames-per-clip'),
    validationClipsPerClass: positiveInteger(
      values['validation-clips-per-class'] || 1,
      '--validation-clips-per-class'
    ),
    minClipsPerClass: positiveInteger(values['min-clips-per-class'] || 2, '--min-clips-per-class', 2),
    requireBalanced: Boolean(values['require-balanced']),
    requireSourceClipId: Boolean(values['require-source-clip-id']),
    dryRun: Boolean(values['dry-run'])
  };
}

function fallbackSourceClipId(name) {
  const sourceClipId = name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!sourceClipId) throw new Error(`無法從 name 產生 sourceClipId：${name}`);
  return sourceClipId;
}

export function sourceClipIdForItem(item, { requireSourceClipId = false } = {}) {
  if (item.sourceClipId !== undefined) {
    if (typeof item.sourceClipId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(item.sourceClipId)) {
      throw new Error(`sourceClipId 格式無效：${item.sourceClipId}`);
    }
    return { sourceClipId: item.sourceClipId, origin: 'manifest' };
  }
  if (requireSourceClipId) {
    throw new Error(`Manifest 缺少 sourceClipId：${item.name || '(unnamed clip)'}`);
  }
  if (typeof item.name !== 'string' || !item.name.trim()) {
    throw new Error('Manifest clip 缺少 name，亦無法產生 sourceClipId');
  }
  return { sourceClipId: fallbackSourceClipId(item.name), origin: 'name-fallback' };
}

function normalizedUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value);
    url.hash = '';
    url.search = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return value.trim().replace(/\/$/, '');
  }
}

function holdoutIndex(holdoutManifest, rootDirectory) {
  if (!Array.isArray(holdoutManifest)) throw new Error('Holdout manifest 必須係 array');
  const ids = new Set();
  const urls = new Set();
  const inputs = new Set();
  for (const item of holdoutManifest) {
    if (item.sourceClipId) ids.add(item.sourceClipId);
    const url = normalizedUrl(item.source);
    if (url) urls.add(url);
    if (typeof item.input === 'string' && item.input) inputs.add(resolveFromRoot(rootDirectory, item.input));
  }
  return { ids, urls, inputs };
}

function assertNoHoldoutOverlap(item, sourceClipId, rootDirectory, holdout) {
  const reasons = [];
  if (holdout.ids.has(sourceClipId)) reasons.push('sourceClipId');
  const url = normalizedUrl(item.source);
  if (url && holdout.urls.has(url)) reasons.push('source URL');
  if (typeof item.input === 'string' && item.input && holdout.inputs.has(resolveFromRoot(rootDirectory, item.input))) {
    reasons.push('input path');
  }
  if (reasons.length) {
    throw new Error(`Development clip 與 holdout 重疊（${reasons.join(', ')}）：${sourceClipId}`);
  }
}

function provenanceRecord(item) {
  const record = {};
  for (const key of [
    'sourceProvider',
    'source',
    'downloadUrl',
    'originalDownloadUrl',
    'license',
    'licenseUrl',
    'licenseEvidence',
    'attribution',
    'sourceDurationSeconds',
    'startSeconds',
    'durationSeconds',
    'outputSha256',
    'preparedAt',
    'verifiedAt',
    'commonsPageId',
    'commonsTitle'
  ]) {
    if (item[key] !== undefined) record[key] = item[key];
  }
  record.evaluationAllowed = item.evaluationAllowed ?? null;
  record.redistributionOfDerivedClipsAllowed = item.redistributionOfDerivedClipsAllowed ?? null;
  record.tags = Array.isArray(item.tags) ? item.tags.filter((tag) => typeof tag === 'string') : [];
  record.hardNegativeFor = Array.isArray(item.hardNegativeFor)
    ? item.hardNegativeFor.filter((label) => typeof label === 'string')
    : [];
  return record;
}

export function buildClipPlan(manifest, options = {}) {
  const {
    rootDirectory = root,
    validationClipsPerClass = 1,
    minClipsPerClass = 2,
    requireBalanced = false,
    requireSourceClipId = false,
    holdoutManifest = []
  } = options;
  if (!Array.isArray(manifest) || manifest.length === 0) throw new Error('Manifest 必須係非空 array');
  if (!Number.isInteger(validationClipsPerClass) || validationClipsPerClass < 1) {
    throw new Error('validationClipsPerClass 必須係正整數');
  }
  if (!Number.isInteger(minClipsPerClass) || minClipsPerClass < 2) {
    throw new Error('minClipsPerClass 必須係 >= 2 嘅整數');
  }

  const holdout = holdoutIndex(holdoutManifest, rootDirectory);
  const groups = new Map(EXPECTED_LABELS.map((label) => [label, []]));
  const sourceClipIds = new Set();
  const clips = [];

  for (const item of manifest) {
    if (!item || typeof item !== 'object') throw new Error('Manifest clip 必須係 object');
    if (item.synthetic === true) throw new Error(`Synthetic clip 不可放入 development training corpus：${item.name || '(unnamed)'}`);
    if (typeof item.split === 'string' && ['holdout', 'test', 'testing'].includes(item.split.toLowerCase())) {
      throw new Error(`Holdout/test clip 不可放入 training manifest：${item.name || '(unnamed)'}`);
    }
    const label = CATEGORY_LABELS[item.category];
    if (!label) throw new Error(`未定義 ModelArts 類別：${item.category}`);
    if (typeof item.name !== 'string' || !item.name.trim()) throw new Error('Manifest clip 缺少 name');
    if (typeof item.input !== 'string' || !item.input.trim()) throw new Error(`Clip 缺少 input：${item.name}`);
    for (const field of ['source', 'license', 'attribution']) {
      if (typeof item[field] !== 'string' || !item[field].trim()) {
        throw new Error(`Clip 缺少 provenance 欄位 ${field}：${item.name}`);
      }
    }
    if (item.evaluationAllowed === false || item.redistributionOfDerivedClipsAllowed === false) {
      throw new Error(`Clip 未允許 evaluation 或 derived-clip redistribution：${item.name}`);
    }

    const { sourceClipId, origin } = sourceClipIdForItem(item, { requireSourceClipId });
    if (sourceClipIds.has(sourceClipId)) throw new Error(`Duplicate sourceClipId：${sourceClipId}`);
    sourceClipIds.add(sourceClipId);
    assertNoHoldoutOverlap(item, sourceClipId, rootDirectory, holdout);

    let split = null;
    if (item.split !== undefined) {
      if (!['train', 'validation'].includes(item.split)) {
        throw new Error(`Clip split 必須係 train 或 validation：${item.name}`);
      }
      split = item.split;
    }
    const clip = {
      name: item.name,
      sourceClipId,
      sourceClipIdOrigin: origin,
      input: item.input,
      category: item.category,
      label,
      split,
      splitOrigin: item.split !== undefined ? 'manifest' : 'auto',
      synthetic: false,
      ...provenanceRecord(item)
    };
    groups.get(label).push(clip);
    clips.push(clip);
  }

  const sizes = [...groups.values()].map((items) => items.length);
  if (sizes.some((size) => size < minClipsPerClass)) {
    const deficient = [...groups.entries()]
      .filter(([, items]) => items.length < minClipsPerClass)
      .map(([label, items]) => `${label}:${items.length}`);
    throw new Error(`類別 source clips 不足 ${minClipsPerClass}：${deficient.join(', ')}`);
  }
  if (requireBalanced && new Set(sizes).size !== 1) {
    throw new Error(`類別 source clips 不平衡：${sizes.join(', ')}`);
  }

  for (const [label, items] of groups) {
    const explicitSplits = items.filter((item) => item.split !== null);
    if (explicitSplits.length > 0 && explicitSplits.length !== items.length) {
      throw new Error(`${label} 必須為全部 clips 明確指定 train/validation split`);
    }
    if (explicitSplits.length === 0) {
      items.sort((a, b) => a.sourceClipId.localeCompare(b.sourceClipId));
      for (const [index, item] of items.entries()) {
        item.split = index >= items.length - validationClipsPerClass ? 'validation' : 'train';
      }
    }
    const validationCount = items.filter((item) => item.split === 'validation').length;
    const trainCount = items.length - validationCount;
    if (validationCount < 1 || trainCount < 1) {
      throw new Error(`${label} 必須至少有一個 train 同一個 validation source clip`);
    }
  }

  const counts = {
    clips: clips.length,
    trainClips: clips.filter((clip) => clip.split === 'train').length,
    validationClips: clips.filter((clip) => clip.split === 'validation').length,
    byLabel: Object.fromEntries([...groups.entries()].map(([label, items]) => [label, {
      total: items.length,
      train: items.filter((item) => item.split === 'train').length,
      validation: items.filter((item) => item.split === 'validation').length
    }]))
  };

  return {
    labels: [...EXPECTED_LABELS],
    clips,
    counts,
    splitPolicy: explicitSplitsPolicy(clips)
  };
}

function explicitSplitsPolicy(clips) {
  return clips.every((clip) => clip.splitOrigin === 'manifest')
    ? 'manifest source-clip split'
    : 'deterministic source-clip split; last N sourceClipIds per class are validation';
}

function buildDatasetManifest(plan, framesPerClip) {
  return {
    purpose: 'SmartPress v5 source-clip-grouped image-classification development dataset',
    note: 'Development corpus only. The final 21-clip holdout is excluded by sourceClipId, source URL and input path. This manifest is not unseen-test evidence.',
    labels: plan.labels,
    splitPolicy: plan.splitPolicy,
    holdoutExclusion: {
      fields: ['sourceClipId', 'source URL', 'input path'],
      overlappingClips: 0
    },
    frameNaming: '<sourceClipId>__<two-digit-frame-index>.jpg',
    framesPerClip,
    counts: {
      ...plan.counts,
      trainFrames: plan.clips.filter((clip) => clip.split === 'train').length * framesPerClip,
      validationFrames: plan.clips.filter((clip) => clip.split === 'validation').length * framesPerClip
    },
    clips: plan.clips
  };
}

export async function prepareDataset(plan, options = {}) {
  const {
    rootDirectory = root,
    outputDir = 'data/modelarts/dataset',
    manifestOutput = 'data/modelarts/dataset-manifest.json',
    framesPerClip = 8,
    dryRun = false
  } = options;
  if (!Number.isInteger(framesPerClip) || framesPerClip < 1) throw new Error('framesPerClip 必須係正整數');
  const outputRoot = resolveFromRoot(rootDirectory, outputDir);
  const manifestPath = resolveFromRoot(rootDirectory, manifestOutput);
  if (outputRoot === path.parse(outputRoot).root || outputRoot === path.resolve(rootDirectory)) {
    throw new Error(`Refusing unsafe dataset output directory：${outputRoot}`);
  }
  const datasetManifest = buildDatasetManifest(plan, framesPerClip);
  if (dryRun) return { datasetManifest, outputRoot, manifestPath };

  const outputParent = path.dirname(outputRoot);
  await mkdir(outputParent, { recursive: true });
  const stagingRoot = await mkdtemp(path.join(outputParent, '.smartpress-dataset-'));
  try {
    for (const clip of plan.clips) {
      const input = resolveFromRoot(rootDirectory, clip.input);
      const outputDirectory = path.join(stagingRoot, clip.split, clip.label);
      await mkdir(outputDirectory, { recursive: true });
      const probe = JSON.parse((await execFileAsync('ffprobe', [
        '-v', 'error', '-show_entries', 'format=duration', '-of', 'json', input
      ])).stdout);
      const duration = Number.parseFloat(probe.format?.duration);
      if (!Number.isFinite(duration) || duration <= 0) throw new Error(`無法讀取影片長度：${clip.name}`);
      await execFileAsync('ffmpeg', [
        '-v', 'error', '-y', '-i', input,
        '-vf', `fps=${framesPerClip / duration},scale=512:-2`,
        '-q:v', '3', path.join(outputDirectory, `${clip.sourceClipId}__%02d.jpg`)
      ]);
      const frameFiles = (await readdir(outputDirectory))
        .filter((name) => name.startsWith(`${clip.sourceClipId}__`) && /\.jpe?g$/i.test(name))
        .sort();
      if (frameFiles.length !== framesPerClip) {
        throw new Error(`${clip.name} 抽取到 ${frameFiles.length} 幀，預期 ${framesPerClip} 幀`);
      }
      clip.frameCount = frameFiles.length;
    }

    await rm(outputRoot, { recursive: true, force: true });
    await rename(stagingRoot, outputRoot);
    datasetManifest.counts.trainFrames = plan.clips
      .filter((clip) => clip.split === 'train')
      .reduce((sum, clip) => sum + clip.frameCount, 0);
    datasetManifest.counts.validationFrames = plan.clips
      .filter((clip) => clip.split === 'validation')
      .reduce((sum, clip) => sum + clip.frameCount, 0);
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify(datasetManifest, null, 2));
    return { datasetManifest, outputRoot, manifestPath };
  } catch (error) {
    await rm(stagingRoot, { recursive: true, force: true });
    throw error;
  }
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseDatasetArgs(argv);
  const manifestPath = resolveFromRoot(root, args.manifest);
  const holdoutPath = resolveFromRoot(root, args.holdoutManifest);
  const [manifest, holdoutManifest] = await Promise.all([
    readFile(manifestPath, 'utf8').then(JSON.parse),
    readFile(holdoutPath, 'utf8').then(JSON.parse)
  ]);
  const plan = buildClipPlan(manifest, {
    rootDirectory: root,
    validationClipsPerClass: args.validationClipsPerClass,
    minClipsPerClass: args.minClipsPerClass,
    requireBalanced: args.requireBalanced,
    requireSourceClipId: args.requireSourceClipId,
    holdoutManifest
  });
  const { datasetManifest, outputRoot, manifestPath: outputManifestPath } = await prepareDataset(plan, {
    rootDirectory: root,
    outputDir: args.outputDir,
    manifestOutput: args.manifestOutput,
    framesPerClip: args.framesPerClip,
    dryRun: args.dryRun
  });
  if (args.dryRun) {
    console.log(JSON.stringify({
      dryRun: true,
      counts: datasetManifest.counts,
      labels: datasetManifest.labels,
      outputRoot,
      manifestPath: outputManifestPath
    }, null, 2));
    return;
  }
  console.log(`Prepared ${datasetManifest.counts.clips} source clips across ${datasetManifest.labels.length} labels in ${outputRoot}`);
  console.log(`Dataset manifest: ${outputManifestPath}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}

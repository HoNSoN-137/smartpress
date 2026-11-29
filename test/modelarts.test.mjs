import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { CompressionQueue } from '../src/compressor.mjs';
import { inferMediaWithModelArts, ModelArtsClient, normalizeModelArtsPrediction, readModelArtsConfig } from '../src/modelarts.mjs';
import { recommendModelArtsParameters } from '../src/modelarts-recommender.mjs';
import { createStore } from '../src/store.mjs';
import {
  CATEGORY_LABELS,
  buildClipPlan,
  prepareDataset,
  sourceClipIdForItem
} from '../scripts/prepare-modelarts-dataset.mjs';

const execFileAsync = promisify(execFile);
const metadata = { width: 1280, height: 720, duration: 6, hasAudio: true };

async function createImage(directory) {
  const input = path.join(directory, 'sample.png');
  await execFileAsync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x180', '-frames:v', '1', input]);
  return input;
}

async function createJob(directory, strategy = 'modelarts-only') {
  const input = await createImage(directory);
  const store = await createStore(path.join(directory, 'data'));
  const job = await store.create({
    id: '00000000-0000-4000-8000-000000000099',
    originalName: 'sample.png',
    kind: 'image',
    goal: 'balanced',
    resolution: 'original',
    strategy,
    status: 'queued',
    stage: 'queued',
    progress: 0,
    inputPath: input,
    createdAt: new Date().toISOString()
  });
  return { job, store };
}

test('standard ModelArts classification responses normalize to the fixed label contract', () => {
  const prediction = normalizeModelArtsPrediction({
    predicted_label: 'text-screen',
    scores: [['unknown', 0.9], ['text_screen', 0.88], ['portrait', 0.12]]
  });
  assert.equal(prediction.label, 'text_screen');
  assert.equal(prediction.confidence, 0.88);
  assert.equal(prediction.scores.length, 2);

  const nested = normalizeModelArtsPrediction({ data: { resp_data: [{ predicted_label: 'sports', scores: { high_motion: 72, portrait: 28 } }] } });
  assert.equal(nested.label, 'high_motion');
  assert.equal(nested.confidence, 0.72);
});

test('ModelArts API KEY configuration and bearer authentication work without an IAM token', async () => {
  const apiKey = 'test-api-key-must-not-leak';
  const config = readModelArtsConfig({
    MODELARTS_ENDPOINT: 'https://example.com/v2/infer/service',
    MODELARTS_AUTH_TYPE: 'api-key',
    MODELARTS_API_KEY: apiKey
  });
  assert.equal(config.configured, true);
  assert.equal(config.authType, 'api-key');

  let request;
  const client = new ModelArtsClient({
    ...config,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return Response.json({ predicted_label: 'portrait', scores: [['portrait', 0.91], ['general', 0.09]] });
    }
  });
  const prediction = await client.predict(Buffer.from('ffd8ff'));
  assert.equal(prediction.label, 'portrait');
  assert.equal(request.options.headers.Authorization, `Bearer ${apiKey}`);
  assert.equal(request.options.headers['X-Auth-Token'], undefined);
  assert.ok(request.options.body instanceof FormData);
});

test('ModelArts insecure TLS mode is explicit and limited to the client', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-modelarts-tls-'));
  let server;
  try {
    const keyPath = path.join(directory, 'key.pem');
    const certPath = path.join(directory, 'cert.pem');
    await execFileAsync('openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
      '-keyout', keyPath, '-out', certPath, '-days', '1', '-subj', '/CN=localhost'
    ]);
    let requestHeaders;
    server = https.createServer({ key: await readFile(keyPath), cert: await readFile(certPath) }, (request, response) => {
      requestHeaders = request.headers;
      request.resume();
      request.on('end', () => {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ predicted_label: 'portrait', scores: [['portrait', 0.93], ['general', 0.07]] }));
      });
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const endpoint = `https://127.0.0.1:${server.address().port}/v2/infer/test`;
    const options = { endpoint, authType: 'api-key', apiKey: 'test-tls-key', allowInsecureTls: true };
    const prediction = await new ModelArtsClient(options).predict(Buffer.from('ffd8ff'));
    assert.equal(prediction.label, 'portrait');
    assert.equal(requestHeaders.authorization, 'Bearer test-tls-key');
    assert.match(requestHeaders['content-type'], /^multipart\/form-data; boundary=/);

    const secureClient = new ModelArtsClient({ ...options, allowInsecureTls: false });
    await assert.rejects(() => secureClient.predict(Buffer.from('ffd8ff')), /TLS 凭证验证失败/);
    assert.equal(readModelArtsConfig({ MODELARTS_INSECURE_TLS: '1' }).allowInsecureTls, true);
    assert.equal(readModelArtsConfig({ MODELARTS_INSECURE_TLS: '0' }).allowInsecureTls, false);
  } finally {
    if (server?.listening) {
      await new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      });
    }
    await rm(directory, { recursive: true, force: true });
  }
});

test('ModelArts token configuration remains backward compatible', () => {
  const config = readModelArtsConfig({
    MODELARTS_ENDPOINT: 'https://example.com/v2/infer/service',
    MODELARTS_TOKEN: 'test-token'
  });
  assert.equal(config.configured, true);
  assert.equal(config.authType, 'token');
  assert.equal(readModelArtsConfig({ MODELARTS_AUTH_TYPE: 'invalid', MODELARTS_API_KEY: 'key' }).configured, false);
});

test('malformed or unsupported ModelArts predictions fail explicitly', () => {
  assert.throws(() => normalizeModelArtsPrediction({ predicted_label: 'cat', scores: [['cat', 0.99]] }), /未包含支持/);
  assert.throws(() => normalizeModelArtsPrediction({ predicted_label: 'portrait', scores: [] }), /未包含支持/);
});

test('ModelArts-only recommendations depend only on semantics, goal and metadata', () => {
  const inference = { label: 'text_screen', confidence: 0.9, frameCount: 1, frameAgreement: 1 };
  const first = recommendModelArtsParameters({ kind: 'video', inference, metadata: { ...metadata, hasAudio: false }, goal: 'balanced' });
  const second = recommendModelArtsParameters({ kind: 'video', inference, metadata: { ...metadata, hasAudio: false, complexity: 1, motion: 1 }, goal: 'balanced' });
  assert.deepEqual(first, second);
  assert.equal(first.strategy, 'modelarts-only');
  assert.equal(first.model, 'smartpress-modelarts-only-v2');
  assert.equal(first.semanticSchemaVersion, '2.0');
  assert.equal(first.semanticProfile.source, 'label-prior');
  assert.equal(first.semanticProfile.attributes.textDetail.value, 'high');
  assert.equal(first.decision.numericAuthority, 'rule-engine');
  assert.equal(first.audioBitrate, null);

  const image = recommendModelArtsParameters({ kind: 'image', inference, metadata, goal: 'quality', resolution: '480' });
  assert.equal(image.format, 'jpeg');
  assert.equal(image.scale, 'scale=-2:480');
});

test('multi-frame semantic inference aggregates confidence and frame agreement', async () => {
  const predictions = [
    { label: 'portrait', confidence: 0.9, scores: [{ label: 'portrait', score: 0.9 }, { label: 'high_motion', score: 0.1 }] },
    { label: 'portrait', confidence: 0.8, scores: [{ label: 'portrait', score: 0.8 }, { label: 'high_motion', score: 0.2 }] },
    { label: 'high_motion', confidence: 0.95, scores: [{ label: 'high_motion', score: 0.95 }, { label: 'portrait', score: 0.05 }] }
  ];
  let index = 0;
  const inference = await inferMediaWithModelArts({
    file: 'unused.jpg',
    kind: 'image',
    metadata: { duration: 0 },
    client: { predict: async () => predictions[index++] },
    extractFrames: async () => Array.from({ length: 3 }, () => ({ buffer: Buffer.from('ffd8ff'), timestampSeconds: 0 })),
    modelId: 'model-test',
    serviceId: 'service-test'
  });
  assert.equal(inference.label, 'portrait');
  assert.equal(inference.frameCount, 3);
  assert.ok(Math.abs(inference.frameAgreement - 2 / 3) < 0.0001);
  assert.equal(inference.modelId, 'model-test');
  assert.equal(inference.scenarioLabel, '人物／访谈');
  assert.equal(inference.semanticProfile.label, 'portrait');
  assert.equal(inference.semanticProfile.provider, 'huawei-modelarts');
  assert.equal(inference.semanticProfile.modelId, 'model-test');
  assert.equal(inference.semanticProfile.source, 'label-prior');
});

test('ModelArts-only completes real image compression without v4 features', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-modelarts-image-'));
  try {
    const { job, store } = await createJob(directory);
    const queue = new CompressionQueue({
      store,
      enableVmaf: false,
      modelArtsClient: {
        predict: async (image) => {
          assert.ok(Buffer.isBuffer(image) && image.length > 2);
          return normalizeModelArtsPrediction({ predicted_label: 'text_screen', scores: [['text_screen', 0.96], ['portrait', 0.04]] });
        }
      }
    });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    assert.equal(completed.analysis.features, null);
    assert.equal(completed.recommendation.strategy, 'modelarts-only');
    assert.equal(completed.modelArts.label, 'text_screen');
    assert.equal(completed.modelArts.frameCount, 1);
    assert.ok(completed.metrics.compressedSize > 0);
    assert.ok(completed.metrics.ssim !== null);
    assert.equal(completed.explanation.provenance.externalLlmUsed, false);
    assert.equal(completed.explanation.parameters.quality, completed.recommendation.quality);
    assert.equal(completed.explanation.parameters.format, completed.recommendation.format);
    assert.equal(completed.explanation.measuredFeatures.length, 0);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('ModelArts failure marks the job failed without a v4 fallback or token leakage', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-modelarts-failure-'));
  try {
    const { job, store } = await createJob(directory);
    const token = 'test-token-must-not-leak';
    const client = new ModelArtsClient({
      endpoint: 'http://127.0.0.1:9/invocations',
      token,
      fetchImpl: async () => new Response('failure', { status: 500 })
    });
    const queue = new CompressionQueue({ store, enableVmaf: false, modelArtsClient: client });
    await queue.process(job);
    const failed = store.get(job.id);
    assert.equal(failed.status, 'failed');
    assert.equal(failed.recommendation, undefined);
    assert.equal(failed.analysis.features, null);
    // 对外错误已脱敏：不再暴露上游 HTTP 状态与实现细节。
    assert.match(failed.error, /内容语义服务当前不可用/);
    assert.doesNotMatch(failed.error, /HTTP 500|ModelArts/);
    assert.ok(!failed.error.includes(token));
    // 排查用的 errorDetail 保留上下文，但同样不得包含凭据。
    assert.ok(!(failed.errorDetail || '').includes(token));
    const persisted = await readFile(path.join(store.directories.jobs, `${job.id}.json`), 'utf8');
    assert.ok(!persisted.includes(token), '持久化文件不得包含凭据');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('ModelArts provider errors expose deployment status without leaking credentials', async () => {
  const apiKey = 'test-key-must-not-leak';
  const client = new ModelArtsClient({
    endpoint: 'https://example.com/v2/infer/service',
    authType: 'api-key',
    apiKey,
    fetchImpl: async () => Response.json({
      error_code: 'ModelArts.4203',
      error_msg: `Service test is unavailable with status: DEPLOYING; key=${apiKey}`
    }, { status: 503 })
  });
  await assert.rejects(() => client.predict(Buffer.from('ffd8ff')), (error) => {
    assert.match(error.message, /HTTP 503/);
    assert.match(error.message, /ModelArts\.4203/);
    assert.match(error.message, /DEPLOYING/);
    assert.ok(!error.message.includes(apiKey));
    return true;
  });
});

test('ModelArts-only analyzes three video frames and completes CPU compression', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-modelarts-video-'));
  try {
    const input = path.join(directory, 'sample.mp4');
    await execFileAsync('ffmpeg', [
      '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24:duration=3',
      '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', input
    ]);
    const store = await createStore(path.join(directory, 'data'));
    const job = await store.create({
      id: '00000000-0000-4000-8000-000000000098',
      originalName: 'sample.mp4',
      kind: 'video',
      goal: 'balanced',
      resolution: 'original',
      strategy: 'modelarts-only',
      status: 'queued',
      stage: 'queued',
      progress: 0,
      inputPath: input,
      createdAt: new Date().toISOString()
    });
    let calls = 0;
    const queue = new CompressionQueue({
      store,
      enableVmaf: false,
      qualityTargets: { balanced: { ssim: 0, vmaf: null, crfStep: 2 } },
      modelArtsClient: {
        predict: async (image) => {
          calls += 1;
          assert.ok(image.length > 2);
          return normalizeModelArtsPrediction({ predicted_label: 'high_motion', scores: [['high_motion', 0.88], ['general', 0.12]] });
        }
      },
      modelArtsOptions: { sampleCount: 3, modelId: 'model-video', serviceId: 'service-video' }
    });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    assert.equal(calls, 3);
    assert.equal(completed.modelArts.frameCount, 3);
    assert.equal(completed.modelArts.modelId, 'model-video');
    assert.equal(completed.analysis.features, null);
    assert.equal(completed.recommendation.strategy, 'modelarts-only');
    assert.equal(completed.recommendation.codec, 'libx264');
    assert.ok(completed.metrics.compressedSize > 0);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('cancelling an active ModelArts inference cancels the job', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-modelarts-cancel-'));
  try {
    const { job, store } = await createJob(directory);
    let markStarted;
    const started = new Promise((resolve) => { markStarted = resolve; });
    const queue = new CompressionQueue({
      store,
      enableVmaf: false,
      modelArtsClient: {
        predict: async (_image, { signal }) => {
          markStarted();
          return new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => reject(new Error('CANCELLED')), { once: true });
          });
        }
      }
    });
    const processing = queue.process(job);
    await started;
    assert.equal(queue.cancel(job.id), true);
    await processing;
    const cancelled = store.get(job.id);
    assert.equal(cancelled.status, 'cancelled');
    assert.equal(cancelled.recommendation, undefined);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

function developmentClip(category, index, overrides = {}) {
  const sourceClipId = `dev-${category.replace(/[^a-z0-9]+/gi, '-')}-${index}`;
  return {
    name: `Development ${category} ${index}`,
    sourceClipId,
    input: `data/benchmark/development/${sourceClipId}.mp4`,
    category,
    source: `https://example.com/videos/${sourceClipId}`,
    license: 'Test open license',
    attribution: 'Test attribution',
    evaluationAllowed: true,
    redistributionOfDerivedClipsAllowed: true,
    hardNegativeFor: [],
    ...overrides
  };
}

test('v5 dataset preparation splits complete source clips and retains provenance', () => {
  const manifest = Object.keys(CATEGORY_LABELS).flatMap((category) => (
    [0, 1, 2].map((index) => developmentClip(category, index, {
      tags: index === 0 ? ['hard-negative'] : [],
      hardNegativeFor: index === 0 ? ['high_motion'] : []
    }))
  ));
  const plan = buildClipPlan(manifest, {
    rootDirectory: '/tmp/smartpress-dataset-test',
    validationClipsPerClass: 1,
    requireBalanced: true,
    holdoutManifest: []
  });
  assert.equal(plan.counts.clips, 21);
  assert.equal(plan.counts.trainClips, 14);
  assert.equal(plan.counts.validationClips, 7);
  for (const label of Object.values(CATEGORY_LABELS)) {
    assert.deepEqual(plan.counts.byLabel[label], { total: 3, train: 2, validation: 1 });
  }
  assert.ok(plan.clips.every((clip) => clip.sourceClipId && clip.license && clip.attribution));
  assert.ok(plan.clips.every((clip) => clip.evaluationAllowed === true));
  assert.ok(plan.clips.some((clip) => clip.tags.includes('hard-negative')));
  assert.ok(plan.clips.some((clip) => clip.hardNegativeFor.includes('high_motion')));
  assert.equal(plan.splitPolicy, 'deterministic source-clip split; last N sourceClipIds per class are validation');
});

test('v5 dataset preparation rejects holdout overlap and synthetic training clips', () => {
  const manifest = Object.keys(CATEGORY_LABELS).flatMap((category) => (
    [0, 1].map((index) => developmentClip(category, index))
  ));
  const first = manifest[0];
  assert.throws(() => buildClipPlan(manifest, {
    rootDirectory: '/tmp/smartpress-dataset-test',
    holdoutManifest: [{ sourceClipId: first.sourceClipId }]
  }), /holdout 重疊/);
  assert.throws(() => buildClipPlan(manifest, {
    rootDirectory: '/tmp/smartpress-dataset-test',
    holdoutManifest: [{ source: first.source }]
  }), /holdout 重疊/);
  assert.throws(() => buildClipPlan([...manifest.slice(1), { ...first, synthetic: true }], {
    rootDirectory: '/tmp/smartpress-dataset-test',
    holdoutManifest: []
  }), /Synthetic clip/);
});

test('v5 dataset preparation can require explicit source clip IDs and preserve manifest splits', () => {
  const manifest = Object.keys(CATEGORY_LABELS).flatMap((category) => (
    [0, 1].map((index) => developmentClip(category, index, {
      split: index === 0 ? 'train' : 'validation'
    }))
  ));
  const plan = buildClipPlan(manifest, {
    rootDirectory: '/tmp/smartpress-dataset-test',
    requireSourceClipId: true,
    holdoutManifest: []
  });
  assert.equal(plan.splitPolicy, 'manifest source-clip split');
  assert.equal(plan.counts.trainClips, 7);
  assert.equal(plan.counts.validationClips, 7);

  const legacy = developmentClip('city/traffic', 0);
  delete legacy.sourceClipId;
  assert.throws(() => sourceClipIdForItem(legacy, { requireSourceClipId: true }), /缺少 sourceClipId/);
  assert.equal(sourceClipIdForItem(legacy).sourceClipId, 'development_city_traffic_0');
});

test('v5 training aggregates frame probabilities by source clip before scoring', async () => {
  const trainPath = path.resolve('modelarts/train.py');
  const python = `
import importlib.util
import sys

spec = importlib.util.spec_from_file_location("smartpress_train", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

assert module.source_clip_id_from_filename("city-clip__03.jpg") == "city-clip"
try:
    module.source_clip_id_from_filename("missing-clip-id.jpg")
except RuntimeError:
    pass
else:
    raise AssertionError("filename without source clip id was accepted")

labels = ["a", "b", "c"]
probabilities = {
    "clip-one": [[0.60, 0.30, 0.10], [0.55, 0.40, 0.05], [0.10, 0.80, 0.10]],
    "clip-two": [[0.90, 0.05, 0.05], [0.80, 0.10, 0.10]],
    "clip-three": [[0.05, 0.10, 0.85], [0.10, 0.05, 0.85]],
}
targets = {"clip-one": 1, "clip-two": 0, "clip-three": 2}
frame_predictions = {"clip-one": [0, 0, 1], "clip-two": [0, 0], "clip-three": [2, 2]}
metrics = module.aggregate_clip_metrics(probabilities, targets, labels, frame_predictions)
assert metrics["samples"] == 3
assert metrics["accuracy"] == 1.0
assert metrics["macro_f1"] == 1.0
assert metrics["clips"][0]["sourceClipId"] == "clip-one"
assert metrics["clips"][0]["prediction"] == "b"
assert abs(metrics["clips"][0]["frameAgreement"] - 1 / 3) < 1e-9

class StringPathDataset:
    classes = ["a", "b"]
    samples = [("/tmp/train/a/clip-one__01.jpg", 0), ("/tmp/train/a/clip-one__02.jpg", 0)]

wrapped = module.ClipGroupedDataset(StringPathDataset(), "train")
assert wrapped.samples[0][2] == "clip-one"

class ConflictingDataset:
    classes = ["a", "b"]
    samples = [["same-clip__01.jpg", 0], ["same-clip__02.jpg", 1]]

try:
    module.ClipGroupedDataset(ConflictingDataset(), "validation")
except RuntimeError:
    pass
else:
    raise AssertionError("conflicting labels within a source clip were accepted")

print("clip aggregation checks passed")
`;
  const { stdout } = await execFileAsync('python3', ['-c', python, trainPath]);
  assert.match(stdout, /clip aggregation checks passed/);
});

test('v5 dataset extraction writes source-clip-prefixed frames and a provenance manifest', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-v5-dataset-'));
  try {
    await execFileAsync('ffmpeg', [
      '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24:duration=1',
      '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
      path.join(directory, 'sample.mp4')
    ]);
    const clip = {
      name: 'Sample city traffic',
      sourceClipId: 'sample-city-clip',
      sourceClipIdOrigin: 'manifest',
      splitOrigin: 'manifest',
      input: 'sample.mp4',
      category: 'city/traffic',
      label: 'city_motion',
      split: 'train',
      synthetic: false,
      source: 'https://example.com/sample-city-clip',
      license: 'Test open license',
      attribution: 'Test attribution',
      evaluationAllowed: true,
      redistributionOfDerivedClipsAllowed: true
    };
    const plan = {
      labels: ['city_motion'],
      splitPolicy: 'manifest source-clip split',
      counts: {
        clips: 1,
        trainClips: 1,
        validationClips: 0,
        byLabel: { city_motion: { total: 1, train: 1, validation: 0 } }
      },
      clips: [clip]
    };
    const result = await prepareDataset(plan, {
      rootDirectory: directory,
      outputDir: 'dataset',
      manifestOutput: 'dataset-manifest.json',
      framesPerClip: 4
    });
    const frames = await readdir(path.join(result.outputRoot, 'train', 'city_motion'));
    assert.equal(frames.length, 4);
    assert.ok(frames.every((name) => /^sample-city-clip__\d{2}\.jpg$/.test(name)));
    const datasetManifest = JSON.parse(await readFile(result.manifestPath, 'utf8'));
    assert.equal(datasetManifest.counts.trainFrames, 4);
    assert.equal(datasetManifest.clips[0].sourceClipId, 'sample-city-clip');
    assert.equal(datasetManifest.clips[0].frameCount, 4);
    assert.equal(datasetManifest.holdoutExclusion.overlappingClips, 0);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

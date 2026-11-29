import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { CompressionQueue } from '../src/compressor.mjs';
import {
  buildEduVlmPrompt,
  EduVlmClient,
  inferMediaWithEduVlm,
  readEduVlmConfig,
  shouldTriggerEduVlm
} from '../src/edu-vlm.mjs';
import { normalizeModelArtsPrediction } from '../src/modelarts.mjs';
import { normalizeStructuredSemantics, SEMANTIC_LABELS } from '../src/semantic-schema.mjs';
import { createStore } from '../src/store.mjs';

const execFileAsync = promisify(execFile);

function responsePayload(content, extra = {}) {
  return {
    model: 'qwen38-27b-awq-int4',
    choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }],
    ...extra
  };
}

function validPayload(overrides = {}) {
  return {
    label: 'text_screen',
    confidence: 88,
    summary: '画面中央有高密度文字。',
    attributes: {
      textDetail: { value: 'high', confidence: 0.95, evidence: '画面中央有细小文字' },
      cameraShake: false,
      motion: 'low'
    },
    risks: [{ id: 'text_edge_bleed', severity: 'high', evidence: '文字边緣需要保护' }],
    evidence: ['简报画面含有大量文字'],
    ...overrides
  };
}

test('Edu VLM config reads EDU_API and bounds tuning values', () => {
  const config = readEduVlmConfig({
    EDU_API: 'test-secret',
    EDU_VLM_TIMEOUT_MS: 'not-a-number',
    EDU_VLM_TRIGGER_CONFIDENCE: '2',
    EDU_VLM_TRIGGER_AGREEMENT: '-1',
    EDU_VLM_SAMPLE_FRAMES: '20'
  });
  assert.equal(config.configured, true);
  assert.equal(config.apiKey, 'test-secret');
  assert.equal(config.model, 'qwen3.8-27b');
  assert.equal(config.endpoint, 'https://w2.edu101.com/v1/chat/model');
  assert.equal(config.timeoutMs, 45000);
  assert.equal(config.triggerConfidence, 1);
  assert.equal(config.triggerAgreement, 0);
  assert.equal(config.sampleCount, 6);
  assert.equal(readEduVlmConfig({}).configured, false);
});

test('Edu VLM prompt requires structured observations and forbids numeric compression parameters', () => {
  const prompt = buildEduVlmPrompt();
  assert.match(prompt, /Return ONLY one valid JSON object/);
  assert.match(prompt, /"textDetail"/);
  assert.match(prompt, /"cameraShake": \{"value": false/);
  assert.match(prompt, /Do not output CRF, bitrate, GOP, codec, preset/);
});

test('Edu VLM client sends OpenAI-style multimodal request and validates structured JSON', async () => {
  let captured;
  const client = new EduVlmClient({
    apiKey: 'test-secret',
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return new Response(JSON.stringify(responsePayload(validPayload())), { status: 200 });
    }
  });
  const result = await client.analyze([Buffer.from('ffd8ff'), Buffer.from('ffd8ff')]);
  assert.equal(captured.url, 'https://w2.edu101.com/v1/chat/model');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.headers.Authorization, 'Bearer test-secret');
  const body = JSON.parse(captured.options.body);
  assert.equal(body.model, 'qwen3.8-27b');
  assert.equal(body.stream, false);
  assert.equal(body.messages[0].content.length, 3);
  assert.equal(body.messages[0].content[1].type, 'image_url');
  assert.match(body.messages[0].content[1].image_url.url, /^data:image\/jpeg;base64,/);
  assert.equal(result.label, 'text_screen');
  assert.equal(result.confidence, 0.88);
  assert.equal(result.responseModel, 'qwen38-27b-awq-int4');
  assert.equal(result.semanticProfile.source, 'provider-structured');
  assert.equal(result.semanticProfile.attributes.textDetail.value, 'high');
  assert.equal(result.semanticProfile.attributes.cameraShake.value, false);
  assert.equal(result.semanticProfile.attributes.faces.value, 'unknown');
  assert.ok(!JSON.stringify(result).includes('test-secret'));
});

test('Edu VLM client parses fenced JSON and strips unsupported numeric advice from evidence', async () => {
  const client = new EduVlmClient({
    apiKey: 'test-secret',
    fetchImpl: async () => new Response(JSON.stringify(responsePayload(`\`\`\`json\n${JSON.stringify(validPayload({
      summary: '可見文字；CRF 12 已忽略',
      evidence: 'GOP 30 不应该成为系统参数'
    }))}\n\`\`\``)), { status: 200 })
  });
  const result = await client.analyze([Buffer.from('ffd8ff')]);
  assert.equal(result.label, 'text_screen');
  assert.ok(!result.summary.includes('CRF 12'));
  assert.ok(!JSON.stringify(result.semanticProfile.evidence).includes('GOP 30'));
});

test('Edu VLM client treats HTTP 200 error payloads as failures and redacts credentials', async () => {
  const client = new EduVlmClient({
    apiKey: 'test-secret',
    fetchImpl: async () => new Response(JSON.stringify({ value: 'error', msg: '模型不可用！test-secret' }), { status: 200 })
  });
  await assert.rejects(() => client.analyze([Buffer.from('ffd8ff')]), (error) => {
    assert.match(error.message, /HTTP 200/);
    assert.match(error.message, /模型不可用/);
    assert.ok(!error.message.includes('test-secret'));
    return true;
  });
});

test('Edu VLM client rejects unsupported semantic attribute values explicitly', async () => {
  const client = new EduVlmClient({
    apiKey: 'test-secret',
    fetchImpl: async () => new Response(JSON.stringify(responsePayload(validPayload({
      attributes: { motion: 'extreme' }
    }))), { status: 200 })
  });
  await assert.rejects(() => client.analyze([Buffer.from('ffd8ff')]), /不支持的语义属性值/);
});

test('Edu VLM trigger is on-demand unless confidence or frame agreement is low', () => {
  assert.equal(shouldTriggerEduVlm({ confidence: 0.8, frameAgreement: 0.9 }).triggered, false);
  assert.equal(shouldTriggerEduVlm({ confidence: 0.4, frameAgreement: 0.9 }).triggered, true);
  assert.equal(shouldTriggerEduVlm({ confidence: 0.8, frameAgreement: 0.4 }).triggered, true);
  assert.equal(shouldTriggerEduVlm({ confidence: 0.99, frameAgreement: 0.99 }, { force: true }).triggered, true);
});

test('multi-frame Edu VLM inference preserves extraction metadata and abort signal', async () => {
  const frames = [
    { buffer: Buffer.from('ffd8ff'), timestampSeconds: 0 },
    { buffer: Buffer.from('ffd8ff'), timestampSeconds: 2 },
    { buffer: Buffer.from('ffd8ff'), timestampSeconds: 4 }
  ];
  const controller = new AbortController();
  const result = await inferMediaWithEduVlm({
    file: '/tmp/example.mp4',
    kind: 'video',
    metadata: { duration: 6 },
    sampleCount: 3,
    signal: controller.signal,
    extractFrames: async (file, kind, metadata, options) => {
      assert.equal(file, '/tmp/example.mp4');
      assert.equal(kind, 'video');
      assert.equal(metadata.duration, 6);
      assert.equal(options.sampleCount, 3);
      return frames;
    },
    client: {
      analyze: async (images, options) => {
        assert.equal(images.length, 3);
        assert.equal(options.signal, controller.signal);
        return { label: 'general', confidence: 0.7 };
      }
    }
  });
  assert.equal(result.frameCount, 3);
  assert.equal(result.frameAgreement, null);
  assert.deepEqual(result.samples.map((sample) => sample.timestampSeconds), [0, 2, 4]);
  assert.ok(result.extractionMs >= 0);
  assert.ok(result.inferenceMs >= 0);
});

async function createQueueJob(directory, strategy, id) {
  const input = path.join(directory, 'sample.png');
  await execFileAsync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x180', '-frames:v', '1', input]);
  const store = await createStore(path.join(directory, 'data'));
  const job = await store.create({
    id,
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

function structuredEduResult(overrides = {}) {
  const label = 'text_screen';
  const confidence = 0.92;
  return {
    provider: 'edu-qwen-vlm',
    modelId: 'test-vlm',
    responseModel: 'test-vlm-response',
    label,
    scenarioLabel: SEMANTIC_LABELS[label],
    confidence,
    scores: [{ label, score: confidence }],
    semanticProfile: normalizeStructuredSemantics({
      attributes: {
        textDetail: { value: 'high', confidence: 0.95, evidence: '高密度文字' },
        fineTexture: { value: 'moderate', confidence: 0.8, evidence: '圖表细节' }
      },
      risks: [],
      evidence: ['可見高密度文字']
    }, { label, confidence, provider: 'edu-qwen-vlm', modelId: 'test-vlm', strict: true }),
    summary: '可見高密度文字同圖表。',
    frameCount: 1,
    frameAgreement: null,
    extractionMs: 1,
    inferenceMs: 1,
    totalMs: 2,
    samples: [{ timestampSeconds: 0 }],
    ...overrides
  };
}

test('edu-only completes real image compression without ModelArts or v4 features', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-edu-only-'));
  try {
    const { job, store } = await createQueueJob(directory, 'edu-only', '00000000-0000-4000-8000-000000000097');
    let calls = 0;
    const queue = new CompressionQueue({
      store,
      enableVmaf: false,
      eduVlmClient: {
        analyze: async (images) => {
          calls += 1;
          assert.equal(images.length, 1);
          return structuredEduResult();
        }
      },
      eduVlmOptions: { sampleCount: 1, modelId: 'test-vlm' }
    });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    assert.equal(calls, 1);
    assert.equal(completed.modelArts, undefined);
    assert.equal(completed.analysis.features, null);
    assert.equal(completed.eduVlm.status, 'completed');
    assert.equal(completed.recommendation.strategy, 'edu-only');
    assert.equal(completed.recommendation.model, 'smartpress-edu-vlm-v1');
    assert.equal(completed.recommendation.semanticProfile.provider, 'edu-qwen-vlm');
    assert.ok(completed.recommendation.reasons.some((reason) => reason.includes('Edu VLM')));
    assert.equal(completed.explanation.provenance.externalLlmUsed, true);
    assert.equal(completed.explanation.provenance.provider, 'edu-qwen-vlm');
    assert.ok(completed.explanation.semanticAttributes.some((attribute) => attribute.attribute === 'textDetail'));
    assert.equal(completed.explanation.measuredFeatures.length, 0);
    assert.ok(completed.metrics.compressedSize > 0);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('modelarts-edu uses completed structured observations for recommendation and explanation', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-modelarts-edu-'));
  try {
    const { job, store } = await createQueueJob(directory, 'modelarts-edu', '00000000-0000-4000-8000-000000000096');
    const queue = new CompressionQueue({
      store,
      enableVmaf: false,
      modelArtsClient: {
        predict: async () => normalizeModelArtsPrediction({ predicted_label: 'general', scores: [['general', 0.4], ['text_screen', 0.35], ['portrait', 0.25]] })
      },
      eduVlmClient: { analyze: async () => structuredEduResult() },
      modelArtsOptions: { sampleCount: 1 },
      eduVlmOptions: { sampleCount: 1, modelId: 'test-vlm', triggerConfidence: 0.55, triggerAgreement: 0.67 }
    });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    assert.equal(completed.modelArts.label, 'general');
    assert.equal(completed.eduVlm.status, 'completed');
    assert.equal(completed.recommendation.strategy, 'modelarts-edu');
    assert.equal(completed.recommendation.scenario, 'text_screen');
    assert.equal(completed.recommendation.semanticProfile.provider, 'edu-qwen-vlm');
    assert.equal(completed.explanation.provenance.provider, 'edu-qwen-vlm');
    assert.equal(completed.explanation.provenance.externalLlmUsed, true);
    assert.ok(completed.explanation.semanticAttributes.some((attribute) => attribute.attribute === 'fineTexture'));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('modelarts-edu falls back to ModelArts when the external API fails', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-modelarts-edu-fallback-'));
  try {
    const { job, store } = await createQueueJob(directory, 'modelarts-edu', '00000000-0000-4000-8000-000000000095');
    const queue = new CompressionQueue({
      store,
      enableVmaf: false,
      modelArtsClient: {
        predict: async () => normalizeModelArtsPrediction({ predicted_label: 'general', scores: [['general', 0.4], ['portrait', 0.35], ['text_screen', 0.25]] })
      },
      eduVlmClient: { analyze: async () => { throw new Error('Edu VLM 测试失败'); } },
      modelArtsOptions: { sampleCount: 1 },
      eduVlmOptions: { sampleCount: 1, modelId: 'test-vlm', triggerConfidence: 0.55, triggerAgreement: 0.67 }
    });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    assert.equal(completed.eduVlm.status, 'fallback');
    assert.match(completed.eduVlm.error, /测试失败/);
    assert.equal(completed.recommendation.strategy, 'modelarts-edu');
    assert.equal(completed.recommendation.scenario, 'general');
    assert.equal(completed.explanation.provenance.provider, 'huawei-modelarts');
    assert.equal(completed.explanation.provenance.externalLlmUsed, false);
    assert.ok(completed.explanation.limitations.some((item) => item.includes('Edu VLM 深度分析未完成')));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

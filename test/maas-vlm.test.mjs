import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { CompressionQueue } from '../src/compressor.mjs';
import {
  createExternalVlmClient,
  DEFAULT_MAAS_VLM_ENDPOINT,
  DEFAULT_MAAS_VLM_MODEL,
  MAAS_VLM_PROVIDER,
  MaasVlmClient,
  readExternalVlmConfig,
  readMaasVlmConfig
} from '../src/maas-vlm.mjs';
import { normalizeStructuredSemantics } from '../src/semantic-schema.mjs';
import { createStore } from '../src/store.mjs';

const execFileAsync = promisify(execFile);

function responsePayload(content, extra = {}) {
  return {
    model: DEFAULT_MAAS_VLM_MODEL,
    choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }],
    ...extra
  };
}

function validPayload(overrides = {}) {
  return {
    label: 'text_screen',
    confidence: 0.91,
    summary: '画面包含高密度文字。',
    attributes: {
      textDetail: { value: 'high', confidence: 0.95, evidence: '细小文字需要保护' },
      motion: 'low'
    },
    risks: [{ id: 'text_edge_bleed', severity: 'high', evidence: '文字边緣容易模糊' }],
    evidence: ['简报画面含有大量文字'],
    ...overrides
  };
}

test('MaaS config uses the documented endpoint/model and bounds tuning values', () => {
  const config = readMaasVlmConfig({
    MAAS_API: 'test-secret',
    MAAS_VLM_TIMEOUT_MS: 'not-a-number',
    MAAS_VLM_TRIGGER_CONFIDENCE: '2',
    MAAS_VLM_TRIGGER_AGREEMENT: '-1',
    MAAS_VLM_SAMPLE_FRAMES: '20'
  });
  assert.equal(config.configured, true);
  assert.equal(config.apiKey, 'test-secret');
  assert.equal(config.provider, MAAS_VLM_PROVIDER);
  assert.equal(config.endpoint, DEFAULT_MAAS_VLM_ENDPOINT);
  assert.equal(config.model, DEFAULT_MAAS_VLM_MODEL);
  assert.equal(config.timeoutMs, 45000);
  assert.equal(config.thinking, 'disabled');
  assert.equal(config.maxCompletionTokens, 2048);
  assert.equal(config.triggerConfidence, 1);
  assert.equal(config.triggerAgreement, 0);
  assert.equal(config.sampleCount, 6);
  assert.equal(readMaasVlmConfig({}).configured, false);
});

test('external VLM selection prefers MaaS and falls back to Edu', () => {
  const maas = readExternalVlmConfig({ MAAS_API: 'maas-secret', EDU_API: 'edu-secret' });
  assert.equal(maas.providerType, 'maas');
  assert.equal(maas.apiKey, 'maas-secret');
  const edu = readExternalVlmConfig({ EDU_API: 'edu-secret' });
  assert.equal(edu.providerType, 'edu');
  assert.equal(edu.provider, 'edu-qwen-vlm');
  assert.equal(createExternalVlmClient(edu)?.provider, 'edu-qwen-vlm');
  assert.equal(createExternalVlmClient(readExternalVlmConfig({})), null);
});

test('MaaS client sends an OpenAI-compatible multimodal request and records provenance', async () => {
  let captured;
  const client = new MaasVlmClient({
    apiKey: 'test-secret',
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return new Response(JSON.stringify(responsePayload(validPayload())), { status: 200 });
    }
  });
  const result = await client.analyze([Buffer.from('ffd8ff'), Buffer.from('ffd8ff')]);
  assert.equal(captured.url, DEFAULT_MAAS_VLM_ENDPOINT);
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.headers.Authorization, 'Bearer test-secret');
  const body = JSON.parse(captured.options.body);
  assert.equal(body.model, DEFAULT_MAAS_VLM_MODEL);
  assert.equal(body.stream, false);
  assert.deepEqual(body.thinking, { type: 'disabled' });
  assert.equal(body.max_completion_tokens, 2048);
  assert.equal(body.messages[0].content.length, 3);
  assert.equal(body.messages[0].content[1].type, 'image_url');
  assert.match(body.messages[0].content[1].image_url.url, /^data:image\/jpeg;base64,/);
  assert.equal(result.provider, MAAS_VLM_PROVIDER);
  assert.equal(result.semanticProfile.provider, MAAS_VLM_PROVIDER);
  assert.equal(result.semanticProfile.source, 'provider-structured');
  assert.equal(result.label, 'text_screen');
  assert.ok(!JSON.stringify(result).includes('test-secret'));
});

test('MaaS client redacts credentials from provider errors', async () => {
  const client = new MaasVlmClient({
    apiKey: 'test-secret',
    fetchImpl: async () => new Response(JSON.stringify({ error: { message: 'invalid key test-secret' } }), { status: 401 })
  });
  await assert.rejects(() => client.analyze([Buffer.from('ffd8ff')]), (error) => {
    assert.match(error.message, /HTTP 401/);
    assert.match(error.message, /invalid key/);
    assert.ok(!error.message.includes('test-secret'));
    return true;
  });
});

test('MaaS client rejects non-HTTPS non-local endpoints', () => {
  assert.throws(() => new MaasVlmClient({ apiKey: 'test-secret', endpoint: 'http://example.com/v1/chat/completions' }), /endpoint 必须使用 HTTPS/);
});

async function createQueueJob(directory) {
  const input = path.join(directory, 'sample.png');
  await execFileAsync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x180', '-frames:v', '1', input]);
  const store = await createStore(path.join(directory, 'data'));
  const job = await store.create({
    id: '00000000-0000-4000-8000-000000000098',
    originalName: 'sample.png',
    kind: 'image',
    goal: 'balanced',
    resolution: 'original',
    strategy: 'edu-only',
    status: 'queued',
    stage: 'queued',
    progress: 0,
    inputPath: input,
    createdAt: new Date().toISOString()
  });
  return { job, store };
}

function structuredMaasResult() {
  const label = 'text_screen';
  const confidence = 0.92;
  return {
    provider: MAAS_VLM_PROVIDER,
    providerLabel: 'ModelArts MaaS DeepSeek',
    modelId: DEFAULT_MAAS_VLM_MODEL,
    label,
    scenarioLabel: '文字／简报画面',
    confidence,
    scores: [{ label, score: confidence }],
    semanticProfile: normalizeStructuredSemantics({
      attributes: { textDetail: { value: 'high', confidence: 0.95, evidence: '高密度文字' } },
      risks: [],
      evidence: ['可見高密度文字']
    }, { label, confidence, provider: MAAS_VLM_PROVIDER, modelId: DEFAULT_MAAS_VLM_MODEL, strict: true }),
    summary: '可見高密度文字。'
  };
}

test('compression queue uses MaaS provenance in recommendations and explanations', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-maas-only-'));
  try {
    const { job, store } = await createQueueJob(directory);
    const queue = new CompressionQueue({
      store,
      enableVmaf: false,
      vlmClient: { analyze: async () => structuredMaasResult() },
      vlmOptions: { sampleCount: 1, modelId: DEFAULT_MAAS_VLM_MODEL }
    });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    assert.equal(completed.eduVlm.provider, MAAS_VLM_PROVIDER);
    assert.equal(completed.recommendation.model, 'smartpress-maas-vlm-v1');
    assert.equal(completed.recommendation.semanticProfile.provider, MAAS_VLM_PROVIDER);
    assert.ok(completed.recommendation.reasons.some((reason) => reason.includes('ModelArts MaaS DeepSeek')));
    assert.equal(completed.explanation.provenance.externalLlmUsed, true);
    assert.equal(completed.explanation.provenance.provider, MAAS_VLM_PROVIDER);
    assert.ok(completed.explanation.limitations.some((item) => item.includes('ModelArts MaaS DeepSeek')));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import {
  AI_LED_DECISION_SCHEMA_VERSION,
  buildAiLedPrompt,
  normalizeAiDecision,
  recommendAiLedParameters
} from '../src/ai-led-recommender.mjs';
import { applyCodecPolicy, selectCodecPolicy } from '../src/codec-policy.mjs';
import { CompressionQueue } from '../src/compressor.mjs';
import { recommendTargetSizeParameters } from '../src/target-size.mjs';
import { EduVlmClient } from '../src/edu-vlm.mjs';
import { normalizeStructuredSemantics } from '../src/semantic-schema.mjs';
import { createStore } from '../src/store.mjs';

const execFileAsync = promisify(execFile);
const metadata = { width: 1280, height: 720, duration: 12, hasAudio: true };

function semanticPayload(overrides = {}) {
  return {
    label: 'text_screen',
    confidence: 0.9,
    summary: 'Visible slides with small text.',
    attributes: {
      textDetail: { value: 'high', confidence: 0.95, evidence: 'Small text is visible.' },
      motion: { value: 'low', confidence: 0.9, evidence: 'The slides change slowly.' }
    },
    risks: [],
    evidence: ['High-contrast text and sharp edges are visible.'],
    ...overrides
  };
}

function videoDecision(overrides = {}) {
  return {
    confidence: 0.88,
    rationale: ['Protect small text edges while keeping the file compact.'],
    evidence: ['Fine text and sharp edges are visible.'],
    video: { codec: 'h264', crf: 21, preset: 'fast', audioBitrate: 128 },
    ...overrides
  };
}

function imageDecision(overrides = {}) {
  return {
    confidence: 0.86,
    rationale: ['Preserve text edges with a high WebP quality value.'],
    evidence: ['The image contains dense text.'],
    image: { format: 'webp', quality: 86, method: 5 },
    ...overrides
  };
}

function structuredResult(decision) {
  const payload = semanticPayload();
  const profile = normalizeStructuredSemantics(payload, {
    label: payload.label,
    confidence: payload.confidence,
    provider: 'test-vlm',
    modelId: 'test-model',
    strict: true
  });
  return {
    provider: 'test-vlm',
    providerLabel: 'Test VLM',
    modelId: 'test-model',
    label: payload.label,
    scenarioLabel: '文字／屏幕内容',
    confidence: payload.confidence,
    semanticProfile: profile,
    summary: payload.summary,
    frameCount: 1,
    ...(decision ? { decision } : {})
  };
}

test('AI-led prompt exposes only bounded decision fields and forbids executable commands', () => {
  const prompt = buildAiLedPrompt({ kind: 'video', metadata, goal: 'balanced', resolution: 'original' });
  assert.match(prompt, /core compression decision model/);
  assert.match(prompt, /"decision"/);
  assert.match(prompt, /h264 16-30, h265 16-32, av1 16-40/);
  assert.match(prompt, /Do not output FFmpeg commands, shell commands, file paths, URLs, or credentials/);
  assert.match(prompt, /falls back to a semantic rule policy/);
});

test('AI decision validation enforces types, ranges, enums, and audio constraints', () => {
  const normalized = normalizeAiDecision(videoDecision(), { kind: 'video', metadata, goal: 'balanced' });
  assert.equal(normalized.schemaVersion, AI_LED_DECISION_SCHEMA_VERSION);
  assert.deepEqual(normalized.video, { codec: 'h264', crf: 21, preset: 'fast', audioBitrate: 128 });
  assert.throws(() => normalizeAiDecision(videoDecision({ video: { codec: 'h264', crf: 99, preset: 'fast', audioBitrate: 128 } }), { kind: 'video', metadata }), /CRF/);
  assert.throws(() => normalizeAiDecision(videoDecision({ video: { codec: 'shell', crf: 22, preset: 'medium', audioBitrate: 128 } }), { kind: 'video', metadata }), /白名单/);
  assert.throws(() => normalizeAiDecision(videoDecision({ video: { codec: 'h264', crf: 22, preset: 'medium', audioBitrate: 999 } }), { kind: 'video', metadata }), /音频码率/);
  assert.throws(() => normalizeAiDecision(videoDecision(), { kind: 'video', metadata: { ...metadata, hasAudio: false } }), /没有音轨/);
  assert.throws(() => normalizeAiDecision(imageDecision({ image: { format: 'png', quality: 80, method: 4 } }), { kind: 'image', metadata }), /白名单/);
});

test('AI-led recommendation uses model-selected values and records constrained authority', () => {
  const recommendation = recommendAiLedParameters({
    kind: 'video',
    inference: structuredResult(normalizeAiDecision(videoDecision(), { kind: 'video', metadata })),
    metadata,
    goal: 'balanced',
    providerLabel: 'Test VLM'
  });
  assert.equal(recommendation.strategy, 'ai-led');
  assert.equal(recommendation.crf, 21);
  assert.equal(recommendation.preset, 'fast');
  assert.equal(recommendation.codecChoice, 'h264');
  assert.equal(recommendation.decision.numericAuthority, 'external-vlm-constrained');
  assert.equal(recommendation.decision.fallbackUsed, false);
  assert.equal(recommendation.decision.rationale[0], 'Protect small text edges while keeping the file compact.');
  assert.ok(recommendation.reasons.some((reason) => reason.includes('CPU／FFmpeg')));
});

test('codec policy preserves validated AI-led CRF instead of applying a second codec offset', () => {
  const base = recommendAiLedParameters({
    kind: 'video',
    inference: structuredResult(normalizeAiDecision(videoDecision({ video: { codec: 'h265', crf: 19, preset: 'slow', audioBitrate: 128 } }), { kind: 'video', metadata })),
    metadata,
    goal: 'quality'
  });
  const policy = selectCodecPolicy({
    requestedCodec: 'h265',
    requestedBy: 'ai',
    metadata,
    availableEncoders: new Set(['libx265'])
  });
  const recommendation = applyCodecPolicy(base, policy, { preserveAiDecision: true });
  assert.equal(recommendation.codec, 'libx265');
  assert.equal(recommendation.crf, 19);
  assert.equal(recommendation.preset, 'slow');
  assert.equal(recommendation.model, 'smartpress-ai-led-codec-v1');
  assert.equal(recommendation.aiDecisionPreserved, true);
  assert.equal(recommendation.codecRequestedBy, 'ai');
  assert.equal(recommendation.decision.numericAuthority, 'external-vlm-constrained');
});

test('AI-led target-size mode keeps the validated preset while the size budget owns bitrate', () => {
  const base = recommendAiLedParameters({
    kind: 'video',
    inference: structuredResult(normalizeAiDecision(videoDecision({ video: { codec: 'h265', crf: 19, preset: 'slow', audioBitrate: 128 } }), { kind: 'video', metadata })),
    metadata,
    goal: 'quality'
  });
  const policy = selectCodecPolicy({
    requestedCodec: 'h265',
    requestedBy: 'ai',
    metadata,
    targetSizeMode: true,
    availableEncoders: new Set(['libx265'])
  });
  const recommendation = recommendTargetSizeParameters({
    baseRecommendation: base,
    metadata,
    targetSizeBytes: 1024 * 1024,
    codecPolicy: policy
  });
  assert.equal(recommendation.codec, 'libx265');
  assert.equal(recommendation.preset, 'slow');
  assert.equal(recommendation.rateControl, 'two-pass-abr');
  assert.ok(recommendation.bitrateKbps > 0);
  assert.equal(recommendation.decision.numericAuthority, 'external-vlm-constrained');
});

test('VLM parameters mode returns validated decisions but keeps invalid decisions out of job data', async () => {
  const validClient = new EduVlmClient({
    apiKey: 'test-secret',
    fetchImpl: async () => new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ ...semanticPayload(), decision: videoDecision() }) } }]
    }), { status: 200 })
  });
  const valid = await validClient.analyze([Buffer.from('ffd8ff')], {
    decisionMode: 'parameters',
    kind: 'video',
    metadata,
    goal: 'balanced',
    resolution: 'original'
  });
  assert.equal(valid.decision.video.crf, 21);
  assert.equal(valid.decisionError, undefined);

  const invalidClient = new EduVlmClient({
    apiKey: 'test-secret',
    fetchImpl: async () => new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ ...semanticPayload(), decision: videoDecision({ video: { codec: 'h264', crf: 99, preset: 'fast', audioBitrate: 128 } }) }) } }]
    }), { status: 200 })
  });
  const invalid = await invalidClient.analyze([Buffer.from('ffd8ff')], {
    decisionMode: 'parameters',
    kind: 'video',
    metadata,
    goal: 'balanced',
    resolution: 'original'
  });
  assert.equal(invalid.decision, undefined);
  assert.match(invalid.decisionError, /CRF/);
  assert.ok(!JSON.stringify(invalid).includes('crf":99'));
});

async function createImageJob(directory, id) {
  const input = path.join(directory, 'sample.png');
  await execFileAsync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x180', '-frames:v', '1', input]);
  const store = await createStore(path.join(directory, 'data'));
  const job = await store.create({
    id,
    originalName: 'sample.png',
    kind: 'image',
    goal: 'balanced',
    resolution: 'original',
    strategy: 'ai-led',
    status: 'queued',
    stage: 'queued',
    progress: 0,
    inputPath: input,
    createdAt: new Date().toISOString()
  });
  return { job, store };
}

test('ai-led queue completes real image compression without ModelArts or v4 features', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-ai-led-'));
  try {
    const { job, store } = await createImageJob(directory, '00000000-0000-4000-8000-000000000099');
    const queue = new CompressionQueue({
      store,
      enableVmaf: false,
      vlmClient: {
        analyze: async (_images, options) => {
          assert.equal(options.decisionMode, 'parameters');
          return structuredResult(normalizeAiDecision(imageDecision(), { kind: 'image', metadata: options.metadata }));
        }
      },
      vlmOptions: { sampleCount: 1, modelId: 'test-model' }
    });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    assert.equal(completed.analysis.features, null);
    assert.equal(completed.modelArts, undefined);
    assert.equal(completed.aiDecision.status, 'completed');
    assert.ok(['webp', 'jpeg'].includes(completed.recommendation.format));
    assert.equal(completed.recommendation.quality, 86);
    assert.equal(completed.recommendation.decision.numericAuthority, 'external-vlm-constrained');
    assert.equal(completed.explanation.provenance.parameterAuthority, 'external-vlm-constrained-recommendation-and-quality-loop');
    assert.ok(completed.explanation.limitations.some((item) => item.includes('AI 主导决策')));
    assert.ok(completed.metrics.compressedSize > 0);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('ai-led queue records and explains a safe semantic-rule fallback for invalid decisions', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-ai-led-fallback-'));
  try {
    const { job, store } = await createImageJob(directory, '00000000-0000-4000-8000-000000000100');
    const queue = new CompressionQueue({
      store,
      enableVmaf: false,
      vlmClient: {
        analyze: async () => structuredResult(imageDecision({ image: { format: 'webp', quality: 99, method: 4 } }))
      },
      vlmOptions: { sampleCount: 1, modelId: 'test-model' }
    });
    await queue.process(job);
    const completed = store.get(job.id);
    assert.equal(completed.status, 'completed', completed.error);
    assert.equal(completed.aiDecision.status, 'fallback');
    assert.equal(completed.aiDecision.fallbackUsed, true);
    assert.equal(completed.recommendation.decision.numericAuthority, 'rule-engine-fallback');
    assert.ok(completed.recommendation.reasons.some((reason) => reason.includes('安全校验')));
    assert.ok(completed.explanation.limitations.some((item) => item.includes('回退到语义规则策略')));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

import { performance } from 'node:perf_hooks';
import { extractInferenceFrames } from './analyzer.mjs';
import {
  aggregateSemanticProfiles,
  buildLabelPriorSemantics,
  normalizeSemanticLabel,
  normalizeStructuredSemantics,
  SEMANTIC_LABELS
} from './semantic-schema.mjs';

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function normalizeScore(value) {
  const score = Number(value);
  if (!Number.isFinite(score)) return null;
  return clamp(score > 1 && score <= 100 ? score / 100 : score, 0, 1);
}

function unwrapResponse(payload) {
  return payload?.data?.resp_data?.[0] || payload?.prediction || payload || {};
}

function normalizeScores(rawScores) {
  const scores = new Map();
  if (Array.isArray(rawScores)) {
    for (const item of rawScores) {
      if (Array.isArray(item)) {
        const label = normalizeSemanticLabel(item[0]);
        const score = normalizeScore(item[1]);
        if (SEMANTIC_LABELS[label] && score !== null) scores.set(label, score);
      } else if (item && typeof item === 'object') {
        const label = normalizeSemanticLabel(item.label || item.class || item.name);
        const score = normalizeScore(item.score ?? item.confidence);
        if (SEMANTIC_LABELS[label] && score !== null) scores.set(label, score);
      }
    }
  } else if (rawScores && typeof rawScores === 'object') {
    for (const [rawLabel, rawScore] of Object.entries(rawScores)) {
      const label = normalizeSemanticLabel(rawLabel);
      const score = normalizeScore(rawScore);
      if (SEMANTIC_LABELS[label] && score !== null) scores.set(label, score);
    }
  }
  return [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([label, score]) => ({ label, score }));
}

export class StructuredSemanticProvider {
  constructor({ providerName = 'external-multimodal', modelId = null, predictStructured } = {}) {
    if (typeof predictStructured !== 'function') throw new Error('结构化语义 provider 缺少 predictStructured 传输层。');
    this.providerName = providerName;
    this.modelId = modelId;
    this.predictStructured = predictStructured;
  }

  async predict(image, { signal } = {}) {
    if (!Buffer.isBuffer(image) || image.length < 2) throw new Error('语义 provider 输入影像无效。');
    const payload = unwrapResponse(await this.predictStructured(image, { signal }));
    const predictedLabel = normalizeSemanticLabel(payload.predicted_label || payload.label || payload.class);
    let scores = normalizeScores(payload.scores || payload.class_scores || []);
    const suppliedConfidence = normalizeScore(payload.confidence ?? payload.predicted_confidence);
    if (!scores.length && SEMANTIC_LABELS[predictedLabel] && suppliedConfidence !== null) {
      scores = [{ label: predictedLabel, score: suppliedConfidence }];
    }
    if (!scores.length) throw new Error('语义 provider 回应未包含支持的标签分数。');
    const label = SEMANTIC_LABELS[predictedLabel] ? predictedLabel : scores[0].label;
    const confidence = scores.find((score) => score.label === label)?.score ?? suppliedConfidence ?? scores[0].score;
    const hasStructuredSemantics = payload.attributes !== undefined || payload.risks !== undefined || payload.evidence !== undefined || payload.semanticProfile !== undefined;
    const structuredPayload = payload.semanticProfile || payload;
    const semanticProfile = hasStructuredSemantics
      ? normalizeStructuredSemantics(structuredPayload, {
          label,
          confidence,
          provider: this.providerName,
          modelId: this.modelId,
          strict: true
        })
      : buildLabelPriorSemantics({ label, confidence }, { provider: this.providerName, modelId: this.modelId });

    return {
      provider: this.providerName,
      label,
      confidence,
      scores,
      semanticProfile
    };
  }
}

export async function inferMediaWithSemanticProvider({
  file,
  kind,
  metadata,
  client,
  providerName = client?.providerName || 'semantic-provider',
  extractFrames = extractInferenceFrames,
  sampleCount,
  modelId = client?.modelId || null,
  serviceId = null,
  signal
}) {
  if (!client?.predict) throw new Error(`${providerName} 策略未设定推理用户端。`);
  const extractionStartedAt = performance.now();
  const frames = await extractFrames(file, kind, metadata, {
    sampleCount: sampleCount ?? (kind === 'video' && metadata.duration > 90 ? 6 : 3)
  });
  const extractionMs = performance.now() - extractionStartedAt;
  const predictions = [];
  let inferenceMs = 0;

  for (const frame of frames) {
    const startedAt = performance.now();
    predictions.push({ timestampSeconds: frame.timestampSeconds, ...(await client.predict(frame.buffer, { signal })) });
    inferenceMs += performance.now() - startedAt;
  }

  const totals = new Map();
  for (const prediction of predictions) {
    for (const score of prediction.scores) {
      totals.set(score.label, (totals.get(score.label) || 0) + score.score);
    }
  }
  const scores = [...totals.entries()]
    .map(([label, score]) => ({ label, score: score / predictions.length }))
    .sort((a, b) => b.score - a.score);
  if (!scores.length) throw new Error(`${providerName} 未返回可用语义分数。`);
  const label = scores[0].label;
  const totalScore = scores.reduce((sum, item) => sum + item.score, 0);
  const confidence = totalScore ? scores[0].score / totalScore : 0;
  const frameAgreement = predictions.filter((prediction) => prediction.label === label).length / predictions.length;
  const semanticProfile = aggregateSemanticProfiles(predictions, { label, confidence, provider: providerName, modelId });

  return {
    provider: providerName,
    label,
    scenarioLabel: SEMANTIC_LABELS[label],
    confidence,
    scores,
    semanticProfile,
    frameCount: predictions.length,
    frameAgreement,
    extractionMs,
    inferenceMs,
    totalMs: extractionMs + inferenceMs,
    modelId,
    serviceId,
    samples: predictions.map((prediction) => ({
      timestampSeconds: prediction.timestampSeconds,
      label: prediction.label,
      confidence: prediction.confidence
    }))
  };
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeModelArtsPrediction } from '../src/modelarts.mjs';
import { recommendModelArtsParameters } from '../src/modelarts-recommender.mjs';
import {
  aggregateSemanticProfiles,
  normalizeStructuredSemantics,
  SEMANTIC_ATTRIBUTE_DEFINITIONS
} from '../src/semantic-schema.mjs';
import { StructuredSemanticProvider } from '../src/semantic-provider.mjs';

const scores = [['text_screen', 0.9], ['portrait', 0.1]];
const metadata = { width: 1280, height: 720, duration: 6, hasAudio: false };

test('legacy seven-class responses gain compatible label-prior semantics', () => {
  const prediction = normalizeModelArtsPrediction({ predicted_label: 'text-screen', scores });
  assert.equal(prediction.label, 'text_screen');
  assert.equal(prediction.semanticProfile.schemaVersion, '2.0');
  assert.equal(prediction.semanticProfile.source, 'label-prior');
  assert.equal(prediction.semanticProfile.attributes.textDetail.value, 'high');
  assert.equal(prediction.semanticProfile.attributes.motion.value, 'unknown');
  assert.ok(prediction.semanticProfile.risks.some((risk) => risk.id === 'text_edge_bleed'));
  assert.equal(Object.keys(prediction.semanticProfile.attributes).length, Object.keys(SEMANTIC_ATTRIBUTE_DEFINITIONS).length);
});

test('structured semantic attributes are validated and encoding suggestions are ignored', () => {
  const prediction = normalizeModelArtsPrediction({
    predicted_label: 'text_screen',
    scores,
    attributes: {
      textDetail: { value: 'high', confidence: 0.95, evidence: '畫面中央有細小文字' },
      cameraShake: 'no',
      motion: 'moderate',
      screenContent: 'slides'
    },
    risks: [{ id: 'text_edge_bleed', severity: 'high', evidence: '文字邊緣需保護；CRF 12 已忽略' }],
    evidence: 'GOP 30 不應該成為系統參數',
    parameters: { crf: 12, bitrate: 200 }
  });
  const profile = prediction.semanticProfile;
  assert.equal(profile.source, 'provider-structured');
  assert.equal(profile.attributes.cameraShake.value, false);
  assert.equal(profile.attributes.screenContent.value, 'slides');
  assert.equal(profile.attributes.faces.value, 'unknown');
  assert.equal(profile.parameters, undefined);
  assert.ok(profile.evidence.every((item) => !item.includes('GOP 30')));
  assert.ok(profile.risks.flatMap((risk) => risk.evidence).every((item) => !item.includes('CRF 12')));
});

test('unknown structured attribute values fail explicitly instead of being guessed', () => {
  assert.throws(() => normalizeStructuredSemantics({
    attributes: { motion: 'extreme' }
  }, { label: 'high_motion', confidence: 0.9 }), /不支援嘅語意屬性值/);
});

test('multi-frame structured observations merge conservatively', () => {
  const first = normalizeStructuredSemantics({
    attributes: { textDetail: 'moderate', motion: 'low' },
    evidence: '第一幀文字較少'
  }, { label: 'text_screen', confidence: 0.8, provider: 'test-vlm', modelId: 'vlm-1' });
  const second = normalizeStructuredSemantics({
    attributes: { textDetail: 'high', motion: 'moderate' },
    evidence: '第二幀出現高密度文字'
  }, { label: 'text_screen', confidence: 0.9, provider: 'test-vlm', modelId: 'vlm-1' });
  const merged = aggregateSemanticProfiles([
    { label: 'text_screen', confidence: 0.8, scores: [{ label: 'text_screen', score: 0.8 }], semanticProfile: first },
    { label: 'text_screen', confidence: 0.9, scores: [{ label: 'text_screen', score: 0.9 }], semanticProfile: second }
  ], { label: 'text_screen', confidence: 0.85, provider: 'test-vlm', modelId: 'vlm-1' });
  assert.equal(merged.source, 'provider-structured');
  assert.equal(merged.attributes.textDetail.value, 'high');
  assert.equal(merged.attributes.motion.value, 'moderate');
  assert.equal(merged.provider, 'test-vlm');
  assert.equal(merged.evidence.length, 2);
});

test('provider abstraction accepts structured JSON without exposing transport credentials', async () => {
  const provider = new StructuredSemanticProvider({
    providerName: 'test-vlm',
    modelId: 'vlm-test',
    predictStructured: async (image, { signal }) => {
      assert.ok(Buffer.isBuffer(image));
      assert.ok(signal instanceof AbortSignal);
      return {
        label: 'screen',
        confidence: 88,
        attributes: { textDetail: 'high' },
        parameters: { crf: 10 },
        apiKey: 'must-not-be-returned'
      };
    }
  });
  const prediction = await provider.predict(Buffer.from('ffd8ff'), { signal: new AbortController().signal });
  assert.equal(prediction.label, 'text_screen');
  assert.equal(prediction.confidence, 0.88);
  assert.equal(prediction.semanticProfile.provider, 'test-vlm');
  assert.equal(prediction.apiKey, undefined);
  assert.equal(prediction.semanticProfile.parameters, undefined);
  assert.ok(!JSON.stringify(prediction).includes('must-not-be-returned'));
});

test('structured risks can tune parameters only through bounded recommender rules', () => {
  const prior = normalizeModelArtsPrediction({ predicted_label: 'text_screen', scores });
  const structured = normalizeModelArtsPrediction({
    predicted_label: 'text_screen',
    scores,
    attributes: { textDetail: 'high', fineTexture: 'high', darkGradients: 'high', motion: 'high', sceneCuts: 'high' }
  });
  const priorRecommendation = recommendModelArtsParameters({ kind: 'video', inference: prior, metadata, goal: 'balanced' });
  const structuredRecommendation = recommendModelArtsParameters({ kind: 'video', inference: structured, metadata, goal: 'balanced' });
  assert.ok(structuredRecommendation.crf < priorRecommendation.crf);
  assert.ok(structuredRecommendation.decision.structuredAttributeAdjustments.crfDelta >= -2);
  assert.ok(structuredRecommendation.crf >= 16);
  assert.equal(structuredRecommendation.decision.numericAuthority, 'rule-engine');
});

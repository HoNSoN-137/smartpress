import assert from 'node:assert/strict';
import test from 'node:test';
import { recommendHybridParameters } from '../src/hybrid-recommender.mjs';
import { recommendModelArtsParameters } from '../src/modelarts-recommender.mjs';
import { recommendParameters } from '../src/recommender.mjs';

const metadata = { width: 1280, height: 720, duration: 8, hasAudio: false };

// 这四组特征取自真实样片实测（bars8 / h264-compat / mandel8 / notes8）。
const SAMPLES = {
  text_screen: { motion: 0.037, complexity: 0.033, textRisk: 0.271, edgeRatio: 0.085, darkRatio: 0.178, noise: 0.0007, sceneCutRatio: 0, contrast: 0.262 },
  low_complexity: { motion: 0, complexity: 0.049, textRisk: 0.218, edgeRatio: 0.079, darkRatio: 0, noise: 0.0085, sceneCutRatio: 0, contrast: 0.171 },
  high_detail: { motion: 0.05, complexity: 0.42, textRisk: 0.55, edgeRatio: 0.5, darkRatio: 0.2, noise: 0.02, sceneCutRatio: 0, contrast: 0.4 },
  dark_noise: { motion: 0.01, complexity: 0.04, textRisk: 0.3, edgeRatio: 0.1, darkRatio: 0.7, noise: 0.2, sceneCutRatio: 0.5, contrast: 0.15 }
};

function inference(label, confidence, frameAgreement = 1) {
  return { label, confidence, frameAgreement, frameCount: 3 };
}

test('hybrid semantics are no longer an identity function on real feature sets', () => {
  const observations = [
    inference('text_screen', 0.405),
    inference('high_motion', 0.502),
    inference('crowd_motion', 0.328, 0.333),
    inference('text_screen', 0.34)
  ];
  let diverged = 0;
  for (const features of Object.values(SAMPLES)) {
    const base = recommendParameters({ kind: 'video', features, metadata, goal: 'balanced' });
    for (const item of observations) {
      const hybrid = recommendHybridParameters({ kind: 'video', features, metadata, goal: 'balanced', inference: item });
      const changed = hybrid.crf !== base.crf || hybrid.preset !== base.preset;
      if (changed) diverged += 1;
      // 无论是否分歧，都必须给出可读的依据，不能静默改参数。
      assert.ok(hybrid.reasons.length > base.reasons.length);
      assert.ok(Number.isInteger(hybrid.crf));
      assert.ok(hybrid.crf >= 16 && hybrid.crf <= 30);
    }
  }
  assert.ok(diverged >= 4, `预期至少 4 组出现分歧，实际 ${diverged}`);
});

test('low confidence semantics stay conservative and never move CRF', () => {
  const features = SAMPLES.dark_noise;
  const base = recommendParameters({ kind: 'video', features, metadata, goal: 'balanced' });
  const weak = recommendHybridParameters({
    kind: 'video',
    features,
    metadata,
    goal: 'balanced',
    inference: inference('crowd_motion', 0.328, 0.333)
  });
  assert.equal(weak.semanticAlignment, 'low_confidence');
  assert.equal(weak.crf, base.crf);
  assert.equal(weak.semanticPresetDelta, 0);
});

test('semantic-only paths keep a neutral preset instead of downgrading to fast', () => {
  // 实测缺陷：纯语义路径曾按标签 motion 旗标选 preset，notes8 掉到 fast 后体积 +65.7%。
  for (const label of ['high_motion', 'city_motion', 'crowd_motion', 'text_screen', 'low_light', 'portrait']) {
    for (const goal of ['smallest', 'balanced', 'quality']) {
      const recommendation = recommendModelArtsParameters({
        kind: 'video',
        metadata,
        goal,
        inference: inference(label, 0.9)
      });
      assert.notEqual(recommendation.preset, 'fast', `${label}/${goal} 不应落到 fast`);
      assert.equal(recommendation.preset, goal === 'smallest' ? 'veryfast' : 'medium');
      assert.ok(recommendation.reasons.some((reason) => reason.includes('Preset 采用目标档位的中性默认值')));
    }
  }
});

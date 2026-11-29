import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustTargetSizeRecommendation } from '../src/target-size.mjs';

function targetRecommendation(overrides = {}) {
  return {
    rateControl: 'two-pass-abr',
    bitrateKbps: 398,
    targetSizeBytes: 1_048_576,
    safetyMargin: 0.95,
    vbvSupported: true,
    reasons: [],
    ...overrides
  };
}

test('quality refinement uses the user target as headroom, not the safety budget', () => {
  // 实测：1 MiB 目标编出 1,000,036 B，画质未达 VMAF 90，旧实现判定无余量后一次都不重编。
  const metrics = { compressedSize: 1_000_036 };
  const adjusted = adjustTargetSizeRecommendation(targetRecommendation(), metrics, { improveQuality: true });
  assert.ok(adjusted, '目标仍有 4.6% 余量时必须允许提升码率重编');
  assert.ok(adjusted.bitrateKbps > 398);
  assert.ok(adjusted.reasons.at(-1).includes('目标仍有余量'));
});

test('quality refinement still refuses when the size result is already at the ceiling', () => {
  const metrics = { compressedSize: 1_048_576 };
  assert.equal(adjustTargetSizeRecommendation(targetRecommendation(), metrics, { improveQuality: true }), null);
  const overTarget = { compressedSize: 1_200_000 };
  assert.equal(adjustTargetSizeRecommendation(targetRecommendation(), overTarget, { improveQuality: true }), null);
});

test('oversize correction keeps shrinking the bitrate', () => {
  const adjusted = adjustTargetSizeRecommendation(targetRecommendation(), { compressedSize: 2_000_000 });
  assert.ok(adjusted.bitrateKbps < 398);
  assert.match(adjusted.reasons.at(-1), /超出目标/);
});

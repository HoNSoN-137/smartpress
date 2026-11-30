import assert from 'node:assert/strict';
import test from 'node:test';
import { QUALITY_TARGETS, needsQualityRefinement } from '../src/compressor.mjs';
import { recommendParameters } from '../src/recommender.mjs';

const metadata = { width: 1280, height: 720, duration: 8, hasAudio: true };

test('极速模式允许更高 CRF，其他目标仍封顶 30', () => {
  const features = { motion: 0.01, complexity: 0.02, textRisk: 0.1, edgeRatio: 0.05, darkRatio: 0.1, noise: 0.01, sceneCutRatio: 0 };
  const turbo = recommendParameters({ kind: 'video', features, metadata, goal: 'turbo' });
  const balanced = recommendParameters({ kind: 'video', features, metadata, goal: 'balanced' });
  assert.ok(turbo.crf >= 30, `turbo 应达到或超过 30，实际 ${turbo.crf}`);
  assert.ok(turbo.crf <= 40, 'turbo 不应超过 40');
  assert.ok(balanced.crf <= 30, 'balanced 必须仍封顶 30');
  assert.ok(turbo.crf > balanced.crf, 'turbo 的 CRF 应高于 balanced');
});

test('极速模式永不触发画质重编', () => {
  // 门槛归零 -> needsQualityRefinement 恒为 false，无论画质多差。
  const terrible = { ssim: 0.5, vmaf: 20 };
  assert.equal(needsQualityRefinement(terrible, 'turbo'), false);
  // 对照：同样分数在 balanced 下必须触发
  assert.equal(needsQualityRefinement(terrible, 'balanced'), true);
});

test('极速模式的编码与音频参数更省', () => {
  const features = { motion: 0.02, complexity: 0.02, textRisk: 0.1, edgeRatio: 0.05, darkRatio: 0.1, noise: 0.01, sceneCutRatio: 0 };
  const turbo = recommendParameters({ kind: 'video', features, metadata, goal: 'turbo' });
  const balanced = recommendParameters({ kind: 'video', features, metadata, goal: 'balanced' });
  assert.ok(['fast', 'veryfast'].includes(turbo.preset), `turbo preset 应为 fast/veryfast，实际 ${turbo.preset}`);
  assert.equal(turbo.audioBitrate, 64, 'turbo 音轨应为 64 kbps');
  assert.ok(turbo.audioBitrate < balanced.audioBitrate);
});

test('极速模式的图像品质更激进但仍合法', () => {
  const features = { motion: 0, complexity: 0.05, textRisk: 0.2, edgeRatio: 0.1, darkRatio: 0, noise: 0.01, sceneCutRatio: 0 };
  const turbo = recommendParameters({ kind: 'image', features, metadata, goal: 'turbo' });
  assert.ok(turbo.quality >= 55 && turbo.quality <= 95, `品质 ${turbo.quality} 应在合法范围`);
  assert.ok(turbo.quality < 68, 'turbo 图像品质应低于 smallest 的 68');
});

test('极速模式的门槛定义存在且为零', () => {
  assert.ok(QUALITY_TARGETS.turbo, '必须定义 turbo 门槛');
  assert.equal(QUALITY_TARGETS.turbo.ssim, 0);
  assert.equal(QUALITY_TARGETS.turbo.vmaf, 0);
});

test('未改动原有三个目标的门槛', () => {
  assert.deepEqual(QUALITY_TARGETS.smallest, { ssim: 0.94, vmaf: 78, crfStep: 1 });
  assert.deepEqual(QUALITY_TARGETS.balanced, { ssim: 0.97, vmaf: 90, crfStep: 2 });
  assert.deepEqual(QUALITY_TARGETS.quality, { ssim: 0.985, vmaf: 95, crfStep: 2 });
});

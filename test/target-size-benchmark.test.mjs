import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareMethods,
  compactMarkdown,
  methodStats,
  parseOptions
} from '../target-size-benchmark.mjs';

function outcome(overrides = {}) {
  return {
    status: 'completed',
    targetBytes: 1_000_000,
    passed: true,
    overshootBytes: 0,
    qualityPassed: true,
    ssim: 0.99,
    vmaf: 95,
    actualBytes: 900,
    attempts: 1,
    encodingMs: 1000,
    finalBitrateKbps: 700,
    ...overrides
  };
}

test('target-size CLI validates ratios, repetitions and output paths', () => {
  const defaults = parseOptions([]);
  assert.deepEqual(defaults.ratios, [0.7, 0.5, 0.3]);
  assert.equal(defaults.repetitions, 1);
  assert.equal(defaults.skipAv1, false);

  const custom = parseOptions(['--ratios=0.8,0.2', '--repetitions=3', '--markdown=/tmp/target.md']);
  assert.deepEqual(custom.ratios, [0.8, 0.2]);
  assert.equal(custom.repetitions, 3);
  assert.equal(custom.markdownPath, '/tmp/target.md');

  assert.throws(() => parseOptions(['--ratios=0.7,1']), /0 和 1/);
  assert.throws(() => parseOptions(['--ratios=0.5,0.5']), /重複/);
  assert.throws(() => parseOptions(['--repetitions=0']), /正整数/);
  assert.throws(() => parseOptions(['--markdown=']), /空路径/);
});

test('target-cap pass is the primary paired comparison criterion', () => {
  const fixed = outcome({ passed: false, overshootBytes: 100, actualBytes: 1000 });
  const closed = outcome({ passed: true, overshootBytes: 0, actualBytes: 900, qualityPassed: false });
  const comparison = compareMethods(fixed, closed);
  assert.equal(comparison.outcome, 'win');
  assert.equal(comparison.criterion, 'target-cap-pass');

  const reverse = compareMethods(
    outcome({ passed: true }),
    outcome({ passed: false, overshootBytes: 100, actualBytes: 1000 })
  );
  assert.equal(reverse.outcome, 'loss');
});

test('paired comparison handles overshoot, quality and metric tie tolerances', () => {
  const smallerOvershoot = compareMethods(
    outcome({ passed: false, overshootBytes: 200, actualBytes: 1200 }),
    outcome({ passed: false, overshootBytes: 50, actualBytes: 1050 })
  );
  assert.equal(smallerOvershoot.outcome, 'win');
  assert.equal(smallerOvershoot.criterion, 'smaller-overshoot-when-both-miss');

  const qualityWin = compareMethods(
    outcome({ qualityPassed: false, vmaf: 94 }),
    outcome({ qualityPassed: true, vmaf: 90 })
  );
  assert.equal(qualityWin.outcome, 'win');
  assert.equal(qualityWin.criterion, 'balanced-quality-pass');

  const vmafTie = compareMethods(outcome({ vmaf: 95 }), outcome({ vmaf: 95.05 }));
  assert.equal(vmafTie.outcome, 'tie');
  assert.equal(vmafTie.criterion, 'vmaf-within-0.1-tie-tolerance');
});

test('method statistics use completed runs and explicit measured denominators', () => {
  const stats = methodStats([
    outcome({ passed: true, qualityPassed: true, overshootBytes: 0, ssim: 0.99, vmaf: 95 }),
    outcome({ passed: false, qualityPassed: false, overshootBytes: 100, ssim: 0.98, vmaf: 90 }),
    outcome({ status: 'failed', passed: null, qualityPassed: null, overshootBytes: null, ssim: null, vmaf: null })
  ]);
  assert.equal(stats.resultRows, 3);
  assert.equal(stats.completedCount, 2);
  assert.equal(stats.failedCount, 1);
  assert.equal(stats.targetHitRate, 0.5);
  assert.equal(stats.qualityPassRate, 0.5);
  assert.equal(stats.medianOvershootRatio, 0.00005);
  assert.equal(stats.ssimMeasuredCount, 2);
  assert.equal(stats.vmafMeasuredCount, 2);
});

test('target-size markdown labels development results and records comparison rules', () => {
  const markdown = compactMarkdown({
    environment: {
      label: '本机',
      platform: 'darwin arm64',
      node: process.version,
      ffmpegVersion: 'ffmpeg version test',
      vmafFilterAvailable: true
    },
    options: {
      ratios: [0.5],
      repetitions: 1,
      skipAv1: false,
      output: 'data/target-size-benchmark.json',
      markdownOutput: 'data/target-size-benchmark.md'
    },
    corpus: {
      manifestPath: 'data/benchmark/real-manifest.json',
      selectedManifestCount: 1,
      manifestCount: 2
    },
    summary: {
      overall: {
        videoCount: 1,
        targetCaseCount: 1,
        readyTargetCount: 1,
        skippedTargetCount: 0,
        failedTargetCount: 0,
        completedMethodCount: 2,
        failedMethodCount: 0,
        comparablePairCount: 1
      },
      perCapCodec: [{
        ratio: 0.5,
        codecArm: 'compatibility-auto',
        skippedInputCount: 0,
        skippedRuns: 0,
        failedRuns: 0,
        fixedBudget: {
          completedCount: 1,
          targetHitRate: 1,
          medianOvershootRatio: 0,
          medianSsim: 0.99,
          medianVmaf: 95,
          averageAttempts: 1
        },
        smartpressClosedLoop: {
          completedCount: 1,
          targetHitRate: 1,
          medianOvershootRatio: 0,
          medianSsim: 0.99,
          medianVmaf: 95,
          averageAttempts: 1
        }
      }],
      pairedComparisons: [{ ratio: 0.5, codecArm: 'compatibility-auto', wins: 0, ties: 1, losses: 0 }]
    },
    errors: []
  });
  assert.match(markdown, /development corpus/);
  assert.match(markdown, /本机和 ECS 都不是 unseen test/);
  assert.match(markdown, /W\/T\/L 规则/);
  assert.match(markdown, /data\/target-size-benchmark\.md/);
});

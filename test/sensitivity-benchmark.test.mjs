import assert from 'node:assert/strict';
import test from 'node:test';
import { equalSizeComparison, qualityFloorComparison, summarizeStrategy } from '../scripts/benchmark-sensitivity-holdout.mjs';

function row({ v4Size, v4Ssim, v4Vmaf, v4Passed, size, ssim, vmaf, passed }) {
  return {
    v4: { compressedSize: v4Size, ssim: v4Ssim, vmaf: v4Vmaf, qualityPassed: v4Passed, sizeReductionPercent: 50 },
    sensitivityQualityFloor: { compressedSize: size, ssim, vmaf, qualityPassed: passed, sizeReductionPercent: 55 },
    sensitivityEqualSize: { compressedSize: size, ssim, vmaf, qualityPassed: passed, sizeReductionPercent: 55 }
  };
}

test('quality-floor comparison counts only clips where both strategies pass', () => {
  const result = qualityFloorComparison([
    row({ v4Size: 100, v4Ssim: 0.98, v4Vmaf: 93, v4Passed: true, size: 90, ssim: 0.98, vmaf: 93, passed: true }),
    row({ v4Size: 100, v4Ssim: 0.96, v4Vmaf: 88, v4Passed: false, size: 95, ssim: 0.98, vmaf: 93, passed: true }),
    row({ v4Size: 100, v4Ssim: 0.98, v4Vmaf: 93, v4Passed: true, size: 110, ssim: 0.98, vmaf: 93, passed: true })
  ]);
  assert.equal(result.smallerAtSameQualityFloorCount, 1);
  assert.equal(result.largerAtSameQualityFloorCount, 1);
  assert.equal(result.rescuedV4QualityFailures, 1);
  assert.equal(result.sensitivityQualityPassCount, 3);
});

test('equal-size comparison separates cap compliance from quality improvement', () => {
  const result = equalSizeComparison([
    row({ v4Size: 100, v4Ssim: 0.98, v4Vmaf: 93, v4Passed: true, size: 90, ssim: 0.99, vmaf: 94, passed: true }),
    row({ v4Size: 100, v4Ssim: 0.98, v4Vmaf: 93, v4Passed: true, size: 95, ssim: 0.97, vmaf: 92, passed: true }),
    row({ v4Size: 100, v4Ssim: 0.98, v4Vmaf: 93, v4Passed: true, size: 110, ssim: 0.99, vmaf: 94, passed: true })
  ]);
  assert.equal(result.capComplianceCount, 2);
  assert.equal(result.capViolationCount, 1);
  assert.equal(result.withinCapBothQualityMetricsImprovedCount, 1);
  assert.equal(result.withinCapBothQualityMetricsWorseCount, 1);
  assert.equal(result.capComplianceRate, 2 / 3);
});

test('strategy summaries consume flattened measured outputs', () => {
  const result = summarizeStrategy([
    row({ v4Size: 100, v4Ssim: 0.98, v4Vmaf: 93, v4Passed: true, size: 90, ssim: 0.99, vmaf: 94, passed: true }),
    row({ v4Size: 100, v4Ssim: 0.98, v4Vmaf: 93, v4Passed: true, size: 95, ssim: 0.97, vmaf: 92, passed: true })
  ], 'sensitivityQualityFloor');
  assert.equal(result.averageCompressedBytes, 92.5);
  assert.equal(result.averageSsim, 0.98);
  assert.equal(result.averageVmaf, 93);
  assert.equal(result.qualityPassCount, 2);
});

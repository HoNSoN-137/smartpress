import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { probeMedia } from '../src/analyzer.mjs';
import { refineVideoRecommendation } from '../src/compressor.mjs';
import {
  applySemanticCalibration,
  measuredFeatureSemanticInference
} from '../src/semantic-calibration.mjs';
import { recommendSensitivityParameters } from '../src/sensitivity-policy.mjs';
import { encodeAndMeasure, qualityPassed } from './build-sensitivity-dataset.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OBJECTIVES = ['qualityFloor', 'equalSize'];

function positiveInteger(value, name) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) throw new Error(`${name} must be an integer >= 1`);
  return parsed;
}

function average(values) {
  const valid = values.filter(Number.isFinite);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
}

function median(values) {
  const valid = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!valid.length) return null;
  const middle = Math.floor(valid.length / 2);
  return valid.length % 2 ? valid[middle] : (valid[middle - 1] + valid[middle]) / 2;
}

function inferenceFromResult(row) {
  const inference = row.modelArtsOnly;
  return {
    label: inference.semanticLabel,
    confidence: inference.semanticConfidence,
    frameAgreement: inference.frameAgreement,
    frameCount: inference.inferenceFrameCount,
    scores: inference.scores,
    provider: 'huawei-modelarts',
    modelId: inference.modelId,
    serviceId: inference.serviceId
  };
}

function baselineMetrics(metrics) {
  return {
    compressedSize: metrics.compressedSize,
    sizeReductionPercent: metrics.sizeReductionPercent,
    ssim: metrics.ssim,
    vmaf: metrics.vmaf,
    qualityPassed: qualityPassed(metrics)
  };
}

export function summarizeStrategy(rows, key) {
  const values = rows.map((row) => row[key]).filter(Boolean);
  return {
    count: values.length,
    averageCompressedBytes: average(values.map((item) => item.compressedSize)),
    medianCompressedBytes: median(values.map((item) => item.compressedSize)),
    averageSizeReductionPercent: average(values.map((item) => item.sizeReductionPercent)),
    averageSsim: average(values.map((item) => item.ssim)),
    averageVmaf: average(values.map((item) => item.vmaf)),
    qualityPassCount: values.filter((item) => item.qualityPassed).length,
    qualityPassRate: values.length ? values.filter((item) => item.qualityPassed).length / values.length : 0
  };
}

export function qualityFloorComparison(rows) {
  const comparable = rows.filter((row) => row.v4.qualityPassed && row.sensitivityQualityFloor.qualityPassed);
  return {
    v4QualityPassCount: rows.filter((row) => row.v4.qualityPassed).length,
    sensitivityQualityPassCount: rows.filter((row) => row.sensitivityQualityFloor.qualityPassed).length,
    smallerAtSameQualityFloorCount: comparable.filter((row) => row.sensitivityQualityFloor.compressedSize < row.v4.compressedSize).length,
    equalSizeAtSameQualityFloorCount: comparable.filter((row) => row.sensitivityQualityFloor.compressedSize === row.v4.compressedSize).length,
    largerAtSameQualityFloorCount: comparable.filter((row) => row.sensitivityQualityFloor.compressedSize > row.v4.compressedSize).length,
    rescuedV4QualityFailures: rows.filter((row) => !row.v4.qualityPassed && row.sensitivityQualityFloor.qualityPassed).length,
    averageSizeDeltaPercentVsV4: average(rows.map((row) => (
      row.v4.compressedSize ? (row.sensitivityQualityFloor.compressedSize / row.v4.compressedSize - 1) * 100 : null
    ))),
    averageSsimDeltaVsV4: average(rows.map((row) => row.sensitivityQualityFloor.ssim - row.v4.ssim)),
    averageVmafDeltaVsV4: average(rows.map((row) => row.sensitivityQualityFloor.vmaf - row.v4.vmaf))
  };
}

export function equalSizeComparison(rows) {
  const withinCap = rows.filter((row) => row.sensitivityEqualSize.compressedSize <= row.v4.compressedSize);
  return {
    capComplianceCount: withinCap.length,
    capComplianceRate: withinCap.length / rows.length,
    capViolationCount: rows.length - withinCap.length,
    withinCapQualityImprovementCount: withinCap.filter((row) => (
      row.sensitivityEqualSize.ssim > row.v4.ssim || row.sensitivityEqualSize.vmaf > row.v4.vmaf
    )).length,
    withinCapBothQualityMetricsImprovedCount: withinCap.filter((row) => (
      row.sensitivityEqualSize.ssim > row.v4.ssim && row.sensitivityEqualSize.vmaf > row.v4.vmaf
    )).length,
    withinCapBothQualityMetricsWorseCount: withinCap.filter((row) => (
      row.sensitivityEqualSize.ssim < row.v4.ssim && row.sensitivityEqualSize.vmaf < row.v4.vmaf
    )).length,
    withinCapQualityTieCount: withinCap.filter((row) => (
      row.sensitivityEqualSize.ssim === row.v4.ssim && row.sensitivityEqualSize.vmaf === row.v4.vmaf
    )).length,
    averageSizeDeltaPercentVsV4: average(rows.map((row) => (
      row.v4.compressedSize ? (row.sensitivityEqualSize.compressedSize / row.v4.compressedSize - 1) * 100 : null
    ))),
    averageSsimDeltaVsV4: average(rows.map((row) => row.sensitivityEqualSize.ssim - row.v4.ssim)),
    averageVmafDeltaVsV4: average(rows.map((row) => row.sensitivityEqualSize.vmaf - row.v4.vmaf))
  };
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    strict: true,
    options: {
      holdout: { type: 'string', default: 'data/benchmark-holdout-modelarts.json' },
      model: { type: 'string', default: 'data/sensitivity/model.json' },
      semanticModel: { type: 'string', default: 'data/semantic-calibration/model.json' },
      output: { type: 'string', default: 'data/sensitivity/holdout-benchmark.json' },
      concurrency: { type: 'string', default: '2' },
      limit: { type: 'string' }
    }
  });
  const concurrency = positiveInteger(values.concurrency, '--concurrency');
  const limit = values.limit ? positiveInteger(values.limit, '--limit') : null;
  const output = path.resolve(root, values.output);
  await mkdir(path.dirname(output), { recursive: true });
  const [holdoutReport, model, semanticModel] = await Promise.all([
    readFile(path.resolve(root, values.holdout), 'utf8').then(JSON.parse),
    readFile(path.resolve(root, values.model), 'utf8').then(JSON.parse),
    readFile(path.resolve(root, values.semanticModel), 'utf8').then(JSON.parse)
  ]);
  const selected = limit ? holdoutReport.results.slice(0, limit) : holdoutReport.results;
  if (!selected.length) throw new Error('Holdout benchmark has no rows.');
  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-sensitivity-holdout-'));
  let nextIndex = 0;
  const rows = [];
  try {
    async function worker() {
      while (nextIndex < selected.length) {
        const index = nextIndex;
        nextIndex += 1;
        const source = selected[index];
        const input = path.resolve(root, source.input);
        const metadata = await probeMedia(input);
        const modelArtsInference = inferenceFromResult(source);
        const semantic = applySemanticCalibration(semanticModel, { features: source.features, inference: modelArtsInference });
        const sensitivitySemantic = measuredFeatureSemanticInference(semanticModel, source.features);
        const row = {
          name: source.name,
          sourceClipId: source.sourceClipId,
          input: source.input,
          category: source.category,
          durationSeconds: metadata.duration,
          v4: baselineMetrics(source.smartpress),
          hybrid: baselineMetrics(source.hybrid),
          modelArtsOnly: baselineMetrics(source.modelArtsOnly),
          semantic: {
            rawLabel: modelArtsInference.label,
            calibratedLabel: semantic.label,
            calibratedConfidence: semantic.confidence,
            fusionWeight: semantic.calibration.fusionWeight,
            featureOnlyLabel: semantic.calibration.featureOnlyLabel,
            sensitivityFeatureOnlyLabel: sensitivitySemantic.label,
            sensitivityFeatureOnlyConfidence: sensitivitySemantic.confidence
          }
        };
        for (const objective of OBJECTIVES) {
          const recommendation = recommendSensitivityParameters({
            kind: 'video',
            features: source.features,
            metadata,
            inference: sensitivitySemantic,
            semanticModel,
            model,
            objective,
            goal: 'balanced',
            resolution: 'original'
          });
          const outputPath = path.join(temporaryDirectory, `${index}-${objective}.mp4`);
          const initialMetrics = await encodeAndMeasure({ input, metadata, recommendation, outputPath });
          await rm(outputPath, { force: true });
          let metrics = initialMetrics;
          let executedRecommendation = recommendation;
          let attempts = 1;
          let refined = false;
          if (objective === 'qualityFloor' && !initialMetrics.qualityPassed && recommendation.crf > 16) {
            const refinedRecommendation = refineVideoRecommendation(recommendation, 'balanced');
            const refinedPath = path.join(temporaryDirectory, `${index}-${objective}-refined.mp4`);
            metrics = await encodeAndMeasure({ input, metadata, recommendation: refinedRecommendation, outputPath: refinedPath });
            await rm(refinedPath, { force: true });
            executedRecommendation = refinedRecommendation;
            attempts = 2;
            refined = true;
          }
          const key = objective === 'qualityFloor' ? 'sensitivityQualityFloor' : 'sensitivityEqualSize';
          row[key] = {
            objective,
            model: recommendation.model,
            variant: model.heads[objective].variant,
            semanticModelId: model.heads[objective].semanticModelId,
            initialRecommendation: recommendation,
            executedRecommendation,
            attempts,
            refined,
            initialMetrics,
            ...metrics
          };
        }
        rows.push(row);
        console.log(JSON.stringify({ completed: rows.length, total: selected.length, name: row.name }));
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, selected.length) }, () => worker()));
  } finally {
    await rm(temporaryDirectory, { recursive: true });
  }
  const qualityFloorComparisonResult = qualityFloorComparison(rows);
  const equalSizeComparisonResult = equalSizeComparison(rows);
  const report = {
    generatedAt: new Date().toISOString(),
    experiment: 'Final local holdout evaluation of learned compression sensitivity',
    protocol: {
      holdoutManifest: holdoutReport.corpus.manifest,
      holdoutRows: rows.length,
      holdoutUsedForTrainingOrTuning: false,
      modelId: model.modelId,
      semanticModelId: semanticModel.modelId,
      sensitivitySemanticMode: 'Feature-only softmax probabilities, identical to sensitivity training; fused ModelArts calibration is reported separately.',
      selectedByDevelopmentValidation: model.selection,
      encoding: 'Local FFmpeg libx264 CRF, preset medium, AAC 128 kbps, yuv420p, faststart',
      refinement: 'qualityFloor uses the existing at-most-one CRF-2 quality refinement; equalSize never refines so the fixed v4 size cap remains meaningful.',
      initialSinglePassDiagnostic: 'An earlier single-pass diagnostic was superseded by this predeclared production-equivalent refinement rule; model parameters were not changed.',
      qualityTarget: { ssim: 0.97, vmaf: 90 },
      baselines: 'Reused paired v4, hybrid and ModelArts-only measurements from the saved holdout benchmark.',
      repeatedProcessesAreIndependentSamples: false
    },
    summary: {
      v4: summarizeStrategy(rows, 'v4'),
      hybrid: summarizeStrategy(rows, 'hybrid'),
      modelArtsOnly: summarizeStrategy(rows, 'modelArtsOnly'),
      sensitivityQualityFloor: summarizeStrategy(rows, 'sensitivityQualityFloor'),
      sensitivityEqualSize: summarizeStrategy(rows, 'sensitivityEqualSize'),
      qualityFloorVsV4: qualityFloorComparisonResult,
      equalSizeVsV4: equalSizeComparisonResult,
      pairedClaimCheck: {
        smallerWhileMaintainingQualityFloor: qualityFloorComparisonResult.smallerAtSameQualityFloorCount,
        higherQualityWithinV4SizeCap: equalSizeComparisonResult.withinCapBothQualityMetricsImprovedCount,
        claimGuidance: 'Counts are descriptive, not statistical significance; report denominators and failures alongside any positive claim.'
      }
    },
    rows,
    limitations: [
      'One final holdout evaluation; no holdout-driven retuning is permitted in this report.',
      '21 source clips are a small sample and encode repetitions are not independent samples.',
      'Category-derived semantic labels are proxy supervision.',
      'Results are local CPU measurements and do not establish performance on ECS or other hardware.',
      'A size cap alone does not guarantee better quality; paired SSIM/VMAF deltas determine the outcome.'
    ]
  };
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ output, summary: report.summary }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

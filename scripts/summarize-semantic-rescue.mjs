import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const args = process.argv.slice(2);
const inputArgument = args.find((argument) => argument.startsWith('--input='));
const outputArgument = args.find((argument) => argument.startsWith('--output='));
const markdownArgument = args.find((argument) => argument.startsWith('--markdown='));
const inputPath = path.resolve(root, inputArgument?.slice('--input='.length) || 'data/benchmark-results-modelarts.json');
const outputPath = path.resolve(root, outputArgument?.slice('--output='.length) || 'data/semantic-rescue-summary.json');
const markdownPath = path.resolve(root, markdownArgument?.slice('--markdown='.length) || 'data/semantic-rescue-summary.md');
const qualityTargets = { ssim: 0.97, vmaf: 90 };

function qualityPassed(arm) {
  if (!arm || !Number.isFinite(arm.ssim)) return false;
  return arm.ssim >= qualityTargets.ssim && (!Number.isFinite(arm.vmaf) || arm.vmaf >= qualityTargets.vmaf);
}

function percent(value) {
  return Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : 'N/A';
}

function metric(value) {
  return Number.isFinite(value) ? value.toFixed(6) : 'N/A';
}

function signedBytes(value) {
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toLocaleString('en-US')} B`;
}

const report = JSON.parse(await readFile(inputPath, 'utf8'));
const rows = report.results
  .filter((result) => result.smartpress && result.hybrid && result.modelArtsOnly)
  .map((result) => {
    const v4 = result.smartpress;
    const hybrid = result.hybrid;
    const semantic = result.modelArtsOnly;
    const semanticIntervention = hybrid.initialParameters.crf !== v4.initialParameters.crf;
    const v4Passed = qualityPassed(v4);
    const hybridPassed = qualityPassed(hybrid);
    return {
      name: result.name,
      source: result.source || null,
      category: result.category || null,
      semanticLabel: semantic.semanticLabel,
      semanticConfidence: semantic.semanticConfidence,
      frameAgreement: semantic.frameAgreement,
      semanticAlignment: hybrid.semanticAlignment,
      semanticIntervention,
      v4InitialCrf: v4.initialParameters.crf,
      hybridInitialCrf: hybrid.initialParameters.crf,
      v4FinalCrf: v4.parameters.crf,
      hybridFinalCrf: hybrid.parameters.crf,
      v4QualityPassed: v4Passed,
      hybridQualityPassed: hybridPassed,
      v4Ssim: v4.ssim,
      hybridSsim: hybrid.ssim,
      v4Vmaf: v4.vmaf,
      hybridVmaf: hybrid.vmaf,
      v4Bytes: v4.compressedSize,
      hybridBytes: hybrid.compressedSize,
      bytesDelta: hybrid.compressedSize - v4.compressedSize,
      ssimDelta: Number.isFinite(hybrid.ssim) && Number.isFinite(v4.ssim) ? hybrid.ssim - v4.ssim : null,
      vmafDelta: Number.isFinite(hybrid.vmaf) && Number.isFinite(v4.vmaf) ? hybrid.vmaf - v4.vmaf : null,
      rescue: semanticIntervention && !v4Passed && hybridPassed,
      regression: semanticIntervention && v4Passed && !hybridPassed,
      qualityGainWithoutSizeIncrease: hybridPassed && !v4Passed && hybrid.compressedSize <= v4.compressedSize
    };
  });

function noQualityMetricWorse(row) {
  return (row.ssimDelta === null || row.ssimDelta >= -1e-9)
    && (row.vmafDelta === null || row.vmafDelta >= -1e-9);
}

function anyQualityMetricBetter(row) {
  return (row.ssimDelta !== null && row.ssimDelta > 1e-9)
    || (row.vmafDelta !== null && row.vmafDelta > 1e-9);
}

for (const row of rows) {
  row.paretoImprovement = row.semanticIntervention
    && row.bytesDelta <= 0
    && noQualityMetricWorse(row)
    && (row.bytesDelta < 0 || anyQualityMetricBetter(row));
  row.qualityImproved = row.semanticIntervention && anyQualityMetricBetter(row);
  row.smaller = row.semanticIntervention && row.bytesDelta < 0;
  row.bothPassTradeoff = row.semanticIntervention && row.v4QualityPassed && row.hybridQualityPassed
    && (row.bytesDelta !== 0 || anyQualityMetricBetter(row))
    && !row.paretoImprovement;
}

const semanticInterventions = rows.filter((row) => row.semanticIntervention);
const summary = {
  generatedAt: new Date().toISOString(),
  input: path.relative(root, inputPath),
  sourceReportGeneratedAt: report.generatedAt,
  execution: report.modelArtsExperiment?.execution || 'unknown',
  corpus: report.modelArtsExperiment?.corpus || 'unknown',
  warning: report.modelArtsExperiment?.warning || null,
  methodology: {
    qualityTargets,
    semanticIntervention: 'Hybrid initial CRF differs from v4 initial CRF for the same clip.',
    rescue: 'A semantic intervention changes the initial CRF, v4 misses the quality target after its allowed refinement, and Hybrid passes.',
    regression: 'A semantic intervention changes the initial CRF, v4 passes, and Hybrid misses.',
    qualityGainWithoutSizeIncrease: 'Hybrid passes while v4 misses, and Hybrid output is no larger.',
    conflictingSemanticIntervention: 'ModelArts disagrees with the v4 scenario but still causes a bounded CRF change; inspect whether measured quality improves.'
  },
  sampleCount: rows.length,
  semanticInterventionCount: semanticInterventions.length,
  semanticInterventionRate: rows.length ? semanticInterventions.length / rows.length : null,
  v4QualityPassCount: rows.filter((row) => row.v4QualityPassed).length,
  hybridQualityPassCount: rows.filter((row) => row.hybridQualityPassed).length,
  rescueCount: rows.filter((row) => row.rescue).length,
  regressionCount: rows.filter((row) => row.regression).length,
  qualityGainWithoutSizeIncreaseCount: rows.filter((row) => row.qualityGainWithoutSizeIncrease).length,
  semanticEffectCount: semanticInterventions.filter((row) => row.bytesDelta !== 0 || row.ssimDelta !== 0 || row.vmafDelta !== 0).length,
  qualityImprovedCount: rows.filter((row) => row.qualityImproved).length,
  smallerCount: rows.filter((row) => row.smaller).length,
  paretoImprovementCount: rows.filter((row) => row.paretoImprovement).length,
  bothPassTradeoffCount: rows.filter((row) => row.bothPassTradeoff).length,
  alignedInterventionCount: semanticInterventions.filter((row) => row.semanticAlignment === 'aligned').length,
  conflictInterventionCount: semanticInterventions.filter((row) => row.semanticAlignment === 'conflict').length,
  conflictQualityImprovedCount: semanticInterventions.filter((row) => row.semanticAlignment === 'conflict' && row.qualityImproved).length,
  semanticClassification: report.modelArtsExperiment?.semanticClassification || null,
  rescues: rows.filter((row) => row.rescue),
  regressions: rows.filter((row) => row.regression),
  rows
};

await mkdir(path.dirname(outputPath), { recursive: true });
await mkdir(path.dirname(markdownPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(summary, null, 2)}\n`);

const lines = [
  '# ModelArts semantic rescue summary',
  '',
  `- Execution: ${summary.execution}`,
  `- Corpus: ${summary.corpus}`,
  `- Clips analysed: ${summary.sampleCount}`,
  `- Semantic interventions: ${summary.semanticInterventionCount} (${percent(summary.semanticInterventionRate)})`,
  `- v4 quality pass: ${summary.v4QualityPassCount}/${summary.sampleCount}`,
  `- Hybrid quality pass: ${summary.hybridQualityPassCount}/${summary.sampleCount}`,
  `- Semantic rescues: ${summary.rescueCount}`,
  `- Semantic regressions: ${summary.regressionCount}`,
  `- Quality gain without size increase: ${summary.qualityGainWithoutSizeIncreaseCount}`,
  `- Interventions with a measured output effect: ${summary.semanticEffectCount}`,
  `- Quality-metric improvements: ${summary.qualityImprovedCount}`,
  `- Smaller outputs: ${summary.smallerCount}`,
  `- Pareto improvements: ${summary.paretoImprovementCount}`,
  `- Measured tradeoffs while both arms pass: ${summary.bothPassTradeoffCount}`,
  `- Aligned semantic interventions: ${summary.alignedInterventionCount}`,
  `- Conflicting semantic interventions: ${summary.conflictInterventionCount}`,
  `- Conflicting interventions with quality-metric improvement: ${summary.conflictQualityImprovedCount}`,
  summary.semanticClassification
    ? `- Semantic classification: accuracy ${percent(summary.semanticClassification.accuracy)}, macro-F1 ${summary.semanticClassification.macroF1?.toFixed(6)} (${summary.semanticClassification.sampleCount} labelled clips)`
    : '- Semantic classification: not available in source report',
  ''
];
if (summary.warning) lines.push(`> ${summary.warning}`, '');
lines.push(
  '| Clip | Semantic label | Confidence | Frame agreement | Alignment | v4 CRF initial→final | Hybrid CRF initial→final | v4 SSIM/VMAF | Hybrid SSIM/VMAF | Hybrid−v4 bytes | Result |',
  '|---|---|---:|---:|---|---:|---:|---|---|---:|---|'
);
for (const row of rows) {
  const result = row.rescue ? 'rescue' : row.regression ? 'regression' : row.paretoImprovement ? 'Pareto improvement' : row.bothPassTradeoff ? 'tradeoff (both pass)' : row.semanticIntervention ? 'intervention' : 'unchanged';
  lines.push(`| ${row.name} | ${row.semanticLabel} | ${percent(row.semanticConfidence)} | ${percent(row.frameAgreement)} | ${row.semanticAlignment} | ${row.v4InitialCrf}→${row.v4FinalCrf} | ${row.hybridInitialCrf}→${row.hybridFinalCrf} | ${metric(row.v4Ssim)}/${metric(row.v4Vmaf)} | ${metric(row.hybridSsim)}/${metric(row.hybridVmaf)} | ${signedBytes(row.bytesDelta)} | ${result} |`);
}
lines.push(
  '',
  'A rescue is evidence of downstream value only when the report uses real ModelArts inference. Local mocks validate plumbing, not semantic accuracy or causal benefit.',
  '',
  summary.rescueCount === 0
    ? 'No strict failure-to-pass rescue was observed. Report semantic interventions and their size/quality tradeoffs honestly; do not claim that ModelArts universally improves compression.'
    : 'Strict rescues were observed. Inspect the listed clips and confirm source-clip-level separation before using them as competition evidence.',
  ''
);
await writeFile(markdownPath, lines.join('\n'));
console.log(lines.join('\n'));
console.log(`\nJSON: ${path.relative(root, outputPath)}`);
console.log(`Markdown: ${path.relative(root, markdownPath)}`);

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const args = process.argv.slice(2);
const repetitionsArgument = args.find((argument) => argument.startsWith('--repetitions='));
const repetitions = Math.max(1, Number(repetitionsArgument?.slice('--repetitions='.length)) || 3);
const withModelArts = args.includes('--with-modelarts');
const withAiLed = args.includes('--with-ai-led');
const outputSuffix = withAiLed ? '-ai-led' : '';
const benchmarkArguments = [
  ...(existsSync(path.join(root, '.env')) ? ['--env-file=.env'] : []),
  'benchmark.mjs',
  '--corpus=holdout',
  `--repetitions=${repetitions}`,
  `--output=data/benchmark-holdout-ecs${outputSuffix}.json`,
  `--markdown=data/benchmark-holdout-ecs${outputSuffix}-summary.md`,
  ...(withModelArts ? ['--with-modelarts'] : []),
  ...(withAiLed ? ['--with-ai-led'] : [])
];

console.log('Declaring this run as Huawei ECS. Attach console or metadata evidence before presenting it as verified cloud evidence.');
if (!process.env.SMARTPRESS_ECS_INSTANCE_ID) console.log('SMARTPRESS_ECS_INSTANCE_ID is not set; instance identity will remain unverified in the report.');
if (!process.env.SMARTPRESS_ECS_REGION) console.log('SMARTPRESS_ECS_REGION is not set; region will remain unverified in the report.');

const child = spawn(process.execPath, benchmarkArguments, {
  cwd: root,
  env: {
    ...process.env,
    SMARTPRESS_BENCHMARK_ENV: 'huawei-ecs'
  },
  stdio: 'inherit'
});
child.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('close', (code) => {
  process.exitCode = code ?? 1;
});

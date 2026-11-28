import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { analyzeMedia } from '../src/analyzer.mjs';
import { demoMaterials, generateSyntheticVideo, parseArguments, probeVideo } from '../scripts/demo.mjs';

test('demo CLI validates URL, timeout, strategy and cleanup combinations', () => {
  const defaults = parseArguments([]);
  assert.equal(defaults.baseUrl, 'http://localhost:3000');
  assert.equal(defaults.strategy, 'features');
  assert.equal(defaults.jobTimeoutMs, 300_000);

  const semantic = parseArguments([
    '--base-url=https://smartpress.example/',
    '--strategy=v4-modelarts',
    '--job-timeout=45',
    '--temp',
    '--cleanup'
  ]);
  assert.equal(semantic.baseUrl, 'https://smartpress.example');
  assert.equal(semantic.strategy, 'v4-modelarts');
  assert.equal(semantic.jobTimeoutMs, 45_000);
  assert.equal(semantic.cleanup, true);

  assert.throws(() => parseArguments(['--strategy=external-ai']), /strategy/);
  assert.throws(() => parseArguments(['--cleanup']), /--temp/);
  assert.throws(() => parseArguments(['--temp', '--output-dir=data/demo']), /output-dir/);
  assert.throws(() => parseArguments(['--base-url=https://user:pass@example.com']), /使用者名稱或密碼/);
  assert.throws(() => parseArguments(['--job-timeout=1']), /至少 5 秒/);
});

test('all one-click demo materials are visibly and explicitly synthetic', () => {
  assert.equal(demoMaterials.length, 3);
  assert.equal(new Set(demoMaterials.map((material) => material.id)).size, 3);
  assert.equal(new Set(demoMaterials.map((material) => material.fileName)).size, 3);
  for (const material of demoMaterials) {
    assert.match(material.description, /FFmpeg lavfi/);
    assert.match(material.filter, /drawbox=x=16:y=636:w=748:h=76/);
    assert.match(material.fileName, /^synthetic-demo-/);
  }
});

test('demo probe reports a clear error for a missing media file', async () => {
  await assert.rejects(
    probeVideo('/tmp/smartpress-demo-file-that-does-not-exist.mp4'),
    /FFprobe|找不到/
  );
});

test('synthetic high-motion material measures above the motion threshold', { timeout: 180_000 }, async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-demo-motion-test-'));
  try {
    const material = demoMaterials.find((item) => item.id === 'high-dynamic');
    assert.ok(material);
    const source = await generateSyntheticVideo(material, directory);
    const analysis = await analyzeMedia(source.path, 'video');
    assert.ok(analysis.features.motion > 0.065, `motion=${analysis.features.motion}`);
    assert.ok(analysis.features.sceneCutRatio <= 0.15, `sceneCutRatio=${analysis.features.sceneCutRatio}`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { classificationMetrics } from '../scripts/analyze-semantic-errors.mjs';
import { assertNotHoldout, assertUniqueSources, parseCrfs, validatedResumeRows } from '../scripts/build-sensitivity-dataset.mjs';

test('development source guard rejects duplicate paths, URLs, and source IDs', () => {
  const first = { sourceClipId: 'clip-a', input: 'data/a.mp4', source: 'https://example.test/a' };
  assert.doesNotThrow(() => assertUniqueSources([first, { sourceClipId: 'clip-b', input: 'data/b.mp4', source: 'https://example.test/b' }]));
  assert.throws(() => assertUniqueSources([first, { ...first, sourceClipId: 'clip-b' }]), /Duplicate development source/);
  assert.throws(() => assertUniqueSources([first, { ...first, sourceClipId: 'clip-b', input: 'data/b.mp4' }]), /Duplicate development source/);
  assert.throws(() => assertUniqueSources([first, { sourceClipId: 'clip-a', input: 'data/c.mp4', source: 'https://example.test/c' }]), /Duplicate development source/);
});

test('holdout guard rejects overlap by source ID, URL, or resolved input path', () => {
  const item = { sourceClipId: 'clip-a', input: 'data/a.mp4', source: 'https://example.test/a' };
  const holdout = {
    ids: new Set(['clip-a']),
    urls: new Set(['https://example.test/a']),
    inputs: new Set([new URL(`file://${process.cwd()}/data/a.mp4`).pathname])
  };
  assert.throws(() => assertNotHoldout(item, holdout), /Refusing holdout leakage/);
});

test('CRF grid stays inside the calibrated and reachable prediction bounds', () => {
  assert.deepEqual(parseCrfs('28,16,20,16'), [16, 20, 28]);
  assert.throws(() => parseCrfs('16,30'), /between 16 and 28/);
  assert.throws(() => parseCrfs('16,19'), /even integers/);
});

test('resume validation drops stale rows and rejects duplicate, changed, or leaking rows', () => {
  const crfs = [16, 18];
  const item = { sourceClipId: 'clip-a', input: 'data/a.mp4', source: 'https://example.test/a' };
  const jobs = [{ kind: 'expanded', item }];
  const row = {
    cohort: 'expanded-v5', ...item,
    candidates: crfs.map((crf) => ({ parameters: { crf } })),
    targets: { qualityFloorCrf: 18 }, baseline: { compressedSize: 100 }
  };
  const holdout = { ids: new Set(), urls: new Set(), inputs: new Set() };
  assert.equal(validatedResumeRows([row], jobs, crfs, holdout).length, 1);
  assert.equal(validatedResumeRows([{ ...row, sourceClipId: 'stale', input: 'data/stale.mp4' }], jobs, crfs, holdout).length, 0);
  assert.throws(() => validatedResumeRows([row, row], jobs, crfs, holdout), /Duplicate resumed/);
  assert.throws(() => validatedResumeRows([{ ...row, input: 'data/changed.mp4' }], jobs, crfs, holdout), /identity changed/);
  assert.throws(() => validatedResumeRows([{ ...row, candidates: [{ parameters: { crf: 16 } }] }], jobs, crfs, holdout), /different CRF grid/);
  assert.throws(() => validatedResumeRows([row], jobs, crfs, { ...holdout, ids: new Set(['clip-a']) }), /Refusing holdout leakage/);
});

test('classification metrics use true class support and disclose absent labels', () => {
  const metrics = classificationMetrics([
    { target: 'city_motion', prediction: 'city_motion' },
    { target: 'city_motion', prediction: 'crowd_motion' },
    { target: 'crowd_motion', prediction: 'crowd_motion' }
  ]);
  assert.equal(metrics.perClass.city_motion.support, 2);
  assert.equal(metrics.perClass.crowd_motion.support, 1);
  assert.ok(metrics.absentLabels.includes('portrait'));
  assert.equal(metrics.presentLabels.length, 2);
  assert.ok(metrics.presentClassMacroF1 > metrics.macroF1);
});

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createStore } from '../src/store.mjs';

async function seed(store, { id, status, createdAt, originalName = 'clip.mp4' }) {
  await writeFile(path.join(store.directories.uploads, `${id}${path.extname(originalName)}`), 'x');
  await writeFile(path.join(store.directories.outputs, `${id}.mp4`), 'y');
  await store.create({ id, status, createdAt, originalName, inputPath: '', kind: 'video' });
}

test('过期任务连同上传与产物一起清除', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'sp-retention-'));
  try {
    const store = await createStore(path.join(directory, 'data'));
    const old = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
    const fresh = new Date().toISOString();
    await seed(store, { id: 'aaaaaaaa-0000-4000-8000-000000000001', status: 'completed', createdAt: old });
    await seed(store, { id: 'bbbbbbbb-0000-4000-8000-000000000002', status: 'completed', createdAt: fresh });

    const result = await store.pruneJobs({ retentionMs: 7 * 24 * 3600 * 1000, maxJobs: 200 });
    assert.equal(result.removed, 1);
    assert.equal(store.get('aaaaaaaa-0000-4000-8000-000000000001'), undefined);
    assert.ok(store.get('bbbbbbbb-0000-4000-8000-000000000002'), '未过期任务必须保留');

    const uploads = await readdir(store.directories.uploads);
    const outputs = await readdir(store.directories.outputs);
    assert.equal(uploads.length, 1, '过期任务的上传文件应已删除');
    assert.equal(outputs.length, 1, '过期任务的产物应已删除');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('数量超限时从最旧的终态任务开始清理', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'sp-retention-count-'));
  try {
    const store = await createStore(path.join(directory, 'data'));
    for (let i = 0; i < 5; i += 1) {
      await seed(store, {
        id: `cccccccc-0000-4000-8000-00000000000${i}`,
        status: 'completed',
        // 越靠后越新
        createdAt: new Date(Date.now() - (5 - i) * 60_000).toISOString()
      });
    }
    const result = await store.pruneJobs({ retentionMs: 365 * 24 * 3600 * 1000, maxJobs: 2 });
    assert.equal(result.removed, 3);
    assert.equal(store.jobs.size, 2);
    // 最新两个必须存活
    assert.ok(store.get('cccccccc-0000-4000-8000-000000000004'));
    assert.ok(store.get('cccccccc-0000-4000-8000-000000000003'));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('运行中的任务一律不清理', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'sp-retention-live-'));
  try {
    const store = await createStore(path.join(directory, 'data'));
    const old = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
    await seed(store, { id: 'dddddddd-0000-4000-8000-00000000000a', status: 'encoding', createdAt: old });
    const result = await store.pruneJobs({ retentionMs: 1, maxJobs: 1 });
    assert.equal(result.removed, 0, '运行中的任务不能被删');
    assert.ok(store.get('dddddddd-0000-4000-8000-00000000000a'));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('清理上限与保留期可通过环境变量覆盖', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'sp-retention-env-'));
  try {
    const store = await createStore(path.join(directory, 'data'));
    process.env.JOB_MAX_COUNT = '1';
    process.env.JOB_RETENTION_HOURS = '1';
    for (let i = 0; i < 3; i += 1) {
      await seed(store, {
        id: `eeeeeeee-0000-4000-8000-00000000000${i}`,
        status: 'completed',
        createdAt: new Date(Date.now() - (3 - i) * 10 * 60_000).toISOString()
      });
    }
    const result = await store.pruneJobs();
    assert.equal(store.jobs.size, 1, 'JOB_MAX_COUNT=1 时只保留一个');
    assert.ok(result.removed >= 2);
  } finally {
    delete process.env.JOB_MAX_COUNT;
    delete process.env.JOB_RETENTION_HOURS;
    await rm(directory, { recursive: true, force: true });
  }
});

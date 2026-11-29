import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

const TERMINAL_STATES = new Set(['completed', 'failed', 'cancelled']);

// 没有清理策略时磁盘只会单向增长：实测 74 个任务已占 1.05 GB。
// 默认保留 7 天、最多 200 个任务，两者先到即清理。
const DEFAULT_RETENTION_HOURS = 168;
const DEFAULT_MAX_JOBS = 200;

function retentionConfig(env = process.env) {
  const hours = Number(env.JOB_RETENTION_HOURS);
  const maxJobs = Number(env.JOB_MAX_COUNT);
  return {
    retentionMs: (Number.isFinite(hours) && hours > 0 ? hours : DEFAULT_RETENTION_HOURS) * 3600 * 1000,
    maxJobs: Number.isFinite(maxJobs) && maxJobs > 0 ? Math.floor(maxJobs) : DEFAULT_MAX_JOBS
  };
}

export async function createStore(root) {
  const directories = {
    root,
    uploads: path.join(root, 'uploads'),
    outputs: path.join(root, 'outputs'),
    jobs: path.join(root, 'jobs')
  };

  await Promise.all(Object.values(directories).map((directory) => mkdir(directory, { recursive: true })));

  const jobs = new Map();
  const pendingWrites = new Map();
  const jobFiles = (await readdir(directories.jobs)).filter((name) => name.endsWith('.json'));

  for (const name of jobFiles) {
    try {
      const job = JSON.parse(await readFile(path.join(directories.jobs, name), 'utf8'));
      if (!TERMINAL_STATES.has(job.status)) {
        job.status = 'failed';
        job.error = '服务重启，任务已停止。请重新上传。';
        job.updatedAt = new Date().toISOString();
      }
      jobs.set(job.id, job);
    } catch {
      continue;
    }
  }

  async function persist(job) {
    job.updatedAt = new Date().toISOString();
    jobs.set(job.id, job);
    const previous = pendingWrites.get(job.id) || Promise.resolve();
    const write = previous.catch(() => {}).then(async () => {
      const target = path.join(directories.jobs, `${job.id}.json`);
      const temporary = `${target}.tmp`;
      await writeFile(temporary, JSON.stringify(job, null, 2));
      await rename(temporary, target);
    });
    pendingWrites.set(job.id, write);
    await write;
  }

  // 删除任务记录与它的上传/产物文件；只处理终态任务，运行中的一律跳过。
  async function removeJob(job) {
    if (!TERMINAL_STATES.has(job.status)) return false;
    try { await rm(path.join(directories.jobs, `${job.id}.json`), { force: true }); } catch {}
    try { await rm(path.join(directories.uploads, `${job.id}${path.extname(job.originalName || '')}`), { force: true }); } catch {}
    try {
      for (const name of await readdir(directories.outputs)) {
        if (name.startsWith(`${job.id}.`)) {
          await rm(path.join(directories.outputs, name), { force: true });
        }
      }
    } catch {}
    jobs.delete(job.id);
    return true;
  }

  async function pruneJobs(options = {}) {
    const { retentionMs, maxJobs } = { ...retentionConfig(), ...options };
    const now = Date.now();
    const removed = [];
    const terminal = [...jobs.values()]
      .filter((job) => TERMINAL_STATES.has(job.status))
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));

    // 先算出「需要删多少才能降到上限」，再按从旧到新执行，
    // 避免边删边判断导致边界差一。
    let aliveCount = terminal.length;
    for (const job of terminal) {
      const created = Date.parse(job.createdAt || '') || 0;
      const expired = created > 0 && now - created > retentionMs;
      const overflow = aliveCount > maxJobs;
      if (!expired && !overflow) continue;
      if (await removeJob(job)) {
        removed.push(job.id);
        aliveCount -= 1;
      }
    }
    return { removed: removed.length, remaining: jobs.size };
  }

  return {
    directories,
    jobs,
    pruneJobs,
    async create(job) {
      await persist(job);
      return job;
    },
    async update(id, changes) {
      const job = jobs.get(id);
      if (!job) return null;
      Object.assign(job, changes);
      await persist(job);
      return job;
    },
    get(id) {
      return jobs.get(id);
    },
    list() {
      return [...jobs.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  };
}

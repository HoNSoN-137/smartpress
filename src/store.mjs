import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

const TERMINAL_STATES = new Set(['completed', 'failed', 'cancelled']);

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

  return {
    directories,
    jobs,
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

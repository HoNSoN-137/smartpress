import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { open, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { mediaKind, detectEncoders } from './src/analyzer.mjs';
import { CompressionQueue } from './src/compressor.mjs';
import { ModelArtsClient, readModelArtsConfig } from './src/modelarts.mjs';
import { EduVlmClient, readEduVlmConfig } from './src/edu-vlm.mjs';
import { SEMANTIC_SCHEMA_VERSION } from './src/semantic-schema.mjs';
import { createStore } from './src/store.mjs';
import { CODEC_PROFILES, CODECS, isCodecAvailable } from './src/codec-policy.mjs';
import { TARGET_SIZE_SAFETY_MARGIN } from './src/target-size.mjs';
import { QUALITY_PROFILES } from './src/metrics.mjs';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const publicDirectory = path.join(currentDirectory, 'public');
const dataDirectory = path.join(currentDirectory, 'data');

async function loadLocalEnv() {
  let contents;
  try {
    contents = await readFile(path.join(currentDirectory, '.env'), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || process.env[key] !== undefined) continue;
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

await loadLocalEnv();

const port = Number(process.env.PORT || 3000);
const maxUploadBytes = Number(process.env.MAX_UPLOAD_MB || 250) * 1024 * 1024;
const maxConcurrentJobs = Number(process.env.MAX_CONCURRENT_JOBS || 1);
const enableVmaf = process.env.ENABLE_VMAF !== '0';
const defaultQualityMode = process.env.QUALITY_MODE === 'full' ? 'full' : 'fast';
const configuredVmafThreads = Number(process.env.VMAF_THREADS || 2);
const vmafThreads = Number.isFinite(configuredVmafThreads) && configuredVmafThreads >= 1
  ? Math.min(8, Math.trunc(configuredVmafThreads))
  : 2;

const store = await createStore(dataDirectory);
const modelArtsConfig = readModelArtsConfig();
const modelArtsClient = modelArtsConfig.configured ? new ModelArtsClient(modelArtsConfig) : null;
const eduVlmConfig = readEduVlmConfig();
const eduVlmClient = eduVlmConfig.configured ? new EduVlmClient(eduVlmConfig) : null;
const queue = new CompressionQueue({
  store,
  maxConcurrent: maxConcurrentJobs,
  enableVmaf,
  qualityMode: defaultQualityMode,
  vmafThreads,
  modelArtsClient,
  modelArtsOptions: {
    sampleCount: Number(process.env.MODELARTS_SAMPLE_FRAMES || 3),
    modelId: modelArtsConfig.modelId,
    serviceId: modelArtsConfig.serviceId
  },
  eduVlmClient,
  eduVlmOptions: {
    sampleCount: eduVlmConfig.sampleCount,
    modelId: eduVlmConfig.model,
    triggerConfidence: eduVlmConfig.triggerConfidence,
    triggerAgreement: eduVlmConfig.triggerAgreement
  }
});

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.avi': 'video/x-msvideo',
  '.m4v': 'video/mp4'
};

function sendJson(response, statusCode, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  response.end(body);
}

function publicJob(job) {
  if (!job) return null;
  const { inputPath, outputPath, ...safe } = job;
  return {
    ...safe,
    originalUrl: `/api/jobs/${job.id}/original`,
    downloadUrl: job.status === 'completed' ? `/api/jobs/${job.id}/download` : null,
    previewUrl: job.status === 'completed' ? `/api/jobs/${job.id}/preview` : null
  };
}

async function streamFile(response, file, { downloadName, contentType } = {}) {
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not found');
    const headers = {
      'Content-Type': contentType || MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Accept-Ranges': 'bytes'
    };
    if (downloadName) headers['Content-Disposition'] = `attachment; filename="${encodeURIComponent(downloadName)}"`;

    const range = response.req.headers.range;
    if (range) {
      const match = range.match(/^bytes=(\d*)-(\d*)$/);
      if (!match) {
        response.writeHead(416, { 'Content-Range': `bytes */${info.size}` });
        response.end();
        return;
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1;
      if (start > end || start >= info.size) {
        response.writeHead(416, { 'Content-Range': `bytes */${info.size}` });
        response.end();
        return;
      }
      headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
      headers['Content-Length'] = end - start + 1;
      response.writeHead(206, headers);
      createReadStream(file, { start, end }).pipe(response);
      return;
    }

    headers['Content-Length'] = info.size;
    response.writeHead(200, headers);
    if (response.req.method === 'HEAD') response.end();
    else createReadStream(file).pipe(response);
  } catch {
    sendJson(response, 404, { error: '找不到檔案。' });
  }
}

async function saveUpload(request, destination, maximumBytes) {
  const declaredLength = Number(request.headers['content-length'] || 0);
  if (declaredLength > maximumBytes) throw new Error('檔案超過上傳上限。');
  const handle = await open(destination, 'wx');
  let size = 0;
  try {
    for await (const chunk of request) {
      size += chunk.length;
      if (size > maximumBytes) {
        request.destroy();
        throw new Error('檔案超過上傳上限。');
      }
      await handle.write(chunk);
    }
  } finally {
    await handle.close();
  }
  return size;
}

async function handleRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (request.method === 'GET' && pathname === '/api/health') {
    const availableEncoders = await detectEncoders();
    sendJson(response, 200, {
      ok: true,
      service: 'smartpress',
      version: '0.10.0',
      strategies: ['features', 'v4-modelarts', 'modelarts-only', 'modelarts-edu', 'edu-only'],
      goals: ['smallest', 'balanced', 'quality', 'target'],
      targetSize: {
        videoOnly: true,
        rateControls: ['two-pass-abr', 'single-pass-abr'],
        safetyMargin: TARGET_SIZE_SAFETY_MARGIN
      },
      codec: {
        defaultProfile: 'compatibility',
        defaultChoice: 'auto',
        profiles: Object.values(CODEC_PROFILES).map((profile) => ({ id: profile.id, label: profile.label })),
        choices: Object.values(CODECS).map((codec) => ({ id: codec.id, label: codec.label })),
        available: Object.fromEntries(Object.keys(CODECS).map((codec) => [
          codec,
          isCodecAvailable(codec, availableEncoders)
        ]))
      },
      semanticSchemaVersion: SEMANTIC_SCHEMA_VERSION,
      explanationEngine: 'grounded-rule-explainer-v1',
      quality: {
        defaultMode: defaultQualityMode,
        vmafThreads,
        profiles: Object.fromEntries(Object.entries(QUALITY_PROFILES).map(([id, profile]) => [id, {
          label: profile.label,
          maxSegments: profile.maxSegments,
          maxSegmentSeconds: profile.maxSegmentSeconds,
          vmafFrameSubsample: profile.vmafFrameSubsample
        }]))
      },
      modelArts: {
        configured: modelArtsConfig.configured,
        authType: modelArtsConfig.configured ? modelArtsConfig.authType : null,
        tlsVerification: modelArtsConfig.configured ? (modelArtsConfig.allowInsecureTls ? 'disabled' : 'enabled') : null,
        inputField: modelArtsConfig.configured ? modelArtsConfig.field : null,
        modelId: modelArtsConfig.modelId,
        serviceId: modelArtsConfig.serviceId
      },
      eduVlm: {
        configured: eduVlmConfig.configured,
        model: eduVlmConfig.model,
        endpoint: eduVlmConfig.endpoint,
        triggerConfidence: eduVlmConfig.triggerConfidence,
        triggerAgreement: eduVlmConfig.triggerAgreement,
        sampleFrames: eduVlmConfig.sampleCount
      }
    });
    return;
  }

  if (request.method === 'POST' && pathname === '/api/jobs') {
    const rawName = request.headers['x-file-name'] || 'media';
    let originalName;
    try {
      originalName = decodeURIComponent(rawName);
    } catch {
      sendJson(response, 400, { error: '檔案名稱格式不正確。' });
      return;
    }
    originalName = path.basename(originalName);
    const kind = mediaKind(originalName);
    if (!kind) {
      sendJson(response, 415, { error: '請上傳 JPG、PNG、WebP、MP4、MOV、MKV 或 WebM。' });
      return;
    }

    const goal = url.searchParams.get('goal') || 'balanced';
    const resolution = url.searchParams.get('resolution') || 'original';
    const strategy = url.searchParams.get('strategy') || 'features';
    const qualityMode = url.searchParams.get('qualityMode') || defaultQualityMode;
    const deepAnalysis = url.searchParams.get('deep') === '1';
    const codecProfile = url.searchParams.get('codecProfile') || 'compatibility';
    const codecChoice = url.searchParams.get('codec') || 'auto';
    if (!['smallest', 'balanced', 'quality', 'target'].includes(goal) || !['original', '1080', '720', '480'].includes(resolution)) {
      sendJson(response, 400, { error: '壓縮目標或解析度參數不正確。' });
      return;
    }
    if (!Object.hasOwn(CODEC_PROFILES, codecProfile) || !['auto', ...Object.keys(CODECS)].includes(codecChoice)) {
      sendJson(response, 400, { error: '編碼取向或進階編碼選擇不正確。' });
      return;
    }
    if (!['features', 'v4-modelarts', 'modelarts-only', 'modelarts-edu', 'edu-only'].includes(strategy)) {
      sendJson(response, 400, { error: '分析策略不正確。' });
      return;
    }
    if (!Object.hasOwn(QUALITY_PROFILES, qualityMode)) {
      sendJson(response, 400, { error: '畫質驗證模式不正確。' });
      return;
    }
    if (strategy !== 'features' && strategy !== 'edu-only' && !modelArtsClient) {
      sendJson(response, 503, { error: 'ModelArts 策略尚未設定推論服務或認證憑據。' });
      return;
    }
    if (['modelarts-edu', 'edu-only'].includes(strategy) && !eduVlmClient) {
      sendJson(response, 503, { error: 'Edu VLM 深度分析尚未設定 EDU_API。' });
      return;
    }
    if (kind === 'video' && codecChoice !== 'auto' && !isCodecAvailable(codecChoice, await detectEncoders())) {
      sendJson(response, 503, { error: `FFmpeg 未提供所選嘅 ${CODECS[codecChoice].label} 編碼器。` });
      return;
    }

    let targetSizeBytes = null;
    if (goal === 'target') {
      const targetSizeMb = Number(url.searchParams.get('targetSizeMb'));
      const maximumTargetMb = maxUploadBytes / 1024 / 1024;
      if (kind !== 'video') {
        sendJson(response, 400, { error: '指定檔案大小模式目前只支援影片。' });
        return;
      }
      if (!Number.isFinite(targetSizeMb) || targetSizeMb < 1 || targetSizeMb > maximumTargetMb) {
        sendJson(response, 400, { error: `目標大小必須介乎 1 至 ${maximumTargetMb} MB。` });
        return;
      }
      targetSizeBytes = Math.round(targetSizeMb * 1024 * 1024);
    }

    const id = randomUUID();
    const extension = path.extname(originalName).toLowerCase();
    const inputPath = path.join(store.directories.uploads, `${id}${extension}`);
    try {
      const size = await saveUpload(request, inputPath, maxUploadBytes);
      if (targetSizeBytes && targetSizeBytes >= size) {
        await rm(inputPath, { force: true });
        sendJson(response, 400, { error: '目標大小必須細過原片；原片已經符合指定上限。' });
        return;
      }
      const job = await store.create({
        id,
        originalName,
        kind,
        mime: MIME_TYPES[extension] || 'application/octet-stream',
        size,
        goal,
        resolution,
        strategy,
        qualityMode,
        deepAnalysis,
        codecProfile,
        codecChoice,
        ...(targetSizeBytes ? { targetSizeBytes } : {}),
        status: 'queued',
        stage: 'queued',
        progress: 0,
        inputPath,
        outputPath: null,
        createdAt: new Date().toISOString()
      });
      queue.enqueue(job);
      sendJson(response, 202, publicJob(job));
    } catch (error) {
      await rm(inputPath, { force: true });
      sendJson(response, error.message.includes('上限') ? 413 : 500, { error: error.message });
    }
    return;
  }

  const jobMatch = pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})(?:\/(original|preview|download|cancel))?$/);
  if (jobMatch) {
    const [, id, action] = jobMatch;
    const job = store.get(id);
    if (!job) {
      sendJson(response, 404, { error: '找不到任務。' });
      return;
    }

    if (request.method === 'GET' && !action) {
      sendJson(response, 200, publicJob(job));
      return;
    }
    if (request.method === 'POST' && pathname.endsWith('/cancel')) {
      const cancelled = queue.cancel(id);
      sendJson(response, cancelled ? 200 : 409, cancelled ? { ok: true } : { error: '任務已結束或正在驗證，無法取消。' });
      return;
    }
    if (request.method === 'GET' && action === 'original') {
      await streamFile(response, job.inputPath, { contentType: job.mime });
      return;
    }
    if (request.method === 'GET' && action === 'preview' && job.status === 'completed') {
      await streamFile(response, job.outputPath);
      return;
    }
    if (request.method === 'GET' && action === 'download' && job.status === 'completed') {
      const extension = path.extname(job.originalName);
      const baseName = job.originalName.slice(0, -extension.length) || 'smartpress';
      await streamFile(response, job.outputPath, { downloadName: `${baseName}-smartpress${path.extname(job.outputPath)}` });
      return;
    }
  }

  if (request.method === 'GET' && pathname === '/api/jobs') {
    sendJson(response, 200, store.list().slice(0, 20).map(publicJob));
    return;
  }

  if (request.method === 'GET' && !pathname.startsWith('/api/')) {
    const relativePath = pathname === '/' ? 'index.html' : pathname.slice(1);
    const file = path.resolve(publicDirectory, relativePath);
    if (file.startsWith(`${publicDirectory}${path.sep}`) || file === publicDirectory) {
      await streamFile(response, file);
      return;
    }
  }

  sendJson(response, 404, { error: '找不到端點。' });
}

const server = createServer((request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'same-origin');
  handleRequest(request, response).catch((error) => {
    if (!response.headersSent) sendJson(response, 500, { error: error.message });
    else response.end();
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`SmartPress listening on http://localhost:${port}`);
});

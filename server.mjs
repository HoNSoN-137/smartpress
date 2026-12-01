import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { open, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { mediaKind, detectEncoders } from './src/analyzer.mjs';
import { CompressionQueue } from './src/compressor.mjs';
import { ModelArtsClient, readModelArtsConfig } from './src/modelarts.mjs';
import { createExternalVlmClient, readExternalVlmConfig } from './src/maas-vlm.mjs';
import { sanitizeErrorMessage } from './src/error-sanitizer.mjs';
import { SEMANTIC_SCHEMA_VERSION } from './src/semantic-schema.mjs';
import { createStore } from './src/store.mjs';
import { ensureSession, isAdmin, ownsJob, readSessionId } from './src/session.mjs';
import {
  clientIp,
  createPenaltyBox,
  createRateLimiter,
  isScannerPath,
  normalizePath
} from './src/guard.mjs';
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
    const separator = trimmed.indexOf('=') >= 0 ? trimmed.indexOf('=') : trimmed.indexOf('＝');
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
const externalVlmConfig = readExternalVlmConfig();
const externalVlmClient = createExternalVlmClient(externalVlmConfig);
// 可用性探测：真实的失败发生在推理那一刻，而不是读配置那一刻。
// 这里只发一次极小请求，成功即代表「此刻可用」，并缓存 120 秒以免反复计费。
const PROVIDER_PROBE_TTL_MS = 120_000;
const providerProbeCache = { at: 0, value: null };

function tinyJpeg() {
  // 8x8 纯色 JPEG，足够触发一次真实推理路径，又不产生可观的网络与算力开销。
  return Buffer.from(
    '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0a' +
    'HBwcJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPDs0NDT/wAALCAAIAAgBAREA/8QAHwAAAQUBAQEB' +
    'AQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1Fh' +
    'ByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZ' +
    'WmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXG' +
    'x8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/APn+v//Z',
    'base64'
  );
}

async function probeProviders() {
  const now = Date.now();
  if (providerProbeCache.value && now - providerProbeCache.at < PROVIDER_PROBE_TTL_MS) {
    return providerProbeCache.value;
  }

  const result = {
    modelArts: { configured: modelArtsConfig.configured, reachable: false, error: null },
    externalVlm: { configured: externalVlmConfig.configured, reachable: false, error: null }
  };

  if (modelArtsClient) {
    try {
      await modelArtsClient.predict(tinyJpeg(), { signal: AbortSignal.timeout(12_000) });
      result.modelArts.reachable = true;
    } catch (error) {
      result.modelArts.error = String(error?.message || error).slice(0, 200);
    }
  }

  if (externalVlmConfig.configured) {
    try {
      await externalVlmClient.analyze([tinyJpeg()], {
        signal: AbortSignal.timeout(15_000),
        decisionMode: 'semantic'
      });
      result.externalVlm.reachable = true;
    } catch (error) {
      result.externalVlm.error = String(error?.message || error).slice(0, 200);
    }
  }

  providerProbeCache.at = now;
  providerProbeCache.value = result;
  return result;
}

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
  vlmClient: externalVlmClient,
  vlmOptions: {
    sampleCount: externalVlmConfig.sampleCount,
    modelId: externalVlmConfig.model,
    triggerConfidence: externalVlmConfig.triggerConfidence,
    triggerAgreement: externalVlmConfig.triggerAgreement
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
    sendJson(response, 404, { error: '找不到文件。' });
  }
}

async function saveUpload(request, destination, maximumBytes) {
  const declaredLength = Number(request.headers['content-length'] || 0);
  if (declaredLength > maximumBytes) throw new Error('文件超过上传上限。');
  const handle = await open(destination, 'wx');
  let size = 0;
  try {
    for await (const chunk of request) {
      size += chunk.length;
      if (size > maximumBytes) {
        request.destroy();
        throw new Error('文件超过上传上限。');
      }
      await handle.write(chunk);
    }
  } finally {
    await handle.close();
  }
  return size;
}

const globalLimiter = createRateLimiter({ windowMs: 60_000, max: 240 });
const uploadLimiter = createRateLimiter({ windowMs: 60_000, max: 12 });
const penaltyBox = createPenaltyBox({ threshold: 30, windowMs: 300_000, penaltyMs: 600_000 });

async function handleRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const ip = clientIp(request);

  // ① 处于封禁期的来源直接断开，不给任何信息
  if (penaltyBox.isBlocked(ip)) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Forbidden');
    return;
  }

  // ② 扫描器常见探测路径一律当作不存在
  if (isScannerPath(pathname)) {
    penaltyBox.strike(ip);
    sendJson(response, 404, { error: '找不到端点。' });
    return;
  }

  // ③ 全局限速
  if (!globalLimiter.take(ip)) {
    response.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60' });
    response.end('Too Many Requests');
    return;
  }

  // ④ 上传接口单独限速：单次请求体可达数百 MB
  if (request.method === 'POST' && pathname === '/api/jobs' && !uploadLimiter.take(ip)) {
    response.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60' });
    response.end('Too Many Requests');
    return;
  }

  // 真实可用性探测：配置存在不等于上游活着，这里给出「此刻能不能跑」。
  if (request.method === 'GET' && pathname === '/api/providers') {
    sendJson(response, 200, await probeProviders());
    return;
  }

  if (request.method === 'GET' && pathname === '/api/health') {
    // health 默认不触发上游调用；带 probe=1 时才做真实探测。
    const shouldProbe = url.searchParams.get('probe') === '1';
    const probe = shouldProbe ? await probeProviders() : null;
    const availableEncoders = await detectEncoders();
    sendJson(response, 200, {
      ok: true,
      service: 'smartpress',
      version: '0.11.0',
      strategies: ['features', 'v4-modelarts', 'modelarts-only', 'modelarts-edu', 'edu-only', 'ai-led'],
      decisionModes: {
        aiLed: {
          enabled: Boolean(externalVlmClient),
          numericAuthority: 'external-vlm-constrained',
          schemaVersion: '1.0',
          fallback: 'semantic-rule-policy'
        }
      },
      goals: ['smallest', 'balanced', 'quality', 'target', 'turbo'],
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
      availability: probe,
      modelArts: {
        configured: modelArtsConfig.configured,
        authType: modelArtsConfig.configured ? modelArtsConfig.authType : null,
        tlsVerification: modelArtsConfig.configured ? (modelArtsConfig.allowInsecureTls ? 'disabled' : 'enabled') : null,
        inputField: modelArtsConfig.configured ? modelArtsConfig.field : null,
        modelId: modelArtsConfig.modelId,
        serviceId: modelArtsConfig.serviceId
      },
      externalVlm: {
        configured: externalVlmConfig.configured,
        provider: externalVlmConfig.provider,
        providerLabel: externalVlmConfig.providerLabel,
        model: externalVlmConfig.model,
        endpoint: externalVlmConfig.endpoint,
        triggerConfidence: externalVlmConfig.triggerConfidence,
        triggerAgreement: externalVlmConfig.triggerAgreement,
        sampleFrames: externalVlmConfig.sampleCount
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
      sendJson(response, 400, { error: '文件名称格式不正确。' });
      return;
    }
    originalName = path.basename(originalName);
    const kind = mediaKind(originalName);
    if (!kind) {
      sendJson(response, 415, { error: '请上传 JPG、PNG、WebP、MP4、MOV、MKV 或 WebM。' });
      return;
    }

    const goal = url.searchParams.get('goal') || 'balanced';
    const resolution = url.searchParams.get('resolution') || 'original';
    const strategy = url.searchParams.get('strategy') || 'features';
    const qualityMode = url.searchParams.get('qualityMode') || defaultQualityMode;
    const deepAnalysis = url.searchParams.get('deep') === '1';
    const codecProfile = url.searchParams.get('codecProfile') || 'compatibility';
    const codecChoice = url.searchParams.get('codec') || 'auto';
    if (!['smallest', 'balanced', 'quality', 'target', 'turbo'].includes(goal) || !['original', '1080', '720', '480'].includes(resolution)) {
      sendJson(response, 400, { error: '压缩目标或分辨率参数不正确。' });
      return;
    }
    if (!Object.hasOwn(CODEC_PROFILES, codecProfile) || !['auto', ...Object.keys(CODECS)].includes(codecChoice)) {
      sendJson(response, 400, { error: '编码偏好或进阶编码选择不正确。' });
      return;
    }
    if (!['features', 'v4-modelarts', 'modelarts-only', 'modelarts-edu', 'edu-only', 'ai-led'].includes(strategy)) {
      sendJson(response, 400, { error: '分析策略不正确。' });
      return;
    }
    if (!Object.hasOwn(QUALITY_PROFILES, qualityMode)) {
      sendJson(response, 400, { error: '画质验证模式不正确。' });
      return;
    }
    if (!['features', 'edu-only', 'ai-led'].includes(strategy) && !modelArtsClient) {
      sendJson(response, 503, { error: 'ModelArts 策略尚未设定推理服务或认证凭据。' });
      return;
    }
    if (['modelarts-edu', 'edu-only', 'ai-led'].includes(strategy) && !externalVlmClient) {
      sendJson(response, 503, { error: `${externalVlmConfig.providerLabel} 深度分析尚未设定 ${externalVlmConfig.credentialName}。` });
      return;
    }
    if (kind === 'video' && codecChoice !== 'auto' && !isCodecAvailable(codecChoice, await detectEncoders())) {
      sendJson(response, 503, { error: `FFmpeg 未提供所选的 ${CODECS[codecChoice].label} 编码器。` });
      return;
    }

    let targetSizeBytes = null;
    if (goal === 'target') {
      const targetSizeMb = Number(url.searchParams.get('targetSizeMb'));
      const maximumTargetMb = maxUploadBytes / 1024 / 1024;
      if (kind !== 'video') {
        sendJson(response, 400, { error: '指定文件大小模式目前只支持影片。' });
        return;
      }
      if (!Number.isFinite(targetSizeMb) || targetSizeMb < 1 || targetSizeMb > maximumTargetMb) {
        sendJson(response, 400, { error: `目标大小必须介于 1 至 ${maximumTargetMb} MB。` });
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
        sendJson(response, 400, { error: '目标大小必须小于原片；原片已经符合指定上限。' });
        return;
      }
      const ownerSession = ensureSession(request, response);
      const job = await store.create({
        id,
        originalName,
        ownerSession,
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
      sendJson(response, error.message.includes('上限') ? 413 : 500, { error: sanitizeErrorMessage(error.message) });
    }
    return;
  }

  const jobMatch = pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})(?:\/(original|preview|download|cancel))?$/);
  if (jobMatch) {
    const [, id, action] = jobMatch;
    const job = store.get(id);
    // 不存在与无权访问返回同一个结果，避免通过状态码探测任务是否存在。
    if (!job || (!isAdmin(request) && !ownsJob(job, readSessionId(request)))) {
      // 不记分：会话过期、链接分享、任务清理都会正常走到这里，不应触发封禁
      sendJson(response, 404, { error: '找不到任务。' });
      return;
    }

    if (request.method === 'GET' && !action) {
      sendJson(response, 200, publicJob(job));
      return;
    }
    if (request.method === 'POST' && pathname.endsWith('/cancel')) {
      const cancelled = queue.cancel(id);
      sendJson(response, cancelled ? 200 : 409, cancelled ? { ok: true } : { error: '任务已结束或正在验证，无法取消。' });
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
    // 任务列表默认只返回当前会话自己的任务。
    // 管理员令牌可选启用，用于运维排查；未配置 ADMIN_TOKEN 时不生效。
    if (isAdmin(request)) {
      sendJson(response, 200, store.list().slice(0, 50).map(publicJob));
      return;
    }
    const sessionId = ensureSession(request, response);
    const mine = store.list().filter((job) => ownsJob(job, sessionId)).slice(0, 20).map(publicJob);
    sendJson(response, 200, mine);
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

  sendJson(response, 404, { error: '找不到端点。' });
}

// 页面只加载同源的 app.js 与 styles.css，没有内联脚本，因此脚本源可收紧到 'self'。
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'"
].join('; ');

const server = createServer((request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'same-origin');
  response.setHeader('X-Frame-Options', 'SAMEORIGIN');
  response.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  response.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=(), payment=()');
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  handleRequest(request, response).catch((error) => {
    if (!response.headersSent) sendJson(response, 500, { error: sanitizeErrorMessage(error.message) });
    else response.end();
  });
});

// 默认只监听回环地址：公网入口一律经 Nginx 反向代理，避免 3000 端口被直连绕过边界。
// 需要局域网直连时显式设置 HOST=0.0.0.0。
const host = process.env.HOST || '127.0.0.1';

server.listen(port, host, () => {
  console.log(`SmartPress listening on http://${host}:${port}`);
});

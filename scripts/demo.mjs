import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createWriteStream, openAsBlob } from 'node:fs';
import { copyFile, mkdir, mkdtemp, rename, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultBaseUrl = 'http://localhost:3000';
const targetSizeMb = 1;
const targetSizeBytes = targetSizeMb * 1024 * 1024;
const sourceVideoBitrateKbps = 8000;
const sourceDurationSeconds = 6;
const sourceWidth = 1280;
const sourceHeight = 720;
const sourceFrameRate = 30;
const defaultJobTimeoutMs = 300_000;
const pollIntervalMs = 1_500;
const healthTimeoutMs = 5_000;
const uploadTimeoutMs = 120_000;
const maximumDownloadBytes = 250 * 1024 * 1024;
const terminalStatuses = new Set(['completed', 'failed', 'cancelled']);
const profiles = ['compatibility', 'storage'];
const strategies = new Set(['features', 'v4-modelarts', 'modelarts-only']);
const codecLabels = {
  h264: 'H.264 / AVC',
  hevc: 'H.265 / HEVC',
  av1: 'AV1',
  vp9: 'VP9'
};

// A dependency-free 5x7 bitmap label. It is rendered with FFmpeg geq so the
// demonstration does not depend on drawtext, fonts, or external artwork.
const bitmapGlyphs = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000']
};

function bitmapLabelFilter(text, { x, y, scale = 4, color = 'white' } = {}) {
  if (!Number.isInteger(scale) || scale < 1) throw new Error('Bitmap label scale 必須是正整數。');
  const boxes = [];
  for (let characterIndex = 0; characterIndex < text.length; characterIndex += 1) {
    const glyph = bitmapGlyphs[text[characterIndex]];
    if (!glyph) throw new Error(`Bitmap label 不支援字元：${text[characterIndex]}`);
    for (let row = 0; row < glyph.length; row += 1) {
      for (let column = 0; column < glyph[row].length; column += 1) {
        if (glyph[row][column] === '1') {
          boxes.push(`drawbox=x=${x + (characterIndex * 6 + column) * scale}:y=${y + row * scale}:w=${scale}:h=${scale}:color=${color}:t=fill`);
        }
      }
    }
  }
  return boxes;
}

const syntheticMarker = [
  'drawbox=x=16:y=636:w=748:h=76:color=black@0.78:t=fill',
  ...bitmapLabelFilter('SYNTHETIC DEMO', { x: 30, y: 644, scale: 4 }),
  ...bitmapLabelFilter('NOT REAL MEDIA', { x: 30, y: 680, scale: 3 })
].join(',');

export const demoMaterials = [
  {
    id: 'text-slides',
    label: '文字/PPT',
    fileName: 'synthetic-demo-text-slides.mp4',
    description: '高對比投影片、標題及文字邊緣；全部由 FFmpeg lavfi 生成。',
    filter: [
      'color=c=0xF4F7FB:s=1280x720:r=30:d=6',
      'drawbox=x=0:y=0:w=iw:h=104:color=0x0F172A:t=fill',
      'drawbox=x=56:y=142:w=1168:h=446:color=white:t=fill',
      'drawbox=x=56:y=142:w=12:h=446:color=0x2563EB:t=fill',
      'drawbox=x=74:y=18:w=342:h=40:color=0x0F172A:t=fill',
      ...bitmapLabelFilter('SYNTHETIC DEMO', { x: 84, y: 24, scale: 4 }),
      'drawbox=x=96:y=184:w=920:h=72:color=0x0F172A:t=fill',
      ...bitmapLabelFilter('SMARTPRESS', { x: 122, y: 198, scale: 6 }),
      'drawbox=x=104:y=292:w=860:h=10:color=0x334155:t=fill',
      ...bitmapLabelFilter('TARGET SIZE', { x: 112, y: 274, scale: 3 }),
      'drawbox=x=104:y=354:w=860:h=10:color=0x334155:t=fill',
      ...bitmapLabelFilter('TWO PROFILES', { x: 112, y: 336, scale: 3 }),
      'drawbox=x=104:y=454:w=700:h=8:color=0x64748B:t=fill',
      ...bitmapLabelFilter('SYNTHETIC ONLY', { x: 112, y: 420, scale: 3 }),
      syntheticMarker
    ].join(',')
  },
  {
    id: 'night-grain',
    label: '暗光夜景顆粒',
    fileName: 'synthetic-demo-night-grain.mp4',
    description: '低照度城市輪廓、窗光、暈影及隨時間變化的顆粒；全部由 FFmpeg lavfi 生成。',
    filter: [
      'color=c=0x03060D:s=1280x720:r=30:d=6',
      'noise=alls=34:allf=t+u',
      'vignette=angle=PI/5',
      'drawbox=x=0:y=506:w=1280:h=214:color=0x010208:t=fill',
      'drawbox=x=58:y=424:w=156:h=296:color=0x050A14:t=fill',
      'drawbox=x=254:y=366:w=190:h=354:color=0x040914:t=fill',
      'drawbox=x=488:y=454:w=138:h=266:color=0x050A14:t=fill',
      'drawbox=x=674:y=328:w=204:h=392:color=0x030810:t=fill',
      'drawbox=x=928:y=408:w=164:h=312:color=0x050A14:t=fill',
      'drawbox=x=1132:y=362:w=148:h=358:color=0x030810:t=fill',
      'drawbox=x=112:y=468:w=20:h=28:color=0xFFC766:t=fill',
      'drawbox=x=160:y=468:w=20:h=28:color=0x8AB4FF:t=fill',
      'drawbox=x=310:y=414:w=24:h=32:color=0xFFC766:t=fill',
      'drawbox=x=372:y=414:w=24:h=32:color=0x8AB4FF:t=fill',
      'drawbox=x=730:y=382:w=26:h=34:color=0xFFC766:t=fill',
      'drawbox=x=798:y=382:w=26:h=34:color=0x8AB4FF:t=fill',
      'drawbox=x=1172:y=426:w=22:h=30:color=0xFFC766:t=fill',
      syntheticMarker
    ].join(',')
  },
  {
    id: 'high-dynamic',
    label: '高動態',
    fileName: 'synthetic-demo-high-dynamic.mp4',
    description: '快速移動的高對比彩色圖樣、強化亮暗部及細微顆粒；全部由 FFmpeg lavfi 生成。',
    filter: [
      'testsrc2=s=1280x720:r=30:d=6',
      'scroll=horizontal=0.004',
      'eq=contrast=1.65:brightness=0.04:saturation=1.45',
      'noise=alls=10:allf=t+u',
      syntheticMarker
    ].join(',')
  }
];

const usage = `SmartPress 一鍵 API synthetic demo

用法：
  node scripts/demo.mjs [選項]

選項：
  --base-url URL       API base URL；優先於 SMARTPRESS_URL
                      預設：${defaultBaseUrl}
  --job-timeout SEC    每個 job 的輪詢上限，預設 300 秒
  --output-dir DIR     持久化輸出根目錄；預設 data/demo-results（每次執行再加 run-id）
  --strategy NAME      features、v4-modelarts 或 modelarts-only；預設 features
  --temp               全部中間檔放臨時目錄，結束時只保留 summary.json
  --temp --cleanup     全部臨時檔（包括 JSON）完成或中斷後都清理
  -h, --help           顯示此說明

環境變數：
  SMARTPRESS_URL       等效於 --base-url；CLI 參數優先

預設會把 JSON 同壓縮影片存到 data/demo-results/。
本腳本不會讀取 .env，亦不會啟動或停止 SmartPress 伺服器。`;

class DemoError extends Error {
  constructor(message, { kind = 'demo', exitCode = 1 } = {}) {
    super(message);
    this.name = 'DemoError';
    this.kind = kind;
    this.exitCode = exitCode;
  }
}

class UsageError extends DemoError {
  constructor(message) {
    super(message, { kind: 'usage', exitCode: 2 });
    this.name = 'UsageError';
  }
}

class ApiError extends DemoError {
  constructor(message, status) {
    super(message, { kind: 'api' });
    this.name = 'ApiError';
    this.status = status;
  }
}

let activeRunController = null;

function cleanMessage(value, maximumLength = 800) {
  const message = value instanceof Error ? value.message : String(value ?? '未知錯誤');
  const compact = message.replace(/\s+/g, ' ').trim();
  return compact.length > maximumLength ? `${compact.slice(0, maximumLength)}…` : compact;
}

function abortReason(signal, fallback) {
  return signal?.reason instanceof Error ? signal.reason : new DemoError(fallback);
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortReason(signal, '演示已取消。');
}

function normalizeBaseUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new UsageError('base URL 格式不正確；請使用 http:// 或 https:// 開頭的 URL。');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new UsageError('base URL 只支援 HTTP 或 HTTPS。');
  }
  if (parsed.username || parsed.password) {
    throw new UsageError('base URL 不可包含使用者名稱或密碼。');
  }
  if (parsed.search || parsed.hash) {
    throw new UsageError('base URL 不可包含查詢參數或 fragment。');
  }
  return parsed.toString().replace(/\/+$/, '');
}

export function parseArguments(argumentsList) {
  const options = {
    baseUrl: process.env.SMARTPRESS_URL?.trim() || defaultBaseUrl,
    jobTimeoutMs: defaultJobTimeoutMs,
    outputDirectory: null,
    strategy: 'features',
    temp: false,
    cleanup: false,
    help: false
  };

  for (let index = 0; index < argumentsList.length; index += 1) {
    const argument = argumentsList[index];
    const separator = argument.indexOf('=');
    const name = separator >= 0 ? argument.slice(0, separator) : argument;
    const inlineValue = separator >= 0 ? argument.slice(separator + 1) : undefined;
    const takeValue = () => {
      if (inlineValue !== undefined) {
        if (!inlineValue) throw new UsageError(`${name} 缺少值。`);
        return inlineValue;
      }
      const value = argumentsList[index + 1];
      if (value === undefined || value.startsWith('--')) throw new UsageError(`${name} 缺少值。`);
      index += 1;
      return value;
    };

    if (name === '--base-url') {
      options.baseUrl = takeValue();
    } else if (name === '--job-timeout') {
      const seconds = Number(takeValue());
      if (!Number.isFinite(seconds) || seconds < 5) {
        throw new UsageError('--job-timeout 必須是至少 5 秒的數字。');
      }
      options.jobTimeoutMs = Math.round(seconds * 1000);
    } else if (name === '--output-dir') {
      options.outputDirectory = takeValue();
    } else if (name === '--strategy') {
      options.strategy = takeValue();
      if (!strategies.has(options.strategy)) throw new UsageError('--strategy 只支援 features、v4-modelarts 或 modelarts-only。');
    } else if (name === '--temp') {
      if (inlineValue !== undefined) throw new UsageError('--temp 不接受值。');
      options.temp = true;
    } else if (name === '--cleanup') {
      if (inlineValue !== undefined) throw new UsageError('--cleanup 不接受值。');
      options.cleanup = true;
    } else if (name === '--help' || name === '-h') {
      options.help = true;
    } else {
      throw new UsageError('發現未知參數；請用 --help 查看用法。');
    }
  }

  if (options.cleanup && !options.temp) {
    throw new UsageError('--cleanup 必須與 --temp 一起使用。');
  }
  if (options.temp && options.outputDirectory) {
    throw new UsageError('--temp 不可與 --output-dir 同時使用。');
  }
  options.baseUrl = normalizeBaseUrl(options.baseUrl);
  return options;
}

function finiteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function formatBytes(bytes) {
  const value = finiteNumber(bytes);
  if (value === null) return 'N/A';
  return `${value.toLocaleString('en-US')} B (${(value / (1024 * 1024)).toFixed(2)} MiB)`;
}

function formatMetric(value, digits = 4) {
  const number = finiteNumber(value);
  return number === null ? 'N/A' : number.toFixed(digits);
}

function formatPercent(value) {
  const number = finiteNumber(value);
  return number === null ? 'N/A' : `${(number * 100).toFixed(1)}%`;
}

function formatBitrate(value) {
  const number = finiteNumber(value);
  return number === null ? 'N/A' : `${number.toFixed(1)} kbps`;
}

function rounded(value, digits = 3) {
  const number = finiteNumber(value);
  return number === null ? null : Number(number.toFixed(digits));
}

function apiUrl(baseUrl, pathname) {
  return `${baseUrl}${pathname}`;
}

function wait(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortReason(signal, '演示已取消。'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortReason(signal, '演示已取消。'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, milliseconds);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function runCommand(command, argumentsList, { label, signal, timeoutMs = 120_000, maxBuffer = 4 * 1024 * 1024 } = {}) {
  throwIfAborted(signal);
  try {
    const result = await execFileAsync(command, argumentsList, {
      signal,
      timeout: timeoutMs,
      maxBuffer,
      killSignal: 'SIGKILL',
      windowsHide: true
    });
    return result.stdout;
  } catch (error) {
    if (signal?.aborted) throw abortReason(signal, `${label || command} 已取消。`);
    if (error.code === 'ENOENT') {
      throw new DemoError(`找不到 ${command}；請先安裝 FFmpeg／ffprobe，並確保它們在 PATH 中。`);
    }
    if (error.killed) {
      throw new DemoError(`${label || command} 逾時（${Math.round(timeoutMs / 1000)} 秒）。`, { kind: 'timeout' });
    }
    throw new DemoError(`${label || command} 失敗：${cleanMessage(error.stderr || error.message)}`);
  }
}

function frameRateValue(value) {
  const [numerator, denominator] = String(value || '0').split('/').map(Number);
  return denominator ? numerator / denominator : Number.isFinite(numerator) ? numerator : 0;
}

export async function probeVideo(file, { signal, timeoutMs = 30_000 } = {}) {
  const output = await runCommand('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration,size,bit_rate:stream=codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate,bit_rate',
    '-of', 'json',
    file
  ], { label: `FFprobe ${path.basename(file)}`, signal, timeoutMs, maxBuffer: 1024 * 1024 });

  let metadata;
  try {
    metadata = JSON.parse(output);
  } catch {
    throw new DemoError(`FFprobe 回傳無效 JSON：${path.basename(file)}`);
  }
  const video = metadata.streams?.find((stream) => stream.codec_type === 'video');
  if (!video) throw new DemoError(`檔案中找不到影片串流：${path.basename(file)}`);
  return {
    duration: Number(metadata.format?.duration) || 0,
    size: Number(metadata.format?.size) || 0,
    bitrateBps: Number(metadata.format?.bit_rate) || 0,
    videoBitrateBps: Number(video.bit_rate) || 0,
    width: Number(video.width) || 0,
    height: Number(video.height) || 0,
    frameRate: frameRateValue(video.avg_frame_rate || video.r_frame_rate),
    videoCodec: video.codec_name || null
  };
}

export async function generateSyntheticVideo(material, directory, { signal, timeoutMs = 180_000 } = {}) {
  await mkdir(directory, { recursive: true });
  const outputPath = path.join(directory, material.fileName);
  await runCommand('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', material.filter,
    '-map', '0:v:0', '-an',
    '-c:v', 'libx264', '-preset', 'veryfast',
    '-b:v', `${sourceVideoBitrateKbps}k`,
    '-minrate', `${sourceVideoBitrateKbps}k`,
    '-maxrate', `${sourceVideoBitrateKbps}k`,
    '-bufsize', `${sourceVideoBitrateKbps * 2}k`,
    '-x264-params', 'nal-hrd=cbr:force-cfr=1',
    '-pix_fmt', 'yuv420p', '-r', String(sourceFrameRate),
    '-t', String(sourceDurationSeconds),
    '-movflags', '+faststart',
    '-metadata', `title=SYNTHETIC DEMO - ${material.label}`,
    '-metadata', 'comment=Generated with FFmpeg lavfi for SmartPress API demo; not real user media.',
    outputPath
  ], { label: `生成 synthetic demo「${material.label}」`, signal, timeoutMs });

  const probe = await probeVideo(outputPath, { signal });
  const fileInfo = await stat(outputPath);
  const size = fileInfo.size;
  if (probe.width !== sourceWidth || probe.height !== sourceHeight) {
    throw new DemoError(`合成素材解析度不正確：${material.label}（${probe.width}x${probe.height}）。`);
  }
  if (Math.abs(probe.duration - sourceDurationSeconds) > 0.25) {
    throw new DemoError(`合成素材時長不正確：${material.label}（${probe.duration} 秒）。`);
  }
  if (size <= targetSizeBytes) {
    throw new DemoError(`合成素材未大於 1 MiB（${formatBytes(size)}）；Target Size 演示無法成立。`);
  }
  return {
    ...material,
    path: outputPath,
    synthetic: true,
    size,
    duration: probe.duration,
    bitrateBps: probe.bitrateBps,
    videoBitrateBps: probe.videoBitrateBps,
    width: probe.width,
    height: probe.height,
    frameRate: probe.frameRate,
    videoCodec: probe.videoCodec
  };
}

async function readLimited(body, maximumBytes, label) {
  if (!body) return Buffer.alloc(0);
  const chunks = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.length;
    if (size > maximumBytes) throw new DemoError(`${label} 回應超過容許大小。`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function responseError(body, status) {
  let message = `HTTP ${status}`;
  try {
    const parsed = JSON.parse(body.toString('utf8'));
    if (typeof parsed.error === 'string' && parsed.error.trim()) message = parsed.error.trim();
  } catch {
    const text = body.toString('utf8').trim();
    if (text) message = text;
  }
  return cleanMessage(message, 500);
}

async function apiRequest(baseUrl, pathname, {
  method = 'GET',
  query = null,
  headers = {},
  body = null,
  timeoutMs = 15_000,
  downloadPath = null,
  signal = activeRunController?.signal
} = {}) {
  const url = new URL(apiUrl(baseUrl, pathname));
  for (const [key, value] of Object.entries(query || {})) url.searchParams.set(key, String(value));
  const label = `${method} ${url.pathname}`;
  const controller = new AbortController();
  const onRunAbort = () => controller.abort(abortReason(signal, '演示已取消。'));
  if (signal?.aborted) onRunAbort();
  else signal?.addEventListener('abort', onRunAbort, { once: true });

  const timeoutError = new DemoError(`${label} 逾時（${Math.round(timeoutMs / 1000)} 秒）。`, { kind: 'timeout' });
  const timer = setTimeout(() => controller.abort(timeoutError), timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers,
      body,
      signal: controller.signal,
      redirect: 'error'
    });
    if (!response.ok) {
      const errorBody = await readLimited(response.body, 64 * 1024, label);
      throw new ApiError(`${label} 回傳 ${response.status}：${responseError(errorBody, response.status)}`, response.status);
    }

    if (downloadPath) {
      if (!response.body) throw new DemoError(`${label} 沒有回傳檔案內容。`);
      let receivedBytes = 0;
      const limiter = new Transform({
        transform(chunk, encoding, callback) {
          receivedBytes += chunk.length;
          if (receivedBytes > maximumDownloadBytes) {
            callback(new DemoError(`${label} 下載檔案超過 250 MiB 上限。`));
            return;
          }
          callback(null, chunk);
        }
      });
      await pipeline(Readable.fromWeb(response.body), limiter, createWriteStream(downloadPath, { flags: 'wx' }));
      const info = await stat(downloadPath);
      if (!info.size) throw new DemoError(`${label} 下載到空檔案。`);
      return { status: response.status, bytes: info.size };
    }

    const responseBody = await readLimited(response.body, 2 * 1024 * 1024, label);
    let data = null;
    if (responseBody.length) {
      try {
        data = JSON.parse(responseBody.toString('utf8'));
      } catch {
        throw new DemoError(`${label} 回傳無效 JSON。`);
      }
    }
    return { status: response.status, data };
  } catch (error) {
    if (downloadPath) await rm(downloadPath, { force: true });
    if (signal?.aborted) throw abortReason(signal, '演示已取消。');
    if (controller.signal.aborted) throw timeoutError;
    if (error instanceof DemoError) throw error;
    throw new DemoError(`${label} 連線失敗：${cleanMessage(error.message)}`, { kind: 'network' });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onRunAbort);
  }
}

async function checkHealth(baseUrl, signal) {
  throwIfAborted(signal);
  let response;
  try {
    response = await apiRequest(baseUrl, '/api/health', { timeoutMs: healthTimeoutMs, signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new DemoError(
      `SmartPress 服務未能連線：${baseUrl}\n請先在另一個終端啟動 SmartPress，再重新執行本腳本。\n原因：${cleanMessage(error.message)}`,
      { kind: 'health' }
    );
  }
  if (!response.data?.ok || (response.data.service && response.data.service !== 'smartpress')) {
    throw new DemoError(`健康檢查端點不是可用的 SmartPress 服務：${baseUrl}`, { kind: 'health' });
  }
  return response.data;
}

async function preflightFFmpeg(signal) {
  const [versionOutput, filtersOutput, encodersOutput] = await Promise.all([
    runCommand('ffmpeg', ['-version'], { label: 'FFmpeg 版本檢查', signal, timeoutMs: 15_000 }),
    runCommand('ffmpeg', ['-hide_banner', '-filters'], { label: 'FFmpeg 濾鏡檢查', signal, timeoutMs: 15_000, maxBuffer: 8 * 1024 * 1024 }),
    runCommand('ffmpeg', ['-hide_banner', '-encoders'], { label: 'FFmpeg 編碼器檢查', signal, timeoutMs: 15_000, maxBuffer: 8 * 1024 * 1024 })
  ]);
  if (!/\bnoise\b/.test(filtersOutput) || !/\bdrawbox\b/.test(filtersOutput)) {
    throw new DemoError('本機 FFmpeg 缺少 noise 或 drawbox 濾鏡；無法生成有 synthetic 標示及顆粒的演示素材。');
  }
  if (!/\blibx264\b/.test(encodersOutput)) {
    throw new DemoError('本機 FFmpeg 缺少 libx264；無法生成高畫質合成原片。');
  }
  await runCommand('ffprobe', ['-version'], { label: 'ffprobe 版本檢查', signal, timeoutMs: 15_000 });
  return versionOutput.split(/\r?\n/)[0];
}

function safeServerSummary(health) {
  return {
    service: health.service || 'smartpress',
    version: health.version || null,
    goals: health.goals || null,
    codecAvailable: health.codec?.available || null,
    targetSize: health.targetSize || null,
    semanticSchemaVersion: health.semanticSchemaVersion || null,
    explanationEngine: health.explanationEngine || null,
    modelArtsConfigured: health.modelArts?.configured === true
  };
}

async function submitJob(baseUrl, material, profile, strategy, signal) {
  const query = {
    goal: 'target',
    targetSizeMb,
    codecProfile: profile,
    codec: 'auto',
    resolution: 'original',
    strategy
  };
  let videoBlob;
  try {
    videoBlob = await openAsBlob(material.path, { type: 'video/mp4' });
  } catch (error) {
    throw new DemoError(`無法開啟合成影片 ${material.fileName}：${cleanMessage(error.message)}`);
  }

  // The current /api/jobs endpoint stores the raw request body as the media file.
  // Sending FormData here would incorrectly store multipart framing as an MP4.
  const response = await apiRequest(baseUrl, '/api/jobs', {
    method: 'POST',
    query,
    headers: {
      'content-type': 'video/mp4',
      'x-file-name': encodeURIComponent(material.fileName),
      'x-synthetic-demo': 'true'
    },
    body: videoBlob,
    timeoutMs: uploadTimeoutMs,
    signal
  });
  if (response.status !== 202 || !/^[0-9a-f-]{36}$/i.test(response.data?.id || '')) {
    throw new DemoError('上傳回應缺少有效的 job ID；請檢查 SmartPress API 版本。');
  }
  return response.data;
}

function printPollProgress(run, job) {
  const progressKey = `${job.status}/${job.stage}/${Math.floor(Number(job.progress || 0) / 10) * 10}`;
  if (run.lastProgressKey === progressKey) return;
  run.lastProgressKey = progressKey;
  console.log(`  GET /api/jobs/${run.jobId} → ${job.status} / ${job.stage || '-'} ${Math.round(Number(job.progress || 0))}%`);
}

async function pollJob(baseUrl, jobId, run, options, signal) {
  const deadline = Date.now() + options.jobTimeoutMs;
  let pollCount = 0;
  while (true) {
    throwIfAborted(signal);
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new DemoError(`Job ${jobId} 輪詢逾時（${Math.round(options.jobTimeoutMs / 1000)} 秒）；將要求取消。`, { kind: 'timeout' });
    }

    let response;
    try {
      response = await apiRequest(baseUrl, `/api/jobs/${jobId}`, {
        timeoutMs: Math.min(10_000, remainingMs),
        signal
      });
    } catch (error) {
      if (['network', 'timeout'].includes(error.kind) && Date.now() < deadline) {
        console.log(`  輪詢暫時失敗，將重試：${cleanMessage(error.message, 240)}`);
        await wait(Math.min(pollIntervalMs, deadline - Date.now()), signal);
        continue;
      }
      throw error;
    }

    const job = response.data;
    if (!job || job.id !== jobId || typeof job.status !== 'string') {
      throw new DemoError(`Job ${jobId} 的輪詢回應格式不正確。`);
    }
    pollCount += 1;
    run.pollCount = pollCount;
    run.serverStatus = job.status;
    run.stage = job.stage || null;
    run.progress = Number(job.progress || 0);
    printPollProgress(run, job);

    if (job.status === 'completed') return job;
    if (job.status === 'failed') {
      throw new DemoError(`伺服器 job ${jobId} 失敗：${cleanMessage(job.error || '伺服器沒有提供錯誤原因')}`);
    }
    if (job.status === 'cancelled') {
      throw new DemoError(`伺服器 job ${jobId} 已取消。`);
    }
    await wait(Math.min(pollIntervalMs, Math.max(1, deadline - Date.now())), signal);
  }
}

async function requestCancellation(baseUrl, run, activeJobs) {
  if (!run.jobId) return;
  if (terminalStatuses.has(run.serverStatus)) {
    activeJobs.delete(run.jobId);
    return;
  }
  try {
    await apiRequest(baseUrl, `/api/jobs/${run.jobId}/cancel`, {
      method: 'POST',
      timeoutMs: 5_000,
      signal: null
    });
    run.cancellationRequested = true;
    console.log(`  已向伺服器送出取消要求：${run.jobId}`);
  } catch (error) {
    console.log(`  取消要求未能確認（會繼續清理本機檔案）：${cleanMessage(error.message, 240)}`);
  } finally {
    activeJobs.delete(run.jobId);
  }
}

async function cancelAll(baseUrl, activeJobs) {
  for (const run of [...activeJobs.values()]) await requestCancellation(baseUrl, run, activeJobs);
}

function recommendationExtension(recommendation) {
  const container = String(recommendation?.container || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '');
  return `.${container || 'mp4'}`;
}

function buildCompletedRun({ run, source, job, probe, compressedBytes, outputPath }) {
  const metrics = job.metrics || {};
  const recommendation = job.recommendation || {};
  const requestedTargetBytes = Number(job.targetSizeBytes) || targetSizeBytes;
  const originalBytes = Number(source.size);
  const sizeReductionPercent = originalBytes ? (1 - compressedBytes / originalBytes) * 100 : 0;
  const actualVideoBitrateBps = finiteNumber(probe.videoBitrateBps);
  const calculatedTotalBitrateBps = probe.duration > 0 ? compressedBytes * 8 / probe.duration : null;
  const actualTotalBitrateBps = finiteNumber(probe.bitrateBps) || calculatedTotalBitrateBps;
  const finalBitrateBps = actualVideoBitrateBps || actualTotalBitrateBps;
  const codecName = probe.videoCodec || null;
  const attempts = Number(job.sizeLoop?.attempts || job.qualityLoop?.attempts || job.explanation?.refinement?.attempts) || 1;

  return {
    ...run,
    status: 'completed',
    synthetic: true,
    material: source.label,
    originalBytes,
    compressedBytes,
    savedBytes: originalBytes - compressedBytes,
    sizeReductionPercent: rounded(sizeReductionPercent, 2),
    targetSizeBytes: requestedTargetBytes,
    targetPassed: compressedBytes <= requestedTargetBytes,
    targetRemainingBytes: requestedTargetBytes - compressedBytes,
    serverTargetPassed: job.sizeLoop?.met ?? job.explanation?.sizeVerification?.passed ?? null,
    serverQualityPassed: typeof job.sizeLoop?.qualityPassed === 'boolean' ? job.sizeLoop.qualityPassed : null,
    serverReportedOriginalBytes: finiteNumber(metrics.originalSize),
    serverReportedCompressedBytes: finiteNumber(metrics.compressedSize),
    ssim: finiteNumber(metrics.ssim),
    vmaf: finiteNumber(metrics.vmaf),
    attempts,
    actualCodec: {
      label: codecLabels[codecName] || codecName || recommendation.codecLabel || 'N/A',
      codecName,
      encoder: recommendation.codec || null,
      choice: recommendation.codecChoice || null,
      profile: recommendation.codecProfile || run.profile
    },
    configuredVideoBitrateKbps: finiteNumber(recommendation.bitrateKbps),
    finalVideoBitrateKbps: actualVideoBitrateBps ? actualVideoBitrateBps / 1000 : null,
    finalTotalBitrateKbps: actualTotalBitrateBps ? actualTotalBitrateBps / 1000 : null,
    finalBitrateKbps: finalBitrateBps ? finalBitrateBps / 1000 : null,
    finalBitrateBasis: actualVideoBitrateBps ? 'ffprobe-video-stream' : 'ffprobe-format-or-calculated',
    rateControl: recommendation.rateControl || null,
    preset: recommendation.preset ?? recommendation.presetLabel ?? null,
    scenarioLabel: recommendation.scenarioLabel || null,
    semantic: job.modelArts
      ? {
          provider: job.modelArts.provider || null,
          label: job.modelArts.label || null,
          scenarioLabel: job.modelArts.scenarioLabel || null,
          confidence: finiteNumber(job.modelArts.confidence),
          frameAgreement: finiteNumber(job.modelArts.frameAgreement),
          frameCount: finiteNumber(job.modelArts.frameCount),
          modelId: job.modelArts.modelId || null,
          serviceId: job.modelArts.serviceId || null,
          profileSource: job.modelArts.semanticProfile?.source || null
        }
      : null,
    codecReason: recommendation.codecReason || null,
    recommendationReasons: Array.isArray(recommendation.reasons) ? recommendation.reasons.filter((reason) => typeof reason === 'string') : [],
    refinementReason: job.sizeLoop?.reason || job.qualityLoop?.reason || job.explanation?.refinement?.reason || null,
    explanationSummary: job.explanation?.summary || null,
    outputFile: path.basename(outputPath),
    outputPath,
    outputRetained: true,
    compressedProbe: probe,
    jobCompletedAt: job.completedAt || null,
    serverTotalSeconds: finiteNumber(job.totalSeconds),
    finishedAt: new Date().toISOString()
  };
}

async function executeRun({ baseUrl, options, tempDirectory, videoDirectory, activeJobs, material, profile, run, index, signal }) {
  run.status = 'uploading';
  run.startedAt = new Date().toISOString();
  console.log(`\n[${index}/${demoMaterials.length * profiles.length}] ${material.label} · ${profile}`);
  console.log(`  POST /api/jobs?goal=target&targetSizeMb=1&codecProfile=${profile}&strategy=${options.strategy}（synthetic demo）`);

  let outputPath = null;
  try {
    const submitted = await submitJob(baseUrl, material, profile, options.strategy, signal);
    run.jobId = submitted.id;
    run.serverStatus = submitted.status;
    activeJobs.set(submitted.id, run);

    const job = await pollJob(baseUrl, submitted.id, run, options, signal);
    activeJobs.delete(submitted.id);
    run.status = 'downloading';

    const downloadPath = path.join(tempDirectory, 'downloads', `${submitted.id}.mp4`);
    const download = await apiRequest(baseUrl, `/api/jobs/${submitted.id}/download`, {
      timeoutMs: 60_000,
      downloadPath,
      signal
    });
    outputPath = path.join(videoDirectory, `${material.id}-${profile}${recommendationExtension(job.recommendation)}`);
    await copyFile(downloadPath, outputPath);
    const probe = await probeVideo(outputPath, { signal });
    if (Math.abs(probe.duration - material.duration) > 0.5) {
      throw new DemoError(`下載結果時長異常：${probe.duration} 秒（原片 ${material.duration} 秒）。`);
    }

    Object.assign(run, buildCompletedRun({ run, source: material, job, probe, compressedBytes: download.bytes, outputPath }));
    return run;
  } catch (error) {
    run.status = 'failed';
    run.error = cleanMessage(error.message);
    run.finishedAt = new Date().toISOString();
    if (run.jobId && !terminalStatuses.has(run.serverStatus)) {
      await requestCancellation(baseUrl, run, activeJobs);
      run.error += '（已嘗試取消伺服器 job）';
    }
    if (outputPath) await rm(outputPath, { force: true });
    throw error;
  }
}

function printRunSummary(run) {
  const codec = run.actualCodec;
  const encoder = codec.encoder ? `／${codec.encoder}` : '';
  const contentReason = run.recommendationReasons.find((reason) => (
    !/編碼取向|實際採用|用戶設定|以 .*控制大小|完成後會核對|安全空間/.test(reason)
  ));
  console.log(`\n  ${run.material} · ${run.profile}（synthetic demo）`);
  console.log(`    Job：${run.jobId}`);
  console.log(`    素材：${run.material}；${run.sourceWidth || sourceWidth}x${run.sourceHeight || sourceHeight}；${formatMetric(run.sourceDuration || sourceDurationSeconds, 1)} 秒`);
  console.log(`    原始／壓縮 bytes：${formatBytes(run.originalBytes)} / ${formatBytes(run.compressedBytes)}`);
  console.log(`    節省：${formatMetric(run.sizeReductionPercent, 2)}%（${formatBytes(run.savedBytes)}）`);
  console.log(`    Target ≤ 1 MiB：${run.targetPassed ? 'PASS' : 'FAIL'}（${run.targetPassed ? '剩餘' : '超出'} ${formatBytes(Math.abs(run.targetRemainingBytes))}；server ${run.serverTargetPassed === null ? 'N/A' : run.serverTargetPassed ? 'PASS' : 'FAIL'}）`);
  console.log(`    畫質門檻：${run.serverQualityPassed === null ? 'N/A' : run.serverQualityPassed ? 'PASS' : 'FAIL'}（SSIM≥0.97；VMAF≥90，有分數時）`);
  console.log(`    SSIM：${formatMetric(run.ssim)}；VMAF：${formatMetric(run.vmaf, 1)}；attempts：${run.attempts}`);
  console.log(`    實際 codec：${codec.label}（FFprobe ${codec.codecName || 'N/A'}${encoder}）`);
  if (run.semantic) {
    console.log(`    ModelArts：${run.semantic.scenarioLabel || run.semantic.label || 'N/A'}；信心 ${formatPercent(run.semantic.confidence)}；幀一致度 ${formatPercent(run.semantic.frameAgreement)}`);
  }
  console.log(`    最終 bitrate：${formatBitrate(run.finalBitrateKbps)}（${run.finalBitrateBasis}；碼率預算 ${formatBitrate(run.configuredVideoBitrateKbps)}）`);
  console.log(`    推薦理由：${[run.scenarioLabel ? `內容畫像 ${run.scenarioLabel}` : null, contentReason, run.codecReason, run.refinementReason].filter(Boolean).join('；') || 'N/A'}`);
  console.log(`    輸出影片：${run.outputPath}`);
}

function createSummary({ options, health, ffmpegVersion, runId, outputMode }) {
  return {
    schemaVersion: '1.0',
    runId,
    generatedAt: new Date().toISOString(),
    completedAt: null,
    status: 'running',
    syntheticDemo: true,
    synthetic: true,
    disclaimer: '全部素材均為 FFmpeg lavfi 生成的 synthetic demo，並非真實用戶素材；結果不可冒充真實用戶測試。',
    mediaProvenance: 'Locally generated synthetic media; visible synthetic labels and MP4 metadata are embedded in every source clip.',
    baseUrl: options.baseUrl,
    outputMode,
    request: {
      goal: 'target',
      targetSizeMb,
      targetSizeBytes,
      codecProfiles: profiles,
      codec: 'auto',
      resolution: 'original',
      strategy: options.strategy,
      uploadEncoding: 'raw video Blob with x-file-name (current SmartPress API contract)'
    },
    limits: {
      jobTimeoutMs: options.jobTimeoutMs,
      pollIntervalMs,
      healthTimeoutMs
    },
    environment: {
      node: process.version,
      ffmpeg: ffmpegVersion,
      platform: `${os.platform()} ${os.arch()}`
    },
    server: safeServerSummary(health),
    sourceGeneration: {
      generator: 'FFmpeg lavfi',
      encoder: 'libx264',
      targetVideoBitrateKbps: sourceVideoBitrateKbps,
      durationSeconds: sourceDurationSeconds,
      width: sourceWidth,
      height: sourceHeight,
      frameRate: sourceFrameRate,
      minimumOriginalBytes: targetSizeBytes + 1
    },
    materials: demoMaterials.map((material) => ({
      id: material.id,
      label: material.label,
      description: material.description,
      synthetic: true,
      status: 'pending',
      source: null,
      runs: profiles.map((profile) => ({
        materialId: material.id,
        material: material.label,
        profile,
        synthetic: true,
        goal: 'target',
        strategy: options.strategy,
        targetSizeMb,
        status: 'pending',
        outputRetained: false,
        outputPath: null
      }))
    })),
    totals: {
      plannedJobs: demoMaterials.length * profiles.length,
      completedJobs: 0,
      failedJobs: 0,
      targetsPassed: 0,
      qualityPassed: 0,
      allTargetsPassed: false,
      allQualityPassed: false
    }
  };
}

function updateSummaryTotals(summary) {
  const runs = summary.materials.flatMap((material) => material.runs);
  const completedJobs = runs.filter((run) => run.status === 'completed').length;
  const targetsPassed = runs.filter((run) => run.status === 'completed' && run.targetPassed).length;
  const qualityPassed = runs.filter((run) => run.status === 'completed' && run.serverQualityPassed === true).length;
  summary.totals = {
    plannedJobs: runs.length,
    completedJobs,
    failedJobs: runs.filter((run) => run.status === 'failed').length,
    targetsPassed,
    qualityPassed,
    allTargetsPassed: completedJobs === runs.length && targetsPassed === runs.length,
    allQualityPassed: completedJobs === runs.length && qualityPassed === runs.length
  };
  for (const material of summary.materials) {
    material.status = material.runs.every((run) => run.status === 'completed')
      ? 'completed'
      : material.runs.some((run) => run.status === 'failed')
        ? 'failed'
        : material.source
          ? 'ready'
          : 'pending';
  }
}

async function writeSummary(context) {
  if (!context.summaryPath) return;
  updateSummaryTotals(context.summary);
  const temporaryPath = `${context.summaryPath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(context.summary, null, 2)}\n`);
  await rename(temporaryPath, context.summaryPath);
}

async function tryWriteSummary(context) {
  try {
    await writeSummary(context);
  } catch (error) {
    console.error(`警告：無法寫入結果 JSON：${cleanMessage(error.message)}`);
  }
}

function sourceSummary(source) {
  return {
    fileName: source.fileName,
    synthetic: true,
    description: source.description,
    generator: 'FFmpeg lavfi',
    lavfiFilter: source.filter,
    originalBytes: source.size,
    durationSeconds: source.duration,
    width: source.width,
    height: source.height,
    frameRate: source.frameRate,
    originalBitrateBps: source.bitrateBps,
    originalVideoBitrateBps: source.videoBitrateBps,
    videoCodec: source.videoCodec,
    localSourceRetained: false
  };
}

async function cleanupContext(context, options) {
  if (!context.tempDirectory) return;
  try {
    if (options.temp) {
      if (context.summary) {
        for (const material of context.summary.materials) {
          for (const run of material.runs) {
            run.outputRetained = false;
            run.outputPath = null;
          }
        }
      }
      if (options.cleanup) {
        await rm(context.tempDirectory, { recursive: true, force: true });
      } else {
        await Promise.all([
          rm(path.join(context.tempDirectory, 'originals'), { recursive: true, force: true }),
          rm(path.join(context.tempDirectory, 'downloads'), { recursive: true, force: true }),
          rm(path.join(context.tempDirectory, 'videos'), { recursive: true, force: true })
        ]);
      }
    } else {
      await rm(context.tempDirectory, { recursive: true, force: true });
    }
  } catch (error) {
    console.error(`警告：臨時檔清理失敗：${cleanMessage(error.message)}`);
    console.error(`請手動檢查：${context.tempDirectory}`);
  }
}

async function runCli() {
  const options = parseArguments(process.argv.slice(2));
  if (options.help) {
    console.log(usage);
    return null;
  }

  const controller = new AbortController();
  activeRunController = controller;
  let interruption = null;
  const onInterrupt = (signalName) => {
    interruption = signalName;
    const exitCode = signalName === 'SIGINT' ? 130 : 143;
    controller.abort(new DemoError(`收到 ${signalName}，演示已停止；正在取消 job 及清理臨時檔。`, { kind: 'interrupted', exitCode }));
  };
  const onSigint = () => onInterrupt('SIGINT');
  const onSigterm = () => onInterrupt('SIGTERM');
  process.once('SIGINT', onSigint);
  process.once('SIGTERM', onSigterm);

  const context = {
    options,
    controller,
    tempDirectory: null,
    resultsDirectory: null,
    videoDirectory: null,
    summaryPath: null,
    summary: null,
    activeJobs: new Map()
  };

  try {
    const health = await checkHealth(options.baseUrl, controller.signal);
    console.log(`SmartPress 服務已就緒：${health.service || 'smartpress'} ${health.version || ''}（${options.baseUrl}）`);
    if (health.codec?.available?.h264 === false) {
      throw new DemoError('伺服器 FFmpeg 未提供 H.264／libx264，無法演示 compatibility profile。');
    }
    if (options.strategy !== 'features' && health.modelArts?.configured !== true) {
      throw new DemoError(`已選擇 ${options.strategy}，但伺服器 ModelArts 尚未設定；請改用 --strategy=features 或先完成 ModelArts 設定。`);
    }
    if (health.codec?.available?.h265 === false) {
      console.log('注意：伺服器未提供 H.265；storage profile 可能按 server 規則退回 H.264，摘要會列印實際 codec。');
    }

    const ffmpegVersion = await preflightFFmpeg(controller.signal);
    context.tempDirectory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-demo-'));
    await mkdir(path.join(context.tempDirectory, 'originals'), { recursive: true });
    await mkdir(path.join(context.tempDirectory, 'downloads'), { recursive: true });

    const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
    if (options.temp) {
      context.resultsDirectory = context.tempDirectory;
    } else {
      const outputRoot = options.outputDirectory
        ? path.resolve(options.outputDirectory)
        : path.join(rootDirectory, 'data', 'demo-results');
      await mkdir(outputRoot, { recursive: true });
      context.resultsDirectory = path.join(outputRoot, runId);
      await mkdir(context.resultsDirectory, { recursive: true });
    }
    context.videoDirectory = path.join(context.resultsDirectory, 'videos');
    await mkdir(context.videoDirectory, { recursive: true });
    context.summaryPath = path.join(context.resultsDirectory, 'summary.json');
    const outputMode = options.temp ? (options.cleanup ? 'temporary-cleaned' : 'temporary-json-only') : 'persistent';
    context.summary = createSummary({ options, health, ffmpegVersion, runId, outputMode });
    await writeSummary(context);

    console.log(`本次全部素材皆為 synthetic demo，並非真實用戶影片。`);
    console.log(`模式：${outputMode}；每個 job 上限 ${Math.round(options.jobTimeoutMs / 1000)} 秒。`);

    let runIndex = 0;
    for (const materialDefinition of demoMaterials) {
      console.log(`\n生成 synthetic demo「${materialDefinition.label}」：6 秒、1280x720、約 ${sourceVideoBitrateKbps} kbps 高畫質原片…`);
      const source = await generateSyntheticVideo(materialDefinition, path.join(context.tempDirectory, 'originals'), {
        signal: controller.signal
      });
      const material = context.summary.materials.find((item) => item.id === source.id);
      material.source = sourceSummary(source);
      material.status = 'ready';
      await writeSummary(context);
      console.log(`  已驗證原片大於 1 MiB：${formatBytes(source.size)}`);

      for (const profile of profiles) {
        runIndex += 1;
        const run = material.runs.find((item) => item.profile === profile);
        Object.assign(run, {
          sourceFileName: source.fileName,
          sourceOriginalBytes: source.size,
          sourceDurationSeconds: source.duration,
          sourceWidth: source.width,
          sourceHeight: source.height,
          sourceBitrateBps: source.bitrateBps
        });
        await executeRun({
          baseUrl: options.baseUrl,
          options,
          tempDirectory: context.tempDirectory,
          videoDirectory: context.videoDirectory,
          activeJobs: context.activeJobs,
          material: source,
          profile,
          run,
          index: runIndex,
          signal: controller.signal
        });
        await writeSummary(context);
        printRunSummary(run);
      }
    }

    throwIfAborted(controller.signal);
    context.summary.status = 'completed';
    updateSummaryTotals(context.summary);
    await writeSummary(context);
    const passed = context.summary.totals.targetsPassed;
    const qualityPassed = context.summary.totals.qualityPassed;
    const completed = context.summary.totals.completedJobs;
    console.log(`\nAPI 演示完成：${completed}/${context.summary.totals.plannedJobs} 個 job 完成，1 MiB 上限通過 ${passed}/${completed}，畫質門檻通過 ${qualityPassed}/${completed}。`);
    if (!context.summary.totals.allTargetsPassed) {
      console.log('注意：有 completed job 未通過 1 MiB 上限；這不是 API 失敗，答辯時應據實顯示 target passed=false。');
    }
    if (!context.summary.totals.allQualityPassed) {
      console.log('注意：大小達標唔等於畫質達標；有 completed job 未通過 SSIM／VMAF 門檻，答辯時應分開報告。');
    }
    return {
      summary: context.summary,
      summaryPath: context.summaryPath,
      cleaned: options.temp && options.cleanup
    };
  } catch (error) {
    await cancelAll(options.baseUrl, context.activeJobs);
    if (context.summary) {
      context.summary.status = interruption ? 'interrupted' : 'failed';
      context.summary.error = cleanMessage(error.message);
      context.summary.completedAt = new Date().toISOString();
      await tryWriteSummary(context);
    }
    if (error instanceof DemoError) throw error;
    throw new DemoError(cleanMessage(error.message));
  } finally {
    if (context.summary) {
      context.summary.completedAt ||= new Date().toISOString();
      updateSummaryTotals(context.summary);
      if (options.temp) {
        for (const material of context.summary.materials) {
          for (const run of material.runs) {
            run.outputRetained = false;
            run.outputPath = null;
          }
        }
      }
      await tryWriteSummary(context);
    }
    await cleanupContext(context, options);
    process.removeListener('SIGINT', onSigint);
    process.removeListener('SIGTERM', onSigterm);
    activeRunController = null;
  }
}

const isMainModule = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  runCli().then((outcome) => {
    if (!outcome) return;
    if (outcome.cleaned) {
      console.log('\n--temp --cleanup：所有臨時檔（包括 JSON 同影片）已清理。');
    } else {
      console.log(`\n結果 JSON：${outcome.summaryPath}`);
      if (outcome.summary.outputMode === 'temporary-json-only') {
        console.log('--temp 模式只保留 JSON；原始片、下載暫存及輸出影片已清理。');
      } else {
        console.log(`輸出影片目錄：${path.join(path.dirname(outcome.summaryPath), 'videos')}`);
      }
    }
  }).catch((error) => {
    if (error instanceof UsageError) {
      console.error(`參數錯誤：${error.message}\n\n${usage}`);
    } else {
      console.error(`\n演示失敗：${cleanMessage(error.message)}`);
    }
    process.exitCode = error.exitCode || 1;
  });
}

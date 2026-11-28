import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const root = process.cwd();
const args = process.argv.slice(2);
const refresh = args.includes('--refresh');
const onlyArgument = args.find((argument) => argument.startsWith('--only='));
const only = onlyArgument?.slice('--only='.length) || null;
const manifestPath = path.resolve(root, args.find((argument) => argument.startsWith('--manifest='))?.slice('--manifest='.length) || 'data/benchmark/holdout-manifest.json');
const reportPath = path.resolve(root, 'data/benchmark/holdout-source-report.json');
const clipsDirectory = path.join(root, 'data/benchmark/holdout/clips');
const allowedCategories = new Set(['nature/detail', 'city/traffic', 'people/talking-head', 'sports/high-motion', 'night/low-light', 'water/crowds', 'text/screens']);
const allowedProviders = new Set(['wikimedia-commons', 'nasa', 'internet-archive', 'blender']);
const blockedHosts = new Set(['coverr.co', 'cdn.coverr.co']);

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

async function probe(file) {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration,size:stream=codec_type,width,height,r_frame_rate',
    '-of', 'json',
    file
  ], { maxBuffer: 2 * 1024 * 1024 });
  const data = JSON.parse(stdout);
  const video = data.streams?.find((stream) => stream.codec_type === 'video');
  const audio = data.streams?.find((stream) => stream.codec_type === 'audio');
  if (!video) throw new Error('來源找不到影片串流。');
  return {
    duration: Number(data.format?.duration) || 0,
    size: Number(data.format?.size) || 0,
    width: video.width,
    height: video.height,
    frameRate: Number.parseFloat(video.r_frame_rate) || 0,
    hasAudio: Boolean(audio)
  };
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function download(url, maximumBytes = 512 * 1024 * 1024) {
  const maximumAttempts = 3;
  for (let attempt = 1; attempt <= maximumAttempts; attempt += 1) {
    const response = await fetch(url, {
      headers: { 'user-agent': 'SmartPress-Holdout-Preparation/1.0' },
      signal: AbortSignal.timeout(180000)
    });
    if (response.status === 429 && attempt < maximumAttempts) {
      const retryAfterSeconds = Number(response.headers.get('retry-after') || 0);
      const delayMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
        ? Math.min(900_000, retryAfterSeconds * 1000)
        : Math.min(60_000, 5_000 * 2 ** (attempt - 1));
      await response.body?.cancel();
      console.log(`  HTTP 429；依 Retry-After 等候 ${Math.round(delayMs / 1000)} 秒後重試。`);
      await wait(delayMs);
      continue;
    }
    if (!response.ok) throw new Error(`下載失敗：HTTP ${response.status}`);
    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > maximumBytes) throw new Error(`下載檔案超過 ${maximumBytes / 1024 / 1024} MB 上限。`);
    const chunks = [];
    let totalBytes = 0;
    for await (const chunk of response.body) {
      totalBytes += chunk.length;
      if (totalBytes > maximumBytes) throw new Error(`下載檔案超過 ${maximumBytes / 1024 / 1024} MB 上限。`);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  throw new Error('下載重試次數已用完。');
}

function validateItem(item) {
  if (!/^[a-z0-9][a-z0-9_-]{2,80}$/.test(item.sourceClipId || '')) throw new Error(`sourceClipId 不合法：${item.sourceClipId}`);
  if (!item.attribution) throw new Error(`缺少署名資料：${item.sourceClipId}`);
  if (!allowedCategories.has(item.category)) throw new Error(`category 不合法：${item.category}`);
  if ((item.split || 'holdout') !== 'holdout') throw new Error(`非 holdout 素材不可進入此語料：${item.sourceClipId}`);
  const sourceHost = new URL(item.source).hostname;
  const downloadHost = new URL(item.downloadUrl).hostname;
  if (!allowedProviders.has(item.sourceProvider)) throw new Error(`未批准嘅來源提供者：${item.sourceProvider}`);
  if (blockedHosts.has(sourceHost) || blockedHosts.has(downloadHost)) throw new Error(`Coverr 內容不可用於 AI 評估資料集：${item.sourceClipId}`);
  if (item.evaluationAllowed !== true || item.redistributionOfDerivedClipsAllowed !== true || !item.licenseEvidence || !item.licenseUrl) {
    throw new Error(`評測／衍生片段授權證據不足：${item.sourceClipId}`);
  }
  if (!/CC0|Public Domain|public-domain|PD-USGov|CC BY|NASA/i.test(item.license || '') || /non.commercial|no.derivatives|evaluation.*prohibit|prohibit.*evaluation|all rights reserved|personal use only/i.test(`${item.license} ${item.licenseEvidence}`)) {
    throw new Error(`授權不符合開放評測語料要求：${item.sourceClipId}`);
  }
}

async function prepareItem(item) {
  validateItem(item);
  const output = path.join(clipsDirectory, `${item.sourceClipId}.mp4`);
  if (!refresh) {
    try {
      const existing = await probe(output);
      const file = await stat(output);
      const requestedDuration = Number(item.durationSeconds) || 8;
      if (existing.width !== 960 || existing.height !== 540 || Math.abs(existing.frameRate - 30) > 0.1) {
        throw new Error(`重用嘅標準化輸出格式不符：${item.sourceClipId}`);
      }
      if (existing.duration < 2 || Math.abs(existing.duration - requestedDuration) > 0.75) {
        throw new Error(`重用嘅標準化輸出片長不符：${item.sourceClipId}`);
      }
      return {
        sourceClipId: item.sourceClipId,
        input: path.relative(root, output),
        sourceProvider: item.sourceProvider,
        sourcePage: item.source,
        license: item.license,
        licenseUrl: item.licenseUrl,
        licenseEvidence: item.licenseEvidence,
        attribution: item.attribution || null,
        split: item.split || 'holdout',
        transformation: item.transformation || null,
        reusedExisting: true,
        sourceUrl: item.downloadUrl,
        sourceSha256: null,
        source: null,
        output: existing,
        outputBytes: file.size,
        outputSha256: sha256(await readFile(output))
      };
    } catch {
      // Missing or invalid output is rebuilt from the recorded source URL.
    }
  }

  const directory = await mkdtemp(path.join(os.tmpdir(), 'smartpress-holdout-source-'));
  try {
    const sourceFile = path.join(directory, 'source.mp4');
    const sourceBytes = await download(item.downloadUrl);
    if (sourceBytes.length < 1024) throw new Error('下載檔案過小，可能不是有效影片。');
    await writeFile(sourceFile, sourceBytes);
    const sourceProbe = await probe(sourceFile);
    if (sourceProbe.duration < 2) throw new Error(`來源片長不足：${sourceProbe.duration}s`);
    const requestedDuration = Number(item.durationSeconds) || 8;
    const startSeconds = Math.max(0, Math.min(Number(item.startSeconds) || 0, Math.max(0, sourceProbe.duration - requestedDuration)));
    const durationSeconds = Math.min(requestedDuration, sourceProbe.duration - startSeconds);
    if (durationSeconds < 2) throw new Error('可用片段短於 2 秒。');

    const transformation = item.transformation || {
      startSeconds,
      durationSeconds,
      width: 960,
      height: 540,
      frameRate: 30,
      videoCodec: 'libx264',
      crf: 16,
      preset: 'medium',
      pixelFormat: 'yuv420p',
      audioCodec: 'aac',
      audioBitrateKbps: 128,
      fit: 'contain-with-black-padding'
    };
    await execFileAsync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-ss', startSeconds.toFixed(3),
      '-i', sourceFile,
      '-map', '0:v:0',
      '-map', '0:a:0?',
      '-vf', 'scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p',
      '-t', durationSeconds.toFixed(3),
      '-c:v', 'libx264', '-crf', '16', '-preset', 'medium',
      '-c:a', 'aac', '-b:a', '128k',
      '-movflags', '+faststart',
      output
    ], { maxBuffer: 4 * 1024 * 1024, timeout: 180000 });
    const outputProbe = await probe(output);
    if (outputProbe.width !== 960 || outputProbe.height !== 540 || Math.abs(outputProbe.frameRate - 30) > 0.1) {
      throw new Error(`標準化輸出格式不符：${item.sourceClipId}`);
    }
    if (outputProbe.duration < 2 || Math.abs(outputProbe.duration - durationSeconds) > 0.75) {
      throw new Error(`標準化輸出片長不符：${item.sourceClipId}`);
    }
    const outputBytes = await readFile(output);
    return {
      sourceClipId: item.sourceClipId,
      input: path.relative(root, output),
      sourceProvider: item.sourceProvider,
      sourcePage: item.source,
      license: item.license,
      licenseUrl: item.licenseUrl,
      licenseEvidence: item.licenseEvidence,
      attribution: item.attribution || null,
      split: item.split || 'holdout',
      reusedExisting: false,
      sourceUrl: item.downloadUrl,
      sourceSha256: sha256(sourceBytes),
      sourceBytes: sourceBytes.length,
      source: sourceProbe,
      transformation,
      output: outputProbe,
      outputBytes: outputBytes.length,
      outputSha256: sha256(outputBytes)
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const items = only ? manifest.filter((item) => item.sourceClipId === only) : manifest;
if (!items.length) throw new Error(only ? `Manifest 找不到 ${only}` : 'Manifest 沒有素材。');
const ids = items.map((item) => item.sourceClipId);
if (new Set(ids).size !== ids.length) throw new Error('Manifest 有重複 sourceClipId。');
await mkdir(clipsDirectory, { recursive: true });

const records = [];
const failures = [];
let nextIndex = 0;
async function worker() {
  while (nextIndex < items.length) {
    const item = items[nextIndex];
    nextIndex += 1;
    process.stdout.write(`Preparing ${item.sourceClipId}...\n`);
    try {
      records.push(await prepareItem(item));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ sourceClipId: item.sourceClipId, name: item.name, error: message });
      console.error(`  FAILED ${item.sourceClipId}: ${message}`);
    }
  }
}
// Wikimedia's upload frontend rate-limits this shared IP. Sequential downloads
// avoid triggering another 429 while the script honours Retry-After.
await Promise.all(Array.from({ length: 1 }, worker));
records.sort((a, b) => ids.indexOf(a.sourceClipId) - ids.indexOf(b.sourceClipId));
const report = {
  generatedAt: new Date().toISOString(),
  manifest: path.relative(root, manifestPath),
  corpus: 'holdout',
  license: 'Per-clip open licenses verified in the manifest; attribution and license URLs are retained',
  sourceClipCount: records.length,
  failedClipCount: failures.length,
  providers: [...new Set(records.map((record) => record.sourceProvider))],
  records,
  failures
};
await mkdir(path.dirname(reportPath), { recursive: true });
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
const recordsById = new Map(records.map((record) => [record.sourceClipId, record]));
const preparedManifest = manifest.map((item) => {
  const record = recordsById.get(item.sourceClipId);
  return record
    ? {
        ...item,
        input: record.input,
        ...(record.transformation ? { transformation: record.transformation } : {}),
        ...(record.outputSha256 ? { outputSha256: record.outputSha256 } : {}),
        preparedAt: report.generatedAt
      }
    : item;
});
await writeFile(manifestPath, `${JSON.stringify(preparedManifest, null, 2)}\n`);
console.log(`Prepared ${records.length} holdout clips; ${failures.length} failed.`);
console.log(`Manifest: ${path.relative(root, manifestPath)}`);
console.log(`Source report: ${path.relative(root, reportPath)}`);
if (failures.length) process.exitCode = 1;

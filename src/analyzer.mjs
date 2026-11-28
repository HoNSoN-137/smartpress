import { spawn } from 'node:child_process';

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'bmp', 'tif', 'tiff']);
const VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v']);
const LONG_VIDEO_THRESHOLD_SECONDS = 90;
const LONG_VIDEO_SAMPLE_COUNT = 12;

export function mediaKind(filename) {
  const extension = filename.split('.').pop()?.toLowerCase();
  if (IMAGE_EXTENSIONS.has(extension)) return 'image';
  if (VIDEO_EXTENSIONS.has(extension)) return 'video';
  return null;
}

let encoderCache;

export function detectEncoders(ffmpegPath = 'ffmpeg') {
  if (encoderCache) return encoderCache;
  encoderCache = new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, ['-hide_banner', '-encoders'], { stdio: ['ignore', 'pipe', 'ignore'] });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk.toString('utf8'); });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error('無法偵測 FFmpeg 編碼器。'));
        return;
      }
      const encoders = new Set();
      for (const line of output.split('\n')) {
        const match = line.match(/^\s*[A-Z.]{6}\s+(\S+)/);
        if (match) encoders.add(match[1]);
      }
      resolve(encoders);
    });
  });
  return encoderCache;
}

function run(command, args, { collect = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout = [];
    const stderr = [];
    child.stdout.on('data', (chunk) => {
      if (collect) stdout.push(chunk);
    });
    child.stderr.on('data', (chunk) => stderr.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      const result = {
        code,
        stdout: collect ? Buffer.concat(stdout) : undefined,
        stderr: Buffer.concat(stderr).toString('utf8')
      };
      if (code === 0) resolve(result);
      else reject(new Error(result.stderr.trim() || `${command} exited with code ${code}`));
    });
  });
}

export async function probeMedia(file, ffprobePath = 'ffprobe') {
  const result = await run(ffprobePath, [
    '-v', 'error',
    '-show_entries', 'format=duration,size,bit_rate:stream=index,codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,bit_rate',
    '-of', 'json',
    file
  ], { collect: true });

  const metadata = JSON.parse(result.stdout.toString('utf8'));
  const video = metadata.streams?.find((stream) => stream.codec_type === 'video');
  const audio = metadata.streams?.find((stream) => stream.codec_type === 'audio');
  if (!video) throw new Error('檔案入面找不到可支援嘅影片或圖片串流。');

  const frameRate = Number.parseFloat(video.avg_frame_rate || video.r_frame_rate) || 0;
  return {
    duration: Number.parseFloat(metadata.format?.duration) || 0,
    size: Number(metadata.format?.size) || 0,
    bitrate: Number(metadata.format?.bit_rate) || 0,
    width: video.width,
    height: video.height,
    frameRate,
    videoCodec: video.codec_name,
    audioCodec: audio?.codec_name || null,
    hasAudio: Boolean(audio)
  };
}

function scaledHeight(width, height) {
  const scaled = Math.max(2, Math.round((height * 320) / width / 2) * 2);
  return Math.min(scaled, 320);
}

async function decodeGrayFrames(file, kind, metadata, ffmpegPath = 'ffmpeg') {
  const height = scaledHeight(metadata.width, metadata.height);
  const sampleRate = Math.min(12, Math.max(1, 12 / Math.max(metadata.duration, 1)));
  const filters = kind === 'video'
    ? `fps=${sampleRate},scale=320:${height},format=gray`
    : `scale=320:${height},format=gray`;
  const frameCount = kind === 'video' ? 12 : 1;
  const result = await run(ffmpegPath, [
    '-v', 'error',
    '-i', file,
    '-vf', filters,
    '-frames:v', String(frameCount),
    '-f', 'rawvideo',
    '-pix_fmt', 'gray',
    'pipe:1'
  ], { collect: true });

  const frameSize = 320 * height;
  const count = Math.floor(result.stdout.length / frameSize);
  if (!count) throw new Error('未能抽取媒體樣本。');
  return {
    width: 320,
    height,
    frames: Array.from({ length: count }, (_, index) => result.stdout.subarray(index * frameSize, (index + 1) * frameSize))
  };
}

async function decodeLongVideoFrames(file, metadata, ffmpegPath) {
  const height = scaledHeight(metadata.width, metadata.height);
  const frameSize = 320 * height;
  const sampleIntervalSeconds = metadata.duration / LONG_VIDEO_SAMPLE_COUNT;
  // Sample the middle of each equal-sized time window so the final point is close to the end.
  const timestamps = Array.from(
    { length: LONG_VIDEO_SAMPLE_COUNT },
    (_, index) => (index + 0.5) * sampleIntervalSeconds
  );
  const frames = [];

  for (const timestampSeconds of timestamps) {
    let result;
    try {
      result = await run(ffmpegPath, [
        '-v', 'error',
        '-ss', timestampSeconds.toFixed(3),
        '-i', file,
        '-map', '0:v:0',
        '-vf', `scale=320:${height},format=gray`,
        '-frames:v', '1',
        '-f', 'rawvideo',
        '-pix_fmt', 'gray',
        'pipe:1'
      ], { collect: true });
    } catch (error) {
      throw new Error(`長影片於 ${timestampSeconds.toFixed(3)} 秒抽幀失敗：${error.message}`, { cause: error });
    }

    if (result.stdout.length !== frameSize) {
      throw new Error(
        `長影片於 ${timestampSeconds.toFixed(3)} 秒抽幀失敗：預期 ${frameSize} 位元組，實際收到 ${result.stdout.length}。`
      );
    }
    frames.push(result.stdout);
  }

  return {
    width: 320,
    height,
    frames,
    timestamps,
    samplingStrategy: 'uniform-adaptive',
    sampleIntervalSeconds,
    sampledDurationSeconds: metadata.duration
  };
}

function frameFeatures(frame) {
  const histogram = new Array(256).fill(0);
  let sum = 0;
  let sumSquares = 0;
  let dark = 0;
  let bright = 0;

  for (const value of frame) {
    histogram[value] += 1;
    sum += value;
    sumSquares += value * value;
    if (value < 32) dark += 1;
    if (value > 224) bright += 1;
  }

  const mean = sum / frame.length;
  const variance = Math.max(0, sumSquares / frame.length - mean * mean);
  const std = Math.sqrt(variance);
  let entropy = 0;
  for (const count of histogram) {
    if (!count) continue;
    const probability = count / frame.length;
    entropy -= probability * Math.log2(probability);
  }

  let gradientSum = 0;
  let strongEdges = 0;
  let flatPixels = 0;
  let flatDifferenceSum = 0;
  let flatDifferenceCount = 0;
  const width = 320;
  const height = frame.length / width;

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x;
      const horizontal = Math.abs(frame[index + 1] - frame[index - 1]);
      const vertical = Math.abs(frame[index + width] - frame[index - width]);
      const gradient = Math.max(horizontal, vertical);
      gradientSum += gradient;
      if (gradient > 28) strongEdges += 1;
      if (gradient < 5) {
        flatPixels += 1;
        flatDifferenceSum += Math.abs(frame[index + 1] - frame[index]);
        flatDifferenceCount += 1;
      }
    }
  }

  const pixelCount = Math.max(1, (width - 2) * (height - 2));
  return {
    brightness: mean / 255,
    contrast: std / 255,
    entropy: entropy / 8,
    darkRatio: dark / frame.length,
    brightRatio: bright / frame.length,
    edgeStrength: gradientSum / pixelCount / 255,
    edgeRatio: strongEdges / pixelCount,
    flatRatio: flatPixels / pixelCount,
    noise: flatDifferenceCount ? flatDifferenceSum / flatDifferenceCount / 255 : 0
  };
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function averagedFrameFeatures(frames) {
  return {
    brightness: average(frames.map((frame) => frame.brightness)),
    contrast: average(frames.map((frame) => frame.contrast)),
    entropy: average(frames.map((frame) => frame.entropy)),
    darkRatio: average(frames.map((frame) => frame.darkRatio)),
    brightRatio: average(frames.map((frame) => frame.brightRatio)),
    edgeStrength: average(frames.map((frame) => frame.edgeStrength)),
    edgeRatio: average(frames.map((frame) => frame.edgeRatio)),
    flatRatio: average(frames.map((frame) => frame.flatRatio)),
    noise: average(frames.map((frame) => frame.noise))
  };
}

function buildSegments(frames, frameFeatures, differences, intervalSeconds, duration, timestamps = null) {
  const boundaries = [0];
  for (let index = 1; index < frames.length; index += 1) {
    if (differences[index - 1] > 0.28) boundaries.push(index);
  }
  boundaries.push(frames.length);

  return boundaries.slice(0, -1).map((start, index) => {
    const end = boundaries[index + 1];
    const localFeatures = averagedFrameFeatures(frameFeatures.slice(start, end));
    const localDifferences = differences.slice(start, Math.max(start, end - 1));
    const motion = average(localDifferences);
    const textRisk = Math.min(1, localFeatures.edgeRatio * 1.8 + localFeatures.contrast * 0.45);
    return {
      startSeconds: Number(((timestamps?.[start] ?? start * intervalSeconds)).toFixed(3)),
      endSeconds: Number((Math.min(duration || end * intervalSeconds, timestamps?.[end] ?? end * intervalSeconds)).toFixed(3)),
      frameCount: end - start,
      features: {
        motion,
        sceneCutRatio: localDifferences.length ? localDifferences.filter((value) => value > 0.28).length / localDifferences.length : 0,
        complexity: localFeatures.edgeStrength,
        edgeRatio: localFeatures.edgeRatio,
        textRisk,
        darkRatio: localFeatures.darkRatio,
        noise: localFeatures.noise,
        contrast: localFeatures.contrast,
        entropy: localFeatures.entropy
      }
    };
  });
}

export async function extractInferenceFrames(file, kind, metadata, options = {}) {
  const ffmpegPath = options.ffmpegPath || 'ffmpeg';
  const isLongVideo = kind === 'video' && metadata.duration > LONG_VIDEO_THRESHOLD_SECONDS;
  const defaultCount = isLongVideo ? 6 : 3;
  const maximumCount = isLongVideo ? 6 : 3;
  const requestedCount = Math.max(1, Math.min(maximumCount, Number(options.sampleCount) || defaultCount));
  const count = kind === 'video' && metadata.duration >= 0.75 ? requestedCount : 1;
  const timestamps = kind === 'video'
    ? Array.from({ length: count }, (_, index) => metadata.duration * (index + 1) / (count + 1))
    : [0];
  const frames = [];

  for (const timestampSeconds of timestamps) {
    const result = await run(ffmpegPath, [
      '-v', 'error',
      ...(kind === 'video' ? ['-ss', timestampSeconds.toFixed(3)] : []),
      '-i', file,
      '-map', '0:v:0',
      '-vf', "scale='min(512,iw)':-2",
      '-frames:v', '1',
      '-q:v', '3',
      '-f', 'image2pipe',
      '-c:v', 'mjpeg',
      'pipe:1'
    ], { collect: true });
    if (result.stdout.length < 2) throw new Error('未能抽取 AI 推論幀。');
    frames.push({ timestampSeconds, buffer: result.stdout });
  }
  return frames;
}

export async function analyzeMedia(file, kind, options = {}) {
  const ffmpegPath = options.ffmpegPath || 'ffmpeg';
  const ffprobePath = options.ffprobePath || 'ffprobe';
  const metadata = await probeMedia(file, ffprobePath);
  const isLongVideo = kind === 'video' && metadata.duration > LONG_VIDEO_THRESHOLD_SECONDS;
  const sampled = isLongVideo
    ? await decodeLongVideoFrames(file, metadata, ffmpegPath)
    : await decodeGrayFrames(file, kind, metadata, ffmpegPath);
  const frames = sampled.frames.map(frameFeatures);

  let motion = 0;
  let sceneCuts = 0;
  const differences = [];
  for (let index = 1; index < sampled.frames.length; index += 1) {
    const previous = sampled.frames[index - 1];
    const current = sampled.frames[index];
    let difference = 0;
    for (let pixel = 0; pixel < current.length; pixel += 1) {
      difference += Math.abs(current[pixel] - previous[pixel]);
    }
    const normalized = difference / current.length / 255;
    differences.push(normalized);
    if (normalized > 0.28) sceneCuts += 1;
  }
  motion = average(differences);

  const frameAverages = averagedFrameFeatures(frames);
  const textRisk = Math.min(1, frameAverages.edgeRatio * 1.8 + frameAverages.contrast * 0.45);
  const sampleIntervalSeconds = sampled.sampleIntervalSeconds ?? (kind === 'video' && sampled.frames.length > 1
    ? metadata.duration / (sampled.frames.length - 1)
    : 0);
  const sampleTimestamps = sampled.timestamps ?? Array.from(
    { length: sampled.frames.length },
    (_, index) => index * sampleIntervalSeconds
  );
  const segments = buildSegments(
    sampled.frames,
    frames,
    differences,
    sampleIntervalSeconds,
    metadata.duration,
    isLongVideo ? sampleTimestamps : null
  );

  return {
    metadata,
    sampleCount: sampled.frames.length,
    sampleTimestamps,
    samplingStrategy: sampled.samplingStrategy ?? (kind === 'video' ? 'batch-adaptive' : 'single-frame'),
    sampledDurationSeconds: sampled.sampledDurationSeconds ?? (kind === 'video' ? metadata.duration : 0),
    sampleIntervalSeconds,
    segmentCount: segments.length,
    segments,
    features: {
      motion,
      sceneCutRatio: differences.length ? sceneCuts / differences.length : 0,
      complexity: frameAverages.edgeStrength,
      edgeRatio: frameAverages.edgeRatio,
      textRisk,
      darkRatio: frameAverages.darkRatio,
      noise: frameAverages.noise,
      contrast: frameAverages.contrast,
      entropy: frameAverages.entropy
    }
  };
}

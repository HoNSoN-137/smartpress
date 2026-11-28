import https from 'node:https';
import {
  buildLabelPriorSemantics,
  normalizeStructuredSemantics,
  SEMANTIC_LABELS
} from './semantic-schema.mjs';
import { inferMediaWithSemanticProvider } from './semantic-provider.mjs';

const LABEL_ALIASES = {
  text: 'text_screen',
  screen: 'text_screen',
  text_screens: 'text_screen',
  people: 'portrait',
  talking_head: 'portrait',
  people_talking_head: 'portrait',
  nature: 'nature_detail',
  sports: 'high_motion',
  sports_high_motion: 'high_motion',
  night: 'low_light',
  night_low_light: 'low_light',
  city: 'city_motion',
  city_traffic: 'city_motion',
  crowds: 'crowd_motion',
  water_crowds: 'crowd_motion'
};

function normalizeLabel(value) {
  const normalized = String(value || '').trim().toLowerCase().replace(/[\s/-]+/g, '_');
  return LABEL_ALIASES[normalized] || normalized;
}

function normalizeScore(value) {
  const score = Number(value);
  if (!Number.isFinite(score)) return null;
  return score > 1 && score <= 100 ? score / 100 : clamp(score, 0, 1);
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function normalizeModelArtsPrediction(payload) {
  const response = payload?.data?.resp_data?.[0] || payload?.prediction || payload;
  const predictedLabel = normalizeLabel(response?.predicted_label || response?.label || response?.class);
  const rawScores = response?.scores || response?.class_scores || [];
  const scores = new Map();

  if (Array.isArray(rawScores)) {
    for (const item of rawScores) {
      if (Array.isArray(item)) {
        const label = normalizeLabel(item[0]);
        const score = normalizeScore(item[1]);
        if (SEMANTIC_LABELS[label] && score !== null) scores.set(label, score);
      } else if (item && typeof item === 'object') {
        const label = normalizeLabel(item.label || item.class || item.name);
        const score = normalizeScore(item.score ?? item.confidence);
        if (SEMANTIC_LABELS[label] && score !== null) scores.set(label, score);
      }
    }
  } else if (rawScores && typeof rawScores === 'object') {
    for (const [rawLabel, rawScore] of Object.entries(rawScores)) {
      const label = normalizeLabel(rawLabel);
      const score = normalizeScore(rawScore);
      if (SEMANTIC_LABELS[label] && score !== null) scores.set(label, score);
    }
  }

  if (!scores.size) throw new Error('ModelArts 回應未包含支援嘅語意分數。');
  const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const label = SEMANTIC_LABELS[predictedLabel] ? predictedLabel : sorted[0][0];
  const confidence = scores.get(label) ?? sorted[0][1];
  const structuredPayload = response.semanticProfile || response;
  const hasStructuredSemantics = response.attributes !== undefined || response.risks !== undefined || response.evidence !== undefined || response.semanticProfile !== undefined;
  const semanticProfile = hasStructuredSemantics
    ? normalizeStructuredSemantics(structuredPayload, { label, confidence, provider: 'huawei-modelarts', strict: true })
    : buildLabelPriorSemantics({ label, confidence }, { provider: 'huawei-modelarts' });
  return {
    label,
    confidence,
    scores: sorted.map(([scoreLabel, score]) => ({ label: scoreLabel, score })),
    semanticProfile
  };
}

function requestSignal(signal, timeoutMs) {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function prepareInsecureRequestBody(url, init) {
  const headers = Object.fromEntries(new Headers(init.headers).entries());
  let payload = null;
  if (init.body instanceof FormData) {
    const request = new Request(url, { method: init.method || 'POST', headers, body: init.body });
    payload = Buffer.from(await request.arrayBuffer());
    headers['content-type'] = request.headers.get('content-type');
  } else if (Buffer.isBuffer(init.body)) {
    payload = init.body;
  } else if (typeof init.body === 'string') {
    payload = Buffer.from(init.body);
  } else if (init.body != null) {
    const request = new Request(url, { method: init.method || 'POST', headers, body: init.body });
    payload = Buffer.from(await request.arrayBuffer());
    headers['content-type'] = request.headers.get('content-type');
  }
  if (payload) headers['content-length'] = String(payload.length);
  return { headers, payload };
}

function insecureHttpsRequest(url, { method, headers, payload, signal }) {
  return new Promise((resolve, reject) => {
    const request = https.request(url, { method, headers, rejectUnauthorized: false }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => {
        const status = response.statusCode || 500;
        const responseHeaders = Object.fromEntries(
          Object.entries(response.headers)
            .filter(([, value]) => value !== undefined)
            .map(([key, value]) => [key, Array.isArray(value) ? value.join(', ') : value])
        );
        const body = [204, 205, 304].includes(status) ? null : Buffer.concat(chunks);
        resolve(new Response(body, { status, statusText: response.statusMessage || '', headers: responseHeaders }));
      });
    });
    request.on('error', reject);
    const abort = () => request.destroy(new Error('CANCELLED'));
    if (signal?.aborted) {
      reject(new Error('CANCELLED'));
      request.destroy();
      return;
    }
    signal?.addEventListener('abort', abort, { once: true });
    request.on('close', () => signal?.removeEventListener('abort', abort));
    request.end(payload);
  });
}

async function fetchWithInsecureTls(input, init = {}) {
  let url = new URL(typeof input === 'string' ? input : input.url);
  if (url.protocol !== 'https:') return fetch(input, init);
  let method = String(init.method || 'GET').toUpperCase();
  let body = init.body;
  let headers = init.headers;
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    const prepared = await prepareInsecureRequestBody(url, { ...init, method, body, headers });
    const response = await insecureHttpsRequest(url, { ...prepared, method, signal: init.signal });
    const location = response.headers.get('location');
    if (location && [301, 302, 303, 307, 308].includes(response.status) && redirects < 5) {
      const nextUrl = new URL(location, url);
      if (nextUrl.protocol !== 'https:') throw new Error('ModelArts 重新導向至非 HTTPS 位址。');
      if (response.status === 303 || ([301, 302].includes(response.status) && method === 'POST')) {
        method = 'GET';
        body = undefined;
        headers = undefined;
      }
      url = nextUrl;
      continue;
    }
    return response;
  }
  throw new Error('ModelArts 重新導向次數過多。');
}

export class ModelArtsClient {
  constructor({
    endpoint,
    token,
    apiKey,
    authType = apiKey ? 'api-key' : 'token',
    field = 'images',
    timeoutMs = 35000,
    allowInsecureTls = false,
    fetchImpl
  } = {}) {
    if (!endpoint) throw new Error('缺少 MODELARTS_ENDPOINT。');
    const normalizedAuthType = String(authType).trim().toLowerCase();
    if (!['token', 'api-key'].includes(normalizedAuthType)) throw new Error('不支援嘅 ModelArts 認證方式。');
    if (normalizedAuthType === 'api-key' && !apiKey) throw new Error('缺少 MODELARTS_API_KEY。');
    if (normalizedAuthType === 'token' && !token) throw new Error('缺少 MODELARTS_TOKEN。');
    const url = new URL(endpoint);
    const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
    if (url.protocol !== 'https:' && !local) throw new Error('ModelArts endpoint 必須使用 HTTPS。');
    this.endpoint = url.toString();
    this.authType = normalizedAuthType;
    this.token = token || null;
    this.apiKey = apiKey || null;
    this.field = field;
    this.timeoutMs = timeoutMs;
    this.allowInsecureTls = Boolean(allowInsecureTls);
    this.fetchImpl = fetchImpl || (this.allowInsecureTls ? fetchWithInsecureTls : fetch);
  }

  async predict(image, { signal } = {}) {
    if (!Buffer.isBuffer(image) || image.length < 2) throw new Error('ModelArts 輸入影像無效。');
    const body = new FormData();
    body.append(this.field, new Blob([image], { type: 'image/jpeg' }), 'frame.jpg');
    let response;
    try {
      response = await this.fetchImpl(this.endpoint, {
        method: 'POST',
        headers: this.authType === 'api-key'
          ? { Authorization: `Bearer ${this.apiKey}` }
          : { 'X-Auth-Token': this.token },
        body,
        signal: requestSignal(signal, this.timeoutMs)
      });
    } catch (error) {
      if (signal?.aborted) throw new Error('CANCELLED');
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw new Error('ModelArts 推論逾時。');
      const certificateCodes = ['DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'ERR_TLS_CERT_ALTNAME_INVALID', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'];
      if (certificateCodes.includes(error?.cause?.code)) {
        throw new Error('ModelArts TLS 憑證驗證失敗。如使用華為 IP 端點，可於本機 .env 設定 MODELARTS_INSECURE_TLS=1 後重啟（僅建議用於測試）。');
      }
      throw new Error(`ModelArts 連線失敗：${error.message}`);
    }
    if (!response.ok) {
      let detail = '';
      try {
        const errorPayload = JSON.parse(await response.text());
        const redact = (value) => {
          let text = String(value || '');
          if (this.apiKey) text = text.replaceAll(this.apiKey, '[redacted]');
          if (this.token) text = text.replaceAll(this.token, '[redacted]');
          return text;
        };
        if (errorPayload?.error_code) detail += ` ${redact(errorPayload.error_code)}`;
        if (errorPayload?.error_msg) detail += `：${redact(errorPayload.error_msg).slice(0, 300)}`;
      } catch {
        // Non-JSON provider errors retain the HTTP status only.
      }
      throw new Error(`ModelArts 推論失敗（HTTP ${response.status}）${detail}`);
    }
    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new Error('ModelArts 回應並非有效 JSON。');
    }
    return normalizeModelArtsPrediction(payload);
  }
}

export function readModelArtsConfig(env = process.env) {
  const timeoutMs = Number(env.MODELARTS_TIMEOUT_MS || 35000);
  const authType = String(env.MODELARTS_AUTH_TYPE || (env.MODELARTS_API_KEY ? 'api-key' : 'token')).trim().toLowerCase();
  const supportedAuthType = ['token', 'api-key'].includes(authType) ? authType : null;
  const token = env.MODELARTS_TOKEN || '';
  const apiKey = env.MODELARTS_API_KEY || '';
  const credential = supportedAuthType === 'api-key' ? apiKey : token;
  const allowInsecureTls = ['1', 'true', 'yes', 'on'].includes(String(env.MODELARTS_INSECURE_TLS || '').trim().toLowerCase());
  return {
    endpoint: env.MODELARTS_ENDPOINT || '',
    token,
    apiKey,
    authType: supportedAuthType,
    field: env.MODELARTS_INPUT_FIELD || 'images',
    timeoutMs: Number.isFinite(timeoutMs) ? timeoutMs : 35000,
    allowInsecureTls,
    modelId: env.MODELARTS_MODEL_ID || null,
    serviceId: env.MODELARTS_SERVICE_ID || null,
    configured: Boolean(env.MODELARTS_ENDPOINT && supportedAuthType && credential)
  };
}

export async function inferMediaWithModelArts({
  file,
  kind,
  metadata,
  client,
  extractFrames,
  sampleCount,
  modelId = client?.modelId || null,
  serviceId = null,
  signal
}) {
  return inferMediaWithSemanticProvider({
    file,
    kind,
    metadata,
    client,
    providerName: 'huawei-modelarts',
    extractFrames,
    sampleCount: sampleCount ?? (kind === 'video' && metadata.duration > 90 ? 6 : 3),
    modelId,
    serviceId,
    signal
  });
}

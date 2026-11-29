import { EduVlmClient, readEduVlmConfig } from './edu-vlm.mjs';

export const DEFAULT_MAAS_VLM_ENDPOINT = 'https://api.modelarts-maas.com/v2/chat/completions';
export const DEFAULT_MAAS_VLM_MODEL = 'deepseek-v4.1-flash-1017';
export const MAAS_VLM_PROVIDER = 'huawei-modelarts-maas-deepseek';
export const MAAS_VLM_LABEL = 'ModelArts MaaS DeepSeek';

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function boundedNumber(value, fallback, minimum, maximum, round = false) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  const bounded = clamp(numeric, minimum, maximum);
  return round ? Math.round(bounded) : bounded;
}

export function readMaasVlmConfig(env = process.env) {
  const apiKey = env.MAAS_API || '';
  return {
    providerType: 'maas',
    provider: MAAS_VLM_PROVIDER,
    providerLabel: MAAS_VLM_LABEL,
    credentialName: 'MAAS_API',
    apiKey,
    endpoint: env.MAAS_VLM_ENDPOINT || DEFAULT_MAAS_VLM_ENDPOINT,
    model: env.MAAS_VLM_MODEL || DEFAULT_MAAS_VLM_MODEL,
    timeoutMs: boundedNumber(env.MAAS_VLM_TIMEOUT_MS, 45000, 1000, 120000),
    thinking: ['enabled', 'disabled'].includes(env.MAAS_VLM_THINKING) ? env.MAAS_VLM_THINKING : 'disabled',
    maxCompletionTokens: boundedNumber(env.MAAS_VLM_MAX_COMPLETION_TOKENS, 2048, 256, 16384, true),
    triggerConfidence: boundedNumber(env.MAAS_VLM_TRIGGER_CONFIDENCE, 0.55, 0, 1),
    triggerAgreement: boundedNumber(env.MAAS_VLM_TRIGGER_AGREEMENT, 0.67, 0, 1),
    sampleCount: boundedNumber(env.MAAS_VLM_SAMPLE_FRAMES, 3, 1, 6, true),
    configured: Boolean(apiKey)
  };
}

export function readExternalVlmConfig(env = process.env) {
  const maas = readMaasVlmConfig(env);
  if (maas.configured) return maas;
  return {
    ...readEduVlmConfig(env),
    providerType: 'edu',
    provider: 'edu-qwen-vlm',
    providerLabel: 'Edu VLM',
    credentialName: 'EDU_API'
  };
}

export class MaasVlmClient extends EduVlmClient {
  constructor(config = {}) {
    const {
      endpoint = DEFAULT_MAAS_VLM_ENDPOINT,
      model = DEFAULT_MAAS_VLM_MODEL,
      thinking = { type: 'disabled' },
      maxCompletionTokens = 2048,
      ...options
    } = config;
    super({
      ...options,
      endpoint,
      model,
      thinking: typeof thinking === 'string' ? { type: thinking } : thinking,
      maxCompletionTokens,
      provider: MAAS_VLM_PROVIDER,
      providerLabel: MAAS_VLM_LABEL,
      credentialName: 'MAAS_API'
    });
  }
}

export function createExternalVlmClient(config) {
  if (!config?.configured) return null;
  return config.providerType === 'maas' ? new MaasVlmClient(config) : new EduVlmClient(config);
}

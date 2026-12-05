// 对外暴露的错误必须脱敏：FFmpeg / FFprobe 会带出服务器绝对路径、内部文件名、
// 上下文指针与版本串，这些都不该出现在 API 响应里。
const FFMPEG_CONTEXT = /\[[a-z0-9_,. ]+ @ 0x[0-9a-f]+\]\s*/gi;
const ABSOLUTE_PATH = /(?:^|(?<=[\s:(]))(?:\/[^\s:]+)+\/([^/\s:]+)/g;
const BARE_HASH_FILE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.\w+)?/gi;
const HOME_PATH = /\/home\/[^\s:]+|\/root\/[^\s:]+|\/opt\/[^\s:]+/g;

export const GENERIC_FAILURE =
  '处理失败，无法完成本次压缩。请确认素材可正常播放后重试；如持续失败，请更换素材或联系维护者。';

const KNOWN_MESSAGES = [
  [/moov atom not found|Invalid data found when processing input|could not find codec parameters/i,
    '素材已损坏或不是完整的视频文件，请重新导出后再试。'],
  [/No such file or directory/i, '找不到上传的素材文件，请重新上传。'],
  [/Permission denied/i, '服务端无法读取该素材，请联系维护者。'],
  [/文件超过上传上限/, '文件超过上传上限，请压缩后重新上传。'],
  [/不支持的压缩目标|不支持的输出分辨率|压缩目标或分辨率参数不正确/, '压缩目标或分辨率参数不正确。'],
  [/目标大小必须/, '目标文件大小超出允许范围。'],
  [/目标文件太小|无法维持最低影片码率/, '目标大小对这段素材的时长来说太小，连最低影片码率都放不下；请提高目标大小，或先剪短素材再试。'],
  [/服务正忙|队列已满|并发/, '当前任务较多，请稍后再提交。'],
  [/timeout|timed out|ETIMEDOUT/i, '处理超时，请缩短素材或稍后重试。'],
  [/ModelArts/i, '内容语义服务当前不可用，已记录本次失败原因。'],
  [/VLM|Token|401|403/i, '多模态语义服务当前不可用，已记录本次失败原因。']
];

// 把已知的内部错误映射成用户能理解、且不泄漏实现细节的句子。
export function sanitizeErrorMessage(message, { fallback = GENERIC_FAILURE } = {}) {
  const raw = String(message ?? '').trim();
  if (!raw) return fallback;
  if (raw === 'CANCELLED') return null;
  for (const [pattern, safe] of KNOWN_MESSAGES) {
    if (pattern.test(raw)) return safe;
  }
  return fallback;
}

// 供日志与调试使用：剥离路径与地址，但保留可诊断的上下文。
export function redactForLog(message) {
  return String(message ?? '')
    .replace(FFMPEG_CONTEXT, '')
    .replace(HOME_PATH, '<path>')
    .replace(ABSOLUTE_PATH, '<path>/$1')
    .replace(BARE_HASH_FILE, '<file>')
    .trim();
}

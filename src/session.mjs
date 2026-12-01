import { randomUUID } from 'node:crypto';

export const SESSION_COOKIE = 'sp_sid';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

const COOKIE_ATTRIBUTES = 'Path=/; HttpOnly; SameSite=Lax';

/** 从请求头解析 cookie，返回普通对象。 */
export function parseCookies(header = '') {
  const jar = {};
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    let value = part.slice(index + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      /* 保留原值 */
    }
    jar[name] = value;
  }
  return jar;
}

/** 读出请求里的会话标识；没有或格式不合法时返回 null。 */
export function readSessionId(request) {
  const jar = parseCookies(request.headers?.cookie || '');
  const value = jar[SESSION_COOKIE];
  if (!value) return null;
  return /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}

/**
 * 取会话标识；不存在时创建一个并写回 Set-Cookie。
 * 返回值用于后续的归属判断。
 */
export function ensureSession(request, response) {
  const existing = readSessionId(request);
  if (existing) return existing;
  const created = randomUUID();
  const cookie = `${SESSION_COOKIE}=${created}; ${COOKIE_ATTRIBUTES}; Max-Age=${SESSION_TTL_SECONDS}`;
  const previous = response.getHeader?.('Set-Cookie');
  const list = Array.isArray(previous) ? [...previous, cookie] : previous ? [previous, cookie] : [cookie];
  response.setHeader('Set-Cookie', list);
  return created;
}

/** 管理员令牌可选启用；未配置 ADMIN_TOKEN 时一律视为非管理员。 */
export function isAdmin(request, env = process.env) {
  const expected = env.ADMIN_TOKEN;
  if (!expected) return false;
  const supplied = request.headers['x-admin-token'];
  return typeof supplied === 'string' && supplied.length === expected.length && supplied === expected;
}

/** 任务是否属于该会话。 */
export function ownsJob(job, sessionId) {
  if (!job) return false;
  if (!job.ownerSession) return false;
  return job.ownerSession === sessionId;
}

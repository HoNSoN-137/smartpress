/**
 * 边缘防护：识别常见扫描路径、按来源限速、对持续 404 的来源施加临时封禁。
 *
 * Node 进程只监听 127.0.0.1，所有流量经 Nginx 反向代理进入，
 * 因此真实来源取 X-Real-IP（Nginx 用 $remote_addr 覆盖写入，不可伪造），
 * 其次是 X-Forwarded-For 的最后一段（$proxy_add_x_forwarded_for 追加在末尾）。
 */

/** 规范化路径：去掉查询串、折叠重复斜杠、统一小写用于比对。 */
export function normalizePath(pathname = '') {
  let value = String(pathname).split('?')[0].split('#')[0];
  value = value.replace(/\/{2,}/g, '/');
  if (!value.startsWith('/')) value = `/${value}`;
  return value;
}

/** 常见扫描器的探测目标。命中即按不存在处理，不返回任何提示。 */
const SCANNER_PATHS = [
  '/wp-admin', '/wp-login', '/wp-content', '/wp-includes', '/xmlrpc.php',
  '/phpmyadmin', '/pma', '/myadmin', '/adminer',
  '/administrator', '/admin', '/manager', '/console',
  '/cgi-bin', '/vendor/', '/backup', '/backups', '/db', '/database',
  '/config', '/config.json', '/config.yml', '/config.yaml',
  '/package.json', '/package-lock.json', '/composer.json',
  '/server.mjs', '/server.js', '/app.mjs', '/index.php',
  '/src/', '/data/', '/deploy/', '/scripts/', '/test/', '/node_modules/',
  '/.git', '/.svn', '/.hg', '/.ds_store',
  '/actuator', '/solr', '/jenkins', '/.aws', '/.docker',
  '/docker-compose.yml', '/dockerfile', '/makefile'
];

/** 允许保留的点文件路径（ACME 证书签发需要）。 */
const DOTFILE_ALLOWLIST = ['/.well-known/'];

export function isScannerPath(pathname = '') {
  const path = normalizePath(pathname).toLowerCase();

  // 目录穿越一律拒绝
  if (path.includes('..')) return true;

  // 点目录 / 点文件，除了 ACME 校验
  const segments = path.split('/').filter(Boolean);
  const hasDotSegment = segments.some((s) => s.startsWith('.'));
  if (hasDotSegment && !DOTFILE_ALLOWLIST.some((prefix) => path.startsWith(prefix))) {
    return true;
  }

  return SCANNER_PATHS.some((probe) => {
    const bare = probe.endsWith('/') ? probe.slice(0, -1) : probe;
    return path === bare || path.startsWith(bare + '/') || path.startsWith(bare + '.');
  });
}

/**
 * 滑动窗口计数器。
 * 每个键保留一个时间戳数组，超过窗口的自动丢弃。
 */
export function createRateLimiter({ windowMs = 60_000, max = 300, now = () => Date.now() } = {}) {
  const hits = new Map();

  function sweep(nowMs) {
    if (hits.size < 2048) return;
    for (const [key, list] of hits) {
      if (!list.length || nowMs - list[list.length - 1] > windowMs) hits.delete(key);
    }
  }

  return {
    /** 记录一次访问；超出上限返回 false。 */
    take(key) {
      const nowMs = now();
      sweep(nowMs);
      const list = (hits.get(key) || []).filter((t) => nowMs - t < windowMs);
      if (list.length >= max) {
        hits.set(key, list);
        return false;
      }
      list.push(nowMs);
      hits.set(key, list);
      return true;
    },
    /** 剩余配额，便于测试与响应头。 */
    remaining(key) {
      const nowMs = now();
      const list = (hits.get(key) || []).filter((t) => nowMs - t < windowMs);
      return Math.max(0, max - list.length);
    },
    reset() {
      hits.clear();
    }
  };
}

/**
 * 临时封禁：某来源在窗口内触发太多次「不存在」的请求，就暂停它的访问。
 */
export function createPenaltyBox({ threshold = 20, windowMs = 300_000, penaltyMs = 600_000, now = () => Date.now() } = {}) {
  const strikes = new Map();

  return {
    /** 记一次失败命中；返回该来源当前是否被封禁。 */
    strike(key) {
      const nowMs = now();
      const entry = strikes.get(key) || { times: [], blockedUntil: 0 };
      if (entry.blockedUntil > nowMs) {
        strikes.set(key, entry);
        return true;
      }
      entry.times = entry.times.filter((t) => nowMs - t < windowMs);
      entry.times.push(nowMs);
      if (entry.times.length >= threshold) {
        entry.blockedUntil = nowMs + penaltyMs;
        entry.times = [];
      }
      strikes.set(key, entry);
      return entry.blockedUntil > nowMs;
    },
    /** 来源是否仍在封禁期内。未封禁的记录保留，以免清掉累积记分。 */
    isBlocked(key) {
      const entry = strikes.get(key);
      if (!entry) return false;
      if (entry.blockedUntil > 0) {
        if (entry.blockedUntil > now()) return true;
        strikes.delete(key);
        return false;
      }
      return false;
    },
    /** 成功访问可以抵消一次记分，避免正常用户被误伤。 */
    forgive(key) {
      const entry = strikes.get(key);
      if (!entry) return;
      entry.times.shift();
      if (!entry.times.length && entry.blockedUntil <= now()) strikes.delete(key);
    },
    reset() {
      strikes.clear();
    }
  };
}

/** 解析真实来源 IP。 */
export function clientIp(request) {
  const realIp = request.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();

  const forwarded = request.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    const parts = forwarded.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }

  return request.socket?.remoteAddress || 'unknown';
}

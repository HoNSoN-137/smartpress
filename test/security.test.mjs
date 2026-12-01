import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createPenaltyBox,
  createRateLimiter,
  isScannerPath,
  normalizePath
} from '../src/guard.mjs';
import {
  ensureSession,
  isAdmin,
  ownsJob,
  parseCookies,
  readSessionId
} from '../src/session.mjs';

function fakeResponse() {
  const headers = new Map();
  return {
    headers,
    getHeader: (name) => headers.get(name.toLowerCase()),
    setHeader: (name, value) => headers.set(name.toLowerCase(), value)
  };
}

test('cookie 解析容错：缺值、重复分号、编码异常都不抛错', () => {
  assert.deepEqual(parseCookies(''), {});
  assert.deepEqual(parseCookies('a=1;;b=2'), { a: '1', b: '2' });
  assert.equal(parseCookies('x=%E4%B8%AD').x, '中');
  assert.equal(parseCookies('bad=%E4').bad, '%E4');
});

test('会话标识只接受 UUID 形态，丢弃被篡改的值', () => {
  const good = 'a1cef0a6-be10-48ff-abb2-77bf2e7ffed5';
  assert.equal(readSessionId({ headers: { cookie: `sp_sid=${good}` } }), good);
  assert.equal(readSessionId({ headers: { cookie: 'sp_sid=../../etc/passwd' } }), null);
  assert.equal(readSessionId({ headers: {} }), null);
});

test('首次访问下发 cookie，再次访问复用同一会话', () => {
  const response = fakeResponse();
  const first = ensureSession({ headers: {} }, response);
  assert.match(first, /^[0-9a-f-]{36}$/);
  const cookie = String(response.getHeader('set-cookie'));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);

  const second = ensureSession({ headers: { cookie: `sp_sid=${first}` } }, fakeResponse());
  assert.equal(second, first);
});

test('已下发 cookie 的响应不会重复设置 Set-Cookie', () => {
  const response = fakeResponse();
  const sid = 'a1cef0a6-be10-48ff-abb2-77bf2e7ffed5';
  ensureSession({ headers: { cookie: `sp_sid=${sid}` } }, response);
  assert.equal(response.getHeader('set-cookie'), undefined);
});

test('任务归属：没有归属的任务对任何会话都不可见', () => {
  assert.equal(ownsJob({ ownerSession: undefined }, 'a'), false);
  assert.equal(ownsJob({ ownerSession: 'a' }, 'a'), true);
  assert.equal(ownsJob({ ownerSession: 'a' }, 'b'), false);
  assert.equal(ownsJob(null, 'a'), false);
});

test('管理员令牌未配置时一律不生效', () => {
  const request = { headers: { 'x-admin-token': 'anything' } };
  assert.equal(isAdmin(request, {}), false);
  assert.equal(isAdmin(request, { ADMIN_TOKEN: 'secret' }), false);
  assert.equal(isAdmin({ headers: { 'x-admin-token': 'secret' } }, { ADMIN_TOKEN: 'secret' }), true);
});

test('路径规范化折叠重复斜杠并剥离查询串', () => {
  assert.equal(normalizePath('//api///jobs?x=1'), '/api/jobs');
  assert.equal(normalizePath('api/jobs'), '/api/jobs');
});

test('扫描器常见路径被识别，正常路径不受影响', () => {
  const blocked = [
    '/.env', '/.git/config', '/wp-login.php', '/phpmyadmin/index.php',
    '/admin', '/src/store.mjs', '/package.json', '/backup.zip',
    '/../../etc/passwd', '/data/jobs.json', '/node_modules/express'
  ];
  for (const path of blocked) {
    assert.equal(isScannerPath(path), true, `${path} 应被拦截`);
  }

  const allowed = ['/', '/index.html', '/app.js', '/styles.css', '/api/health', '/api/jobs', '/samples/h264-compat.mp4'];
  for (const path of allowed) {
    assert.equal(isScannerPath(path), false, `${path} 不应被拦截`);
  }
});

test('ACME 校验路径不被点文件规则误伤', () => {
  assert.equal(isScannerPath('/.well-known/acme-challenge/token'), false);
});

test('限速器按窗口计数，超过上限后拒绝', () => {
  let now = 0;
  const limiter = createRateLimiter({ windowMs: 1000, max: 3, now: () => now });
  assert.equal(limiter.take('ip'), true);
  assert.equal(limiter.take('ip'), true);
  assert.equal(limiter.take('ip'), true);
  assert.equal(limiter.take('ip'), false);
  assert.equal(limiter.take('other'), true, '其他来源不受影响');

  now = 1001;
  assert.equal(limiter.take('ip'), true, '窗口过后恢复');
});

test('封禁：连续命中阈值后暂停访问，超时后自动解除', () => {
  let now = 0;
  const box = createPenaltyBox({ threshold: 3, windowMs: 1000, penaltyMs: 500, now: () => now });
  box.strike('ip');
  box.strike('ip');
  assert.equal(box.isBlocked('ip'), false);
  box.strike('ip');
  assert.equal(box.isBlocked('ip'), true);

  now = 600;
  assert.equal(box.isBlocked('ip'), false, '封禁到期后解除');
});

test('封禁期间的再次命中不会延长封禁，避免无限累加', () => {
  let now = 0;
  const box = createPenaltyBox({ threshold: 2, windowMs: 1000, penaltyMs: 500, now: () => now });
  box.strike('ip');
  box.strike('ip');
  assert.equal(box.isBlocked('ip'), true);
  now = 400;
  assert.equal(box.strike('ip'), true);
  now = 550;
  assert.equal(box.isBlocked('ip'), false, '封禁时间按首次触发计算');
});

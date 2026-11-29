import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const server = await readFile(new URL('../server.mjs', import.meta.url), 'utf8');
const appJs = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');

test('可用性探测默认不触发上游调用，只有显式 probe=1 才探测', () => {
  // health 会被前端轮询，若每次都打上游会产生持续计费。
  assert.match(server, /url\.searchParams\.get\('probe'\) === '1'/, 'health 必须靠 probe=1 显式触发');
  assert.match(server, /probe\s*=\s*shouldProbe \? await probeProviders\(\) : null/, '未探测时应返回 null');
});

test('探测结果有缓存，避免反复计费', () => {
  assert.match(server, /PROVIDER_PROBE_TTL_MS/);
  assert.match(server, /now - providerProbeCache\.at < PROVIDER_PROBE_TTL_MS/);
});

test('探测区分「已配置」与「可访问」两个不同事实', () => {
  // 这正是让评审踩坑的地方：configured 为 true 但服务 STOPPED。
  assert.match(server, /reachable:\s*false/, '必须单独暴露 reachable');
  assert.match(server, /modelArts:\s*\{\s*configured:\s*modelArtsConfig\.configured,\s*reachable:\s*false/);
  assert.match(server, /externalVlm:\s*\{\s*configured:\s*externalVlmConfig\.configured,\s*reachable:\s*false/);
});

test('探测失败时记录截断后的错误，不泄漏完整堆栈', () => {
  assert.match(server, /\.slice\(0,\s*200\)/, '错误信息必须截断');
});

test('探测对上游设置超时，避免健康检查挂死', () => {
  assert.match(server, /AbortSignal\.timeout\(12_000\)/);
  assert.match(server, /AbortSignal\.timeout\(15_000\)/);
});

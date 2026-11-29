import assert from 'node:assert/strict';
import test from 'node:test';
import { GENERIC_FAILURE, redactForLog, sanitizeErrorMessage } from '../src/error-sanitizer.mjs';

test('FFmpeg 的路径、上下文指针与内部文件名不会进入对外错误', () => {
  const raw = '[mov,mp4,m4a,3gp,3g2,mj2 @ 0x561c2483a380] moov atom not found\n'
    + '/opt/smartpress/data/uploads/600f812d-cb42-4dab-8d42-a5222c415e63.mp4: Invalid data found when processing input';
  const safe = sanitizeErrorMessage(raw);
  assert.equal(safe, '素材已损坏或不是完整的视频文件，请重新导出后再试。');
  for (const leak of ['/opt/smartpress', '0x561c2483', '600f812d', 'moov']) {
    assert.ok(!safe.includes(leak), `对外错误不得包含 ${leak}`);
  }
});

test('上游服务名与 HTTP 状态不对外暴露', () => {
  const modelArts = sanitizeErrorMessage(
    'ModelArts 推理失败（HTTP 503） ModelArts.4203：Service 009f4a31-d3fd-4068-997f-8d07490afb34 is unavailable'
  );
  assert.ok(!modelArts.includes('ModelArts'));
  assert.ok(!modelArts.includes('503'));
  assert.ok(!modelArts.includes('009f4a31'));

  const vlm = sanitizeErrorMessage('Edu VLM 推理失败（HTTP 200）：无效Token！');
  assert.ok(!/VLM|Token|200/.test(vlm), '凭据类错误不得回显细节');
});

test('未知错误回落到通用说明，绝不原样透传', () => {
  assert.equal(sanitizeErrorMessage('spawn ffmpeg ENOENT'), GENERIC_FAILURE);
  assert.equal(sanitizeErrorMessage(''), GENERIC_FAILURE);
  assert.equal(sanitizeErrorMessage(null), GENERIC_FAILURE);
  assert.equal(sanitizeErrorMessage('CANCELLED'), null, '取消不是失败');
});

test('日志脱敏保留可诊断上下文但去掉绝对路径', () => {
  const redacted = redactForLog(
    '[libx264 @ 0x7f9c] width not divisible by 2\n/opt/smartpress/data/outputs/abc.mp4: Invalid argument'
  );
  assert.ok(!redacted.includes('/opt/smartpress'), '日志不得保留部署路径');
  assert.ok(!redacted.includes('0x7f9c'), '日志不得保留上下文指针');
  assert.match(redacted, /width not divisible by 2/, '可诊断信息应保留');
});

test('凭据形状的标识符在日志里被替换', () => {
  const redacted = redactForLog('service 009f4a31-d3fd-4068-997f-8d07490afb34 stopped');
  assert.ok(!redacted.includes('009f4a31-d3fd-4068-997f-8d07490afb34'));
  assert.match(redacted, /<file>/);
});

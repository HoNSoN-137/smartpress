import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const appJs = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');

test('条款弹窗在页面加载时即存在，而不是脚本动态插入', () => {
  assert.match(html, /id="terms-gate"/, '缺少弹窗容器');
  assert.match(html, /id="terms-accept"/, '缺少同意按钮');
  assert.match(html, /id="terms-decline"/, '缺少不同意按钮');
  // 默认隐藏，由脚本决定是否显示，避免无脚本环境下一片空白
  assert.match(html, /id="terms-gate"[^>]*hidden/, '弹窗默认应为隐藏');
});

test('弹窗具备基本无障碍语义', () => {
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /aria-labelledby="terms-title"/);
  assert.match(html, /id="terms-title"/);
});

test('条款正文覆盖必须说明的内容', () => {
  const keys = ['terms.s1.p', 'terms.s2.p', 'terms.s3.p', 'terms.s4.p', 'terms.s5.p', 'terms.s6.p', 'terms.s7.p'];
  for (const key of keys) {
    const hits = appJs.split(`'${key}'`).length - 1;
    assert.equal(hits, 3, `${key} 应在三种语言中各出现一次`);
  }
});

test('同意状态按版本号记录，条款更新后需重新确认', () => {
  assert.match(appJs, /const TERMS_VERSION = '\d+'/);
  assert.match(appJs, /localStorage\.getItem\(TERMS_STORAGE_KEY\) === TERMS_VERSION/);
  assert.match(appJs, /localStorage\.setItem\(TERMS_STORAGE_KEY, TERMS_VERSION\)/);
});

test('localStorage 不可用时退化为本次提示，不抛错', () => {
  // 隐私模式下读写都会抛异常，两处都已 try/catch 包裹
  const readBlock = appJs.slice(appJs.indexOf('function termsAccepted'), appJs.indexOf('function rememberTerms'));
  const writeBlock = appJs.slice(appJs.indexOf('function rememberTerms'), appJs.indexOf('function setupTermsGate'));
  assert.match(readBlock, /try\s*\{[\s\S]*catch/, '读取需容错');
  assert.match(writeBlock, /try\s*\{[\s\S]*catch/, '写入需容错');
});

test('必须明确点击才能通过：Esc 与点击遮罩都不关闭', () => {
  assert.match(appJs, /event\.key === 'Escape'[\s\S]{0,80}preventDefault/, 'Esc 应被拦截');
  assert.doesNotMatch(appJs, /gate\.addEventListener\('click'/, '遮罩点击不应关闭弹窗');
});

test('不同意时展示阻断页而不是直接进入应用', () => {
  assert.match(html, /id="terms-blocked"/);
  assert.match(appJs, /blocked\.hidden = false/);
});

test('弹窗打开时锁定页面滚动', () => {
  assert.match(appJs, /document\.body\.style\.overflow = 'hidden'/);
  assert.match(appJs, /document\.body\.style\.overflow = ''/);
});

test('条款弹窗样式存在且有移动端适配', () => {
  assert.match(css, /\.terms-gate\s*\{/);
  assert.match(css, /\.terms-card\s*\{/);
  assert.match(css, /@media \(max-width: 560px\)[\s\S]*\.terms-accept/);
});

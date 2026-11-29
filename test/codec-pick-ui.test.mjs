import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const indexHtml = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const appJs = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');

test('编码选择是单层卡片，默认选中 H.265', () => {
  const cards = [...indexHtml.matchAll(/data-codec-pick="([a-z0-9]+)"/g)].map((m) => m[1]);
  // 卡片排列顺序是产品决策，可调整；只约束集合本身，不锁死顺序。
  assert.deepEqual([...cards].sort(), ['av1', 'h264', 'h265'], '应只有三张编码卡片');
  assert.match(indexHtml, /name="codec" value="h265" checked/, 'H.265 必须是默认选中项');
  for (const codec of ['h264', 'av1']) {
    assert.match(indexHtml, new RegExp(`name="codec" value="${codec}">`), `${codec} 不应被预选`);
  }
});

test('每张编码卡片内嵌可即时试播的播放器与按钮', () => {
  for (const codec of ['h265', 'h264', 'av1']) {
    assert.match(indexHtml, new RegExp(`data-codec-video="${codec}"`), `${codec} 缺少预览 video`);
    assert.match(indexHtml, new RegExp(`data-codec-play="${codec}"`), `${codec} 缺少试播按钮`);
    assert.match(indexHtml, new RegExp(`data-playback-status="${codec}"`), `${codec} 缺少试播状态位`);
  }
});

test('旧的「编码取向 + 自动」双层控件已移除，name=codec 不再冲突', () => {
  assert.doesNotMatch(indexHtml, /id="codec-profile"/, '编码取向下拉框应已移除');
  assert.doesNotMatch(indexHtml, /id="codec-choice"/, '编码下拉框应已移除');
  const codecInputs = [...indexHtml.matchAll(/name="codec"/g)];
  assert.equal(codecInputs.length, 3, 'name="codec" 只允许出现在三张卡片上');
  assert.doesNotMatch(appJs, /codecProfileSelect|codecChoiceSelect/, 'app.js 不应再引用已删除的下拉框');
});

test('所选编码直接推导 codecProfile，不再依赖隐式自动选择', () => {
  // H.264 → compatibility；H.265 / AV1 → storage。
  assert.match(
    appJs,
    /codecProfile:\s*state\.selectedCodec === 'h264' \? 'compatibility' : 'storage'/,
    '提交时必须由选中编码直接决定 codecProfile'
  );
  assert.match(appJs, /codec:\s*state\.selectedCodec/, '提交时必须发送选中的编码');
  assert.doesNotMatch(appJs, /codec:\s*'auto'/, '不应再提交 auto 让后端隐式选择');
});

test('工作台试播状态与实验室页隔离，避免预加载失败污染卡片', () => {
  assert.match(appJs, /codecPickPlayback:\s*\{\}/, '需要独立的卡片试播状态');
  assert.match(appJs, /state\.codecPickPlayback\[codec\]/, '卡片渲染必须读自己的状态');
});

test('编码支持标记会同步更新所有同名元素', () => {
  // 同一编码在实验室页和卡片各有一个 support-pill，只更新第一个会留下「检查中」。
  assert.match(
    appJs,
    /document\.querySelectorAll\(`\[data-codec-support="\$\{codec\}"\]`\)/,
    '必须用 querySelectorAll 更新全部支持标记'
  );
});

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const appJs = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');

const STRATEGIES = ['features', 'v4-modelarts', 'modelarts-only', 'modelarts-edu', 'edu-only', 'ai-led'];

test('六条策略全部渲染为卡片', () => {
  const cards = [...html.matchAll(/data-strategy-pick="([a-z0-9-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(cards, STRATEGIES, '六张卡片按预期顺序出现');
  assert.equal(cards.length, 6, 'HTML 中应恰好六张卡片');
});

test('每张卡片都标出耗时、依赖与场景', () => {
  const descKey = {
    'features': 'featuresDesc',
    'v4-modelarts': 'v4ModelartsDesc',
    'modelarts-only': 'modelartsOnlyDesc',
    'modelarts-edu': 'modelartsEduDesc',
    'edu-only': 'eduOnlyDesc',
    'ai-led': 'aiLedDesc'
  };
  for (const s of STRATEGIES) {
    assert.ok(html.includes(`strategyPick.${descKey[s]}`), `${s} 缺描述`);
    // 每张卡必须有 meta 标签（耗时 + 依赖）
    const block = html.slice(html.indexOf(`data-strategy-pick="${s}"`));
    const end = block.indexOf('</label>');
    const body = block.slice(0, end);
    assert.ok(body.includes('strategy-meta'), `${s} 缺 meta 行`);
    assert.ok(/strategyPick\.(fast|slow|slowest)/.test(body), `${s} 缺耗时`);
    assert.ok(/strategyPick\.(noCloud|needsModelArts|needsVlm|needsBoth)/.test(body), `${s} 缺依赖说明`);
  }
});

test('默认卡片是 features 且带推荐徽章', () => {
  const featuresBlock = html.slice(html.indexOf('data-strategy-pick="features"'));
  assert.ok(featuresBlock.slice(0, 600).includes('checked'), 'features 必须默认选中');
  assert.ok(featuresBlock.slice(0, 600).includes('strategyPick.recommended'), 'features 必须有推荐徽章');
});

test('ai-led 不再标为实验，改为有明确取舍的激进选项', () => {
  assert.ok(!appJs.includes('AI 主导决策（实验）'), '中文不应再有“实验”');
  assert.ok(!appJs.includes('AI 主導決策（實驗）'), '繁体不应再有“实验”');
  assert.ok(!appJs.includes('decision mode (experimental)'), '英文不应再有 experimental');

  // 必须标明取舍
  const aiBlock = html.slice(html.indexOf('data-strategy-pick="ai-led"'));
  const body = aiBlock.slice(0, aiBlock.indexOf('</label>'));
  assert.ok(body.includes('strategyPick.aggressive'), 'ai-led 应有“激进”徽章');
  assert.ok(body.includes('strategyPick.tightest'), 'ai-led 应标明画质余量最低');
});

test('hidden select 保留作为数据源与可访问性兜底', () => {
  assert.match(html, /<select id="strategy"[^>]*class="visually-hidden-select"/);
  assert.match(html, /name="strategy"/);
  for (const s of STRATEGIES) {
    assert.ok(html.includes(`<option value="${s}"`), `select 必须保留 ${s} 选项`);
  }
});

test('卡片与 select 双向同步，禁用状态也会传导', () => {
  assert.match(appJs, /function syncStrategyCards\(\)/);
  assert.match(appJs, /function setupStrategyCards\(\)/);
  assert.match(appJs, /strategySelect\.value = input\.value/, '点卡片要写回 select');
  assert.match(appJs, /syncStrategyCards\(\)/, 'select 变化要同步卡片');
  // 健康检查禁用选项时，radio 也要禁用
  assert.match(appJs, /cardInput\.disabled = !available/);
});

test('三语都有卡片文案', () => {
  for (const key of ['strategyPick.recommended', 'strategyPick.aggressive', 'strategyPick.tightest']) {
    // 三语各定义一次 = 3 次；再加 HTML 引用
    const defs = (appJs.match(new RegExp(`'${key.replace('.', '\\.')}':`, 'g')) || []).length;
    assert.equal(defs, 3, `${key} 应有三语定义（实际 ${defs}）`);
    assert.ok(html.includes(key), `${key} 应在 HTML 中被引用`);
  }
});

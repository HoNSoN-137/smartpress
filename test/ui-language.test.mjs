import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';

// Curated glyphs only: Cantonese-only characters and traditional forms used in UI copy.
// Shared Han characters and technical acronyms are intentionally not inferred or converted.
const FORBIDDEN_GLYPHS = [
  '嘅唔嘢咗啲乜噉揸攞嚟睇冇佢哋畀俾谂嚡㗎啩嘞啰喎吔嗱咩喺嗰冚嘥攰瞓嬲掟乸',
  '請驗壓碼幀個們沒無為爲與於時這裡裏來説說視聽覺學國語體積縮檔執開啟啓關選確測試報錯誤預設視訊網頁檔資庫處傳輸據點擊話語環節狀態線綫刪補數風險質屬訓練統計偵測樣標籤稱獲則隱滿優勢顧價營運靜態獨現場強調讓維護錄憶嗎麼麽妳臺'
].join('') + '內螢識顏車問題詳葉藍紅黃綠紫灰畢煙紙從總簡後釋詞匯雙僅雖須應該種欄屬類項別難對捨緩衝閃臉様區級觀測極據廠廣納慮嘆暫傷優賀彈歸徑攜攝攜攤擠擬拭揀擋掙揮撈撐敵斃斷會產傷優';
const FORBIDDEN_GLYPH_PATTERN = new RegExp(`[${FORBIDDEN_GLYPHS}]`, 'gu');
const UI_FILES = ['public/index.html', 'public/app.js'];
const FORBIDDEN_PHRASES = ['快速驗證嘅', '請上傳', '介乎', '唔可以係', '點樣', '邊度', '係咪', '唔係'];

function findForbiddenGlyphs(source) {
  return [...source.matchAll(FORBIDDEN_GLYPH_PATTERN)].map((match) => match[0]);
}

// 繁体字形只允许出现在 zh-TW 语言块内；简体与英文文案、服务端提示一律不得混入。
// 粤语虚词在任何语言块中都不允许出现。
const CANTONESE_ONLY = /[嘅唔嘢咗啲乜噉揸攞嚟睇冇佢哋畀俾谂嚡㗎啩嘞啰喎吔嗱咩喺嗰冚嘥攰瞓嬲掟乸]/gu;

function zhTwRanges(source) {
  // 定位 'zh-TW': { ... } 对象块的字符区间，供逐块判断使用。
  const ranges = [];
  const startPattern = /['"]zh-TW['"]\s*:\s*\{/g;
  let match;
  while ((match = startPattern.exec(source)) !== null) {
    let depth = 1;
    let index = startPattern.lastIndex;
    while (index < source.length && depth > 0) {
      const ch = source[index];
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
      index += 1;
    }
    ranges.push([match.index, index]);
  }
  return ranges;
}

function insideRanges(position, ranges) {
  return ranges.some(([start, end]) => position >= start && position < end);
}

test('simplified and English copy avoid traditional glyphs, traditional pack is scoped', async () => {
  const violations = [];
  const srcFiles = (await readdir(new URL('../src/', import.meta.url)))
    .filter((file) => file.endsWith('.mjs'))
    .map((file) => `src/${file}`);
  for (const file of [...UI_FILES, 'server.mjs', ...srcFiles]) {
    const source = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    const twBlocks = zhTwRanges(source);

    // 语言切换按钮本身必须写出各语言的名字，这是唯一合理的例外。
    const languageSwitchRanges = [];
    const switchPattern = /<div class="language-switch"[\s\S]*?<\/div>/g;
    let switchMatch;
    while ((switchMatch = switchPattern.exec(source)) !== null) {
      languageSwitchRanges.push([switchMatch.index, switchMatch.index + switchMatch[0].length]);
    }

    for (const match of source.matchAll(FORBIDDEN_GLYPH_PATTERN)) {
      // 繁体字形在 zh-TW 块内是内容本身；语言切换按钮上的语言名同理。
      if (insideRanges(match.index, twBlocks)) continue;
      if (insideRanges(match.index, languageSwitchRanges)) continue;
      const line = source.slice(0, match.index).split('\n').length;
      violations.push(`${file}:${line}: ${match[0]}`);
    }
    // 粤语虚词不分语言块，永远不允许。
    for (const match of source.matchAll(CANTONESE_ONLY)) {
      const line = source.slice(0, match.index).split('\n').length;
      violations.push(`${file}:${line}: 粤语用字「${match[0]}」`);
    }
    for (const phrase of FORBIDDEN_PHRASES) {
      if (source.includes(phrase)) violations.push(`${file}: ${phrase}`);
    }
  }
  assert.deepEqual(violations, []);
});

test('traditional pack exists and keeps its own copy', async () => {
  const source = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  const blocks = zhTwRanges(source);
  assert.ok(blocks.length >= 1, '必须存在 zh-TW 语言块');
  // 语言切换器要能选到三种语言。
  assert.match(source, /\['zh-CN', 'zh-TW', 'en'\]/);
});

test('forbidden-glyph scanner catches reviewer examples and preserves technical acronyms', () => {
  assert.deepEqual(
    findForbiddenGlyphs('快速驗證嘅 VMAF；請上傳，壓縮碼率，逐幀，個案'),
    ['驗', '嘅', '請', '傳', '壓', '縮', '碼', '幀', '個']
  );
  assert.deepEqual(findForbiddenGlyphs('SSIM / VMAF / FFmpeg / H.264 / H.265 / AV1'), []);
  assert.deepEqual(findForbiddenGlyphs('处理 档案 资料 格式 独立 样本 顾问 记忆 案件'), []);
});

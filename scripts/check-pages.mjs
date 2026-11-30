#!/usr/bin/env node
/**
 * 检查每一页的内容有没有超出固定的 A4 页面。
 *
 * 方案书的每一页是 <section class="page">，高度锁死 297mm 且 overflow:hidden。
 * 内容一旦超出，浏览器会「无声裁掉」，PDF 里看不出来 —— 只有这个检查能发现。
 *
 * 用法：
 *   node scripts/check-pages.mjs                # 检查默认文件
 *   node scripts/check-pages.mjs 我的方案.html
 *
 * 退出码：0 = 全部通过；1 = 有页面溢出。
 */

import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';

const SRC = process.argv[2] || 'SmartPress-方案书.html';
const PORT = 9300 + Math.floor(Math.random() * 60);

const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=/tmp/chrome-chk-${PORT}`,
    '--headless=new',
    '--no-first-run',
    '--disable-gpu',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

try {
  await sleep(3000);
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const target = list.find((x) => x.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);

  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  });
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));

  const send = (method, params = {}) =>
    new Promise((res) => {
      const mid = ++id;
      pending.set(mid, res);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 900,
    height: 1200,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send('Page.navigate', { url: 'file://' + path.resolve(SRC) });
  await sleep(3000);

  const res = await send('Runtime.evaluate', {
    expression: `
    (() => {
      const out = [];
      const secs = [...document.querySelectorAll('section.page')];
      secs.forEach((s, i) => {
        const H = s.clientHeight;
        const sb = s.getBoundingClientRect();
        let maxBottom = 0, worst = '';
        for (const el of s.children) {
          if (el.classList.contains('footer')) continue;
          const r = el.getBoundingClientRect();
          const bottom = r.bottom - sb.top;
          if (bottom > maxBottom) {
            maxBottom = bottom;
            worst = (el.className || el.tagName).toString().slice(0, 40);
          }
        }
        const footer = s.querySelector('.footer');
        const fTop = footer
          ? footer.getBoundingClientRect().top - sb.top
          : H;
        const label =
          (s.querySelector('.eyebrow')?.textContent || '').trim().slice(0, 24) ||
          (i === 0 ? '封面' : 'p' + (i + 1));
        out.push({
          page: i + 1,
          label,
          contentBottom: Math.round(maxBottom),
          footerTop: Math.round(fTop),
          over: Math.round(maxBottom - fTop),
          hasFooter: !!footer,
          worst,
        });
      });
      return JSON.stringify(out);
    })()`,
    returnByValue: true,
  });

  const rows = JSON.parse(res.result.result.value);
  const px2mm = (px) => ((px / 96) * 25.4).toFixed(1);

  console.log('页  章节                    内容底   页脚顶    超出     状态');
  console.log('─'.repeat(72));
  let bad = 0;
  for (const r of rows) {
    const overflow = r.hasFooter && r.over > 2;
    if (overflow) bad++;
    const status = !r.hasFooter
      ? '✓（无页脚）'
      : overflow
        ? `✗ 溢出 ${px2mm(r.over)}mm`
        : r.over > -8
          ? '⚠ 偏紧'
          : '✓';
    console.log(
      `${String(r.page).padStart(2)}  ${r.label.padEnd(22)} ${String(r.contentBottom).padStart(6)}  ${String(r.footerTop).padStart(7)}  ${String(r.over).padStart(6)}  ${status}`,
    );
    if (overflow) {
      console.log(`     └─ 最底元素：${r.worst}`);
    }
  }

  console.log('─'.repeat(72));
  if (bad === 0) {
    console.log(`✓ 全部 ${rows.length} 页都在页面内`);
  } else {
    console.log(`✗ 有 ${bad} 页溢出，需要删减内容或缩小图片/字号`);
    process.exitCode = 1;
  }
  ws.close();
} catch (err) {
  console.error('✗ 检查失败：', err.message);
  process.exitCode = 1;
} finally {
  try { chrome.kill(); } catch {}
}

#!/usr/bin/env node
/**
 * 把 SmartPress-方案书.html 渲染成 PDF。
 *
 * 用法：
 *   node scripts/render-pdf.mjs                     # 用默认文件
 *   node scripts/render-pdf.mjs 我的方案.html 我的方案.pdf
 */

import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import fs from 'node:fs/promises';
import path from 'node:path';

const SRC = process.argv[2] || 'SmartPress-方案书.html';
const OUT = process.argv[3] || SRC.replace(/\.html?$/i, '') + '.pdf';
const PORT = 9240 + Math.floor(Math.random() * 60);

const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=/tmp/chrome-pdf-${PORT}`,
    '--headless=new',
    '--no-first-run',
    '--disable-gpu',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const cleanup = () => {
  try { chrome.kill(); } catch {}
};

try {
  await sleep(3000);
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const target = list.find((x) => x.type === 'page');
  if (!target) throw new Error('找不到 Chrome 页面目标');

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
  await send('Page.navigate', {
    url: 'file://' + path.resolve(SRC),
  });
  await sleep(6000);

  const pdf = await send('Page.printToPDF', {
    printBackground: true,
    preferCSSPageSize: true,
    marginTop: 0,
    marginBottom: 0,
    marginLeft: 0,
    marginRight: 0,
  });

  await fs.writeFile(OUT, Buffer.from(pdf.result.data, 'base64'));
  const stat = await fs.stat(OUT);
  console.log(`✓ PDF 已生成：${OUT}（${(stat.size / 1024 / 1024).toFixed(1)} MB）`);
  ws.close();
} catch (err) {
  console.error('✗ 渲染失败：', err.message);
  process.exitCode = 1;
} finally {
  cleanup();
}

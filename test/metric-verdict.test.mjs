import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const appJs = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');

test('SSIM 与 VMAF 各分五档，覆盖从优秀到较差', () => {
  for (const tier of ['Excellent', 'Good', 'Fair', 'Poor', 'Bad']) {
    assert.match(appJs, new RegExp(`ssim\\.tier${tier}`), `缺 SSIM ${tier} 档`);
    assert.match(appJs, new RegExp(`vmaf\\.tier${tier}`), `缺 VMAF ${tier} 档`);
  }
});

test('档位阈值符合行业惯例', () => {
  // SSIM：0.99 优秀 / 0.98 良好 / 0.96 尚可 / 0.92 一般
  assert.match(appJs, /score >= 0\.99\) tier = 'ssim\.tierExcellent'/);
  assert.match(appJs, /score >= 0\.98\) tier = 'ssim\.tierGood'/);
  assert.match(appJs, /score >= 0\.96\) tier = 'ssim\.tierFair'/);
  assert.match(appJs, /score >= 0\.92\) tier = 'ssim\.tierPoor'/);
  // VMAF：95 优秀 / 90 良好 / 80 尚可 / 70 一般
  assert.match(appJs, /score >= 95\) tier = 'vmaf\.tierExcellent'/);
  assert.match(appJs, /score >= 90\) tier = 'vmaf\.tierGood'/);
  assert.match(appJs, /score >= 80\) tier = 'vmaf\.tierFair'/);
  assert.match(appJs, /score >= 70\) tier = 'vmaf\.tierPoor'/);
});

test('提示同时给出门槛、档位与达标结论', () => {
  assert.match(appJs, /'metric\.targetIs'/, '必须显示门槛值');
  assert.match(appJs, /'metric\.pass'/, '必须显示达标');
  assert.match(appJs, /'metric\.fail'/, '必须显示未达标');
  // 三段拼接
  assert.match(appJs, /parts\.push\(targetText\)/);
  assert.match(appJs, /parts\.push\(verdict\.tier\)/);
});

test('指标卡支持第二行解释，且不破坏原有调用', () => {
  assert.match(appJs, /function card\(grid, value, label, accent = false, hint = null\)/);
  assert.match(appJs, /if \(hint\) node\.append\(element\('small', 'metric-hint', hint\)\)/);
});

test('三语都有档位文案', () => {
  for (const key of ['肉眼无法分辨', '肉眼無法分辨', 'indistinguishable']) {
    assert.ok(appJs.includes(key), `缺文案：${key}`);
  }
});

test('无门槛时不误显示达标或未达标', () => {
  // ssimTarget 为 null 时 pass 应为 null，拼接时跳过结论
  assert.match(appJs, /const ssimPass = ssimTarget === null \? null :/);
  assert.match(appJs, /if \(verdict\.pass === true\) parts\.push\(passText\)/);
  assert.match(appJs, /else if \(verdict\.pass === false\) parts\.push\(failText\)/);
});

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function number(value, digits = 4) {
  return Number.isFinite(value) ? value.toFixed(digits) : '—';
}

function percent(value, digits = 2) {
  return Number.isFinite(value) ? `${(value * 100).toFixed(digits)}%` : '—';
}

function bytes(value) {
  return Number.isFinite(value) ? `${Math.round(value).toLocaleString('en-US')} B` : '—';
}

function signed(value, digits = 4) {
  return Number.isFinite(value) ? `${value >= 0 ? '+' : ''}${value.toFixed(digits)}` : '—';
}

async function readJson(file) {
  return JSON.parse(await readFile(path.resolve(root, file), 'utf8'));
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    strict: true,
    options: {
      errors: { type: 'string', default: 'data/semantic-error-analysis-v5.json' },
      calibration: { type: 'string', default: 'data/semantic-calibration/report.json' },
      sensitivity: { type: 'string', default: 'data/sensitivity/selection-report.json' },
      holdout: { type: 'string', default: 'data/sensitivity/holdout-benchmark.json' },
      output: { type: 'string', default: 'data/sensitivity/summary.md' }
    }
  });
  const [errors, calibration, sensitivity, holdout] = await Promise.all([
    readJson(values.errors), readJson(values.calibration), readJson(values.sensitivity), readJson(values.holdout)
  ]);
  const semanticRows = (metrics) => ` ${metrics.sampleCount} | ${percent(metrics.accuracy, 1)} | ${number(metrics.macroF1)} | ${number(metrics.presentClassMacroF1)} | ${metrics.absentLabels?.length ? metrics.absentLabels.join(', ') : '—'} |`;
  const strategyRows = Object.entries(holdout.summary).filter(([name]) => !name.endsWith('VsV4') && name !== 'pairedClaimCheck').map(([name, item]) => (
    `| ${name} | ${item.count} | ${bytes(item.averageCompressedBytes)} | ${percent(item.averageSizeReductionPercent / 100)} | ${number(item.averageSsim, 6)} | ${number(item.averageVmaf, 3)} | ${item.qualityPassCount} / ${item.count} |`
  )).join('\n');
  const selectionRows = [];
  for (const objective of ['qualityFloor', 'equalSize']) {
    for (const variant of ['measured', 'learned-semantic']) {
      const item = sensitivity.selection[objective][variant].selected;
      const safety = objective === 'qualityFloor'
        ? `${item.qualityFloorFailedPasses} failure${item.qualityFloorFailedPasses === 1 ? '' : 's'}`
        : `${item.equalSizeCapViolations} violation${item.equalSizeCapViolations === 1 ? '' : 's'}`;
      selectionRows.push(`| ${objective} | ${variant} | ${item.alpha} | ${signed(item.offset, 0)} | ${number(item.maeCrf, 2)} | ${percent(item.exactCrfRate, 1)} | ${safety} |`);
    }
  }
  const quality = holdout.summary.qualityFloorVsV4;
  const equalSize = holdout.summary.equalSizeVsV4;
  const lines = [
    '# SmartPress 語義校正與壓縮敏感度實驗摘要',
    '',
    `- 生成時間：${holdout.generatedAt}`,
    `- 開發集：${calibration.protocol.uniqueDevelopmentRows} 條唯一 source clips；最終 holdout：${calibration.protocol.holdoutRows} 條。`,
    `- 其中 ${calibration.protocol.savedInferenceRowsJoinedWithoutDuplication} 條開發素材加入已保存的真實 ModelArts 分數，不重複計入樣本。`,
    '- 模型選擇只使用開發集；holdout 不用於訓練、正則化、融合權重、CRF offset 或模型變體選擇。',
    '- 所有新增輸出均由本機 FFmpeg 實際編碼，並計算實際位元組、SSIM 與 VMAF。',
    '- qualityFloor 依既有閉環規則最多進行一次 CRF−2 重編；equalSize 不重編，以保留固定 v4 大小上限的意義。',
    '',
    '## 1. ModelArts 錯例與泛化差距',
    '',
    '| 集合 | 樣本 | Accuracy | 七類 Macro-F1 | 有支援類別 Macro-F1 | 缺席類別 |',
    '|---|---:|---:|---:|---:|---|',
    `| v5 development benchmark |${semanticRows(errors.metrics)}`,
    `| 原始 ModelArts holdout |${semanticRows(errors.holdout.metrics)}`,
    '',
    '錯例分析重點是 crowd_motion 與 low_light 的混淆，以及七選一場景標籤無法完整描述壓縮風險。因此新增 measured-features 屬性層；未獨立觀測的 faces、crowd、water、foliage、screenContent 等保持 unknown，不以類別先驗冒充實測。',
    '',
    '## 2. 語義校正：實測特徵 softmax + ModelArts 分數融合',
    '',
    `- 開發集選擇：${calibration.protocol.sourceClipFolds} 折 source-clip out-of-fold；L2 = ${calibration.selection.selectedL2}；融合權重 = ${calibration.selection.selectedFusionWeight}。`,
    '- 最終模型在 70 條唯一開發素材上重新擬合，再對 holdout 評估一次。',
    '',
    '| Holdout 方法 | 樣本 | Accuracy | 七類 Macro-F1 | 有支援類別 Macro-F1 | 缺席類別 |',
    '|---|---:|---:|---:|---:|---|',
    `| 原始 ModelArts |${semanticRows(calibration.finalHoldout.rawModelArts)}`,
    `| 實測特徵 only |${semanticRows(calibration.finalHoldout.measuredFeatureOnly)}`,
    `| 校正融合 |${semanticRows(calibration.finalHoldout.calibrated)}`,
    '',
    `本次開發集選擇的融合權重為 **${calibration.selection.selectedFusionWeight}**。權重為 0 代表未選出優於原始 ModelArts 的融合；因此不能宣稱語義校正已提升分類效果。`,
    '',
    '## 3. 壓縮敏感度模型：開發集選擇',
    '',
    '| 目標 | 變體 | Alpha | Offset | CRF MAE | 完全命中 | 安全違反 |',
    '|---|---|---:|---:|---:|---:|---:|',
    selectionRows.join('\n'),
    '',
    `- qualityFloor 最終選擇：**${sensitivity.selection.qualityFloor.selectedVariant}**。`,
    `- equalSize 最終選擇：**${sensitivity.selection.equalSize.selectedVariant}**。`,
    '- learned-semantic 變體在訓練與推論均使用 feature-only softmax 分數，避免開發資料缺少 ModelArts 分數造成 train/serve 不一致。',
    `- qualityFloor CRF 分佈：${Object.entries(sensitivity.targetDiagnostics.qualityFloorCrfDistribution).map(([crf, count]) => `${crf}: ${count}`).join('，')}；其中 ${sensitivity.targetDiagnostics.qualityFloorAtMaximumGridCrf} 條在最大格點 CRF 28，屬於格點內右側截尾。`,
    `- equalSize CRF 分佈：${Object.entries(sensitivity.targetDiagnostics.equalSizeCrfDistribution).map(([crf, count]) => `${crf}: ${count}`).join('，')}；未命中大小上限 ${sensitivity.targetDiagnostics.equalSizeUnmetRows} 條。`,
    '- qualityFloor 目標：同時滿足 SSIM ≥ 0.97、VMAF ≥ 90 的最高 CRF。',
    '- equalSize 目標：輸出不大於 v4 baseline 的最低 CRF。',
    '',
    '## 4. 最終 holdout：大小與畫質必須分開講',
    '',
    '| 策略 | N | 平均輸出 | 平均縮減 | 平均 SSIM | 平均 VMAF | 畫質達標 |',
    '|---|---:|---:|---:|---:|---:|---:|',
    strategyRows,
    '',
    '### 固定畫質門檻下比較 v4',
    '',
    `- v4 達標 ${quality.v4QualityPassCount} / ${rowsCount(holdout)}；sensitivity qualityFloor 達標 ${quality.sensitivityQualityPassCount} / ${rowsCount(holdout)}。`,
    `- qualityFloor 有 ${holdout.rows.filter((row) => row.sensitivityQualityFloor.refined).length} 條觸發一次 CRF−2 重編；equalSize 不重編。`,
    `- qualityFloor 未達標案例：${holdout.rows.filter((row) => !row.sensitivityQualityFloor.qualityPassed).map((row) => row.name).join('；') || '無'}。`,
    `- 兩者均達標時，sensitivity 更小 ${quality.smallerAtSameQualityFloorCount} 條、相同 ${quality.equalSizeAtSameQualityFloorCount} 條、更大 ${quality.largerAtSameQualityFloorCount} 條。`,
    `- 平均大小差 ${signed(quality.averageSizeDeltaPercentVsV4, 2)}%；平均 SSIM 差 ${signed(quality.averageSsimDeltaVsV4, 6)}；平均 VMAF 差 ${signed(quality.averageVmafDeltaVsV4, 3)}。`,
    '',
    '### 固定 v4 大小上限下比較畫質',
    '',
    `- 大小上限命中 ${equalSize.capComplianceCount} / ${rowsCount(holdout)}（${percent(equalSize.capComplianceRate, 1)}）；違反 ${equalSize.capViolationCount} 條。`,
    `- 上限內至少一項畫質更高 ${equalSize.withinCapQualityImprovementCount} 條；SSIM 與 VMAF 兩項都更高 ${equalSize.withinCapBothQualityMetricsImprovedCount} 條；兩項都更低 ${equalSize.withinCapBothQualityMetricsWorseCount} 條；兩項完全相同 ${equalSize.withinCapQualityTieCount} 條。`,
    `- 平均大小差 ${signed(equalSize.averageSizeDeltaPercentVsV4, 2)}%；平均 SSIM 差 ${signed(equalSize.averageSsimDeltaVsV4, 6)}；平均 VMAF 差 ${signed(equalSize.averageVmafDeltaVsV4, 3)}。`,
    '',
    '## 5. 結論口徑',
    '',
    `本次配對結果：固定畫質門檻下更小 **${quality.smallerAtSameQualityFloorCount} / ${rowsCount(holdout)}**；固定大小上限下兩項畫質都更高 **${equalSize.withinCapBothQualityMetricsImprovedCount} / ${rowsCount(holdout)}**。這只能支持帶分母、帶失敗案例的描述，不能直接推成「AI 訓練令所有影片大小與畫質都提升」。`,
    quality.sensitivityQualityPassCount < rowsCount(holdout)
      ? `- qualityFloor 只有 ${quality.sensitivityQualityPassCount} / ${rowsCount(holdout)} 通過，未滿足全量畫質門檻，不能稱為可行的固定畫質方案。`
      : `- qualityFloor ${quality.sensitivityQualityPassCount} / ${rowsCount(holdout)} 全部通過畫質門檻。`,
    equalSize.withinCapBothQualityMetricsImprovedCount === 0
      ? '- equalSize 雖命中大小上限，但沒有影片同時提高 SSIM 與 VMAF，不能稱為「同尺寸更高畫質」。'
      : `- equalSize 有 ${equalSize.withinCapBothQualityMetricsImprovedCount} 條同時提高 SSIM 與 VMAF。`,
    '- 因全量畫質與配對畫質收益均未成立，sensitivity 只保留為實驗模組，不接入線上 production strategy。',
    '',
    '證據限制：21 條 source clips 樣本仍小；重複編碼不是獨立樣本；語義標籤是 category-derived proxy；本機 FFmpeg/CPU 結果不能直接外推到 ECS 或其他硬體。',
    '',
    '## 6. 可重現命令',
    '',
    '```bash',
    'npm run analyze:semantic-errors',
    'npm run build:sensitivity-data',
    'npm run train:semantic-calibration',
    'npm run train:sensitivity',
    'npm run benchmark:sensitivity-holdout',
    'node scripts/summarize-sensitivity-results.mjs',
    '```',
    ''
  ];
  await writeFile(path.resolve(root, values.output), lines.join('\n'));
  console.log(path.resolve(root, values.output));
}

function rowsCount(report) {
  return report.rows.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

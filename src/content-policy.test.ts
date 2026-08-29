import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// 面向用户的文案源文件。新增文案产地时把文件加进来，测试自动覆盖。
const COPY_SOURCES = ['constants.ts', 'App.tsx'] as const;

// 不合格文案黑名单：命中任意一个，测试失败。
// 规则来源：产品对齐（2026-08-25）——
// - 中医式功效声明、绑定生理结果的承诺：不允许
// - "抗炎"不属于保健食品允许声称的功能目录：不允许；
//   符合目录的功效（如"有助于改善睡眠"）允许，但需带限定词（见 HEDGED_CLAIM_PATTERN）
// - 药物剂量（如布洛芬 mg）：不允许，交给说明书和医生；
// - 面向普通用户的运动后固定分钟和固定蛋白质克数：不允许；
// - 补剂只做用户自有记录，不主动建议增加；
// - 周期阶段不能被写成减脂或增肌的特殊窗口。
// 调整词表请先和产品（用户）对齐。
const BANNED_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /温经|散寒|宫寒|气血/, reason: '中医式功效声明，缺乏循证依据' },
  { pattern: /抗炎/, reason: '"抗炎"不属于保健食品允许声称的功能' },
  { pattern: /支持排卵|调节排卵/, reason: '绑定生理结果的承诺' },
  { pattern: /激素平衡|调节激素|平衡激素/, reason: '激素类功效承诺' },
  { pattern: /调节甲状腺/, reason: '甲状腺相关建议对疾病人群有风险' },
  { pattern: /预防暴饮暴食/, reason: '进食行为相关功效承诺' },
  { pattern: /提升铁蛋白/, reason: '体检指标类功效承诺' },
  { pattern: /布洛芬[^\n]*?\d+\s*mg/i, reason: '药物剂量建议应交给说明书/医生' },
  { pattern: /训练后[^\n]{0,16}\d+\s*(?:分钟|min)/i, reason: '固定运动后补充窗口不适合作为通用建议' },
  { pattern: /蛋白质[^\n]{0,50}\d+(?:\.\d+)?\s*(?:[-–—~～至]\s*\d+(?:\.\d+)?)?\s*(?:g|克)/i, reason: '固定蛋白质克数需要个体化评估' },
  { pattern: /增加镁元素的补充|建议[^。\n]{0,20}(?:增加|补充)[^。\n]{0,12}(?:镁片|镁元素|铁剂|补剂)/, reason: 'App 不主动建议用户增加补剂' },
  { pattern: /(?:卵泡期|雌激素上升期)[^。\n]{0,40}(?:代谢较高|减脂的好时机|肌肉合成效率更高)/, reason: '周期阶段不应被表述为减脂或增肌窗口' },
  { pattern: /精准(?:饮食地图|补剂清单)/, reason: '模块不应暗示精准个体化推荐' },
  { pattern: /冷水暴露/, reason: '非常规身体干预建议' },
  { pattern: /备孕支持/, reason: '生育相关表述（受众偏好，暂不使用）' },
];

// 这些功效词允许出现，但同一条文案里必须带"可能/或许/有助"等限定词，
// 否则视为绝对化功效承诺（产品对齐：可以写，但要加"可能"）。
const HEDGED_CLAIM_PATTERN = /缓解痛经|缓解PMS|改善睡眠|改善情绪|改善疲劳|缓解疼痛|情绪稳定/;
const HEDGE_WORDS = /可能|或许|有助|或能/;

const EXCLUDED_LINE_PATTERNS = [/^\s*\/\//, /^\s*\*/, /^\s*import /];

function getCopyViolations(source: string): { file: string; line: number; text: string; reason: string }[] {
  const filePath = fileURLToPath(import.meta.url);
  const dir = dirname(filePath);
  const violations: { file: string; line: number; text: string; reason: string }[] = [];

  for (const fileName of COPY_SOURCES) {
    const content = readFileSync(join(dir, fileName), 'utf-8');
    content.split('\n').forEach((line, index) => {
      if (EXCLUDED_LINE_PATTERNS.some((excluded) => excluded.test(line))) return;
      for (const { pattern, reason } of BANNED_PATTERNS) {
        if (pattern.test(line)) {
          violations.push({ file: fileName, line: index + 1, text: line.trim(), reason });
        }
      }
      // 功效词允许出现，但必须带限定词（可能/或许/有助）
      if (HEDGED_CLAIM_PATTERN.test(line) && !HEDGE_WORDS.test(line)) {
        violations.push({
          file: fileName,
          line: index + 1,
          text: line.trim(),
          reason: '功效声明未加"可能/或许/有助"等限定词',
        });
      }
    });
  }
  return violations;
}

test('user-facing copy contains no unevidenced or prescription-style claims', () => {
  const violations = getCopyViolations('constants.ts + App.tsx');
  const formatted = violations.map((v) => `  ${v.file}:${v.line} [${v.reason}] ${v.text}`);
  assert.equal(
    violations.length,
    0,
    `发现不合格文案（${violations.length} 处），请按"营养素成分照实说、好处只讲有据的、不绑定生理结果"的原则改写：\n${formatted.join('\n')}`
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// 面向用户的文案源文件。新增文案产地时把文件加进来，测试自动覆盖。
const COPY_SOURCES = ['constants.ts', 'App.tsx'] as const;

// 不合格文案黑名单：命中任意一个，测试失败。
// 规则来源：产品对齐——不循证的功效声明（中医式/保健品式）、
// 处方式剂量建议、绑定生理结果的承诺，都不允许出现在用户可见文案里。
// 调整词表请先和产品（用户）对齐。
const BANNED_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /温经|散寒|宫寒|气血/, reason: '中医式功效声明，缺乏循证依据' },
  { pattern: /抗炎/, reason: '"抗炎"是保健品式功效话术，容易构成功效承诺' },
  { pattern: /支持排卵|调节排卵/, reason: '绑定生理结果的承诺' },
  { pattern: /激素平衡|调节激素|平衡激素/, reason: '激素类功效承诺' },
  { pattern: /调节甲状腺/, reason: '甲状腺相关建议对疾病人群有风险' },
  { pattern: /缓解痛经/, reason: '痛经相关功效声明（补剂/食物不得宣称疗效）' },
  { pattern: /预防暴饮暴食/, reason: '进食行为相关功效承诺' },
  { pattern: /改善睡眠|改善情绪|情绪稳定/, reason: '情绪/睡眠类功效承诺' },
  { pattern: /提升铁蛋白/, reason: '体检指标类功效承诺' },
  { pattern: /\d+\s*g[\/每]?天/, reason: '处方式剂量建议（如 "3-5g/天"）' },
  { pattern: /\d+mg/, reason: '处方式剂量建议（如 "400mg"）' },
  { pattern: /训练后\d+分钟内/, reason: '处方式时机建议（如 "45分钟内补充"）' },
  { pattern: /冷水暴露/, reason: '非常规身体干预建议' },
  { pattern: /备孕支持/, reason: '生育相关功效承诺' },
];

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

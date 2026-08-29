# CycleFlow Diet and Supplement Minimum-Risk Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将首页饮食和补剂模块改成不做疾病、周期或剂量推断的日常参考与用户自有补剂记录，同时用自动化测试阻止旧风险文案回归。

**Architecture:** 保持 `App.tsx` 的现有单文件页面结构，只新增一个纯函数模块负责把用户补剂库存映射为展示记录。饮食继续使用 `PHASES` 和现有 12 套三餐，特殊健康状态只提供 `dietNotice`，不覆盖菜单；内容策略测试拦截固定时间、固定克数、主动补剂和强周期功效表述。

**Tech Stack:** React 19、TypeScript 5.8、Node test runner、Vite 6、现有 localStorage 数据结构

---

## File map

- Create `src/supplements.ts`: 将用户已有补剂标识按原顺序映射为 `{ key, name }`，未知标识回退原文本。
- Create `src/diet-supplement-safety.test.ts`: 验证库存映射、数据库无推荐元数据、特殊状态不覆盖三餐和经量文案边界。
- Modify `src/constants.ts`: 删除周期补剂和补剂推荐元数据；把特殊状态饮食覆盖改为安全提示；收紧四阶段饮食文案。
- Modify `src/App.tsx`: 取消补剂服用时段，更新模块标题、提示、套餐理由、运动后蛋白质和洞察文案。
- Modify `src/content-policy.test.ts`: 扩充固定分钟、固定蛋白克数、旧标题、主动补剂和强阶段归因规则。

### Task 1: Install dependencies and confirm the isolated baseline

**Files:**
- Verify: `package-lock.json`
- Verify: `package.json`

- [ ] **Step 1: Install the locked dependencies**

Run `npm.cmd ci`.

Expected: exit 0, create `node_modules`, and leave `package-lock.json` unchanged.

- [ ] **Step 2: Run baseline verification**

Run:

```powershell
npm.cmd test
npm.cmd run lint
```

Expected: both commands exit 0 before production changes.

### Task 2: Make supplements a user-owned record

**Files:**
- Create: `src/supplements.ts`
- Create: `src/diet-supplement-safety.test.ts`
- Modify: `src/constants.ts:3-347`
- Modify: `src/App.tsx:5-10,629-652,2230-2246,3137-3254`

- [ ] **Step 1: Write the failing tests**

Create `src/diet-supplement-safety.test.ts`:

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { SUPPLEMENT_DATABASE } from './constants';
import { resolveOwnedSupplements } from './supplements';

test('owned supplements keep inventory order and preserve unknown legacy identifiers', () => {
  assert.deepEqual(
    resolveOwnedSupplements(['magnesium', 'legacy-custom', 'vitamin-d3']),
    [
      { key: 'magnesium', name: '镁片' },
      { key: 'legacy-custom', name: 'legacy-custom' },
      { key: 'vitamin-d3', name: '维生素D3' },
    ],
  );
});

test('supplement metadata cannot encode recommendation filters or timing', () => {
  for (const supplement of Object.values(SUPPLEMENT_DATABASE)) {
    assert.deepEqual(Object.keys(supplement), ['name']);
  }
});
```

- [ ] **Step 2: Verify the red state**

Run `node --import tsx --test src/diet-supplement-safety.test.ts`.

Expected: FAIL because `./supplements` does not exist and the current database has recommendation/timing fields.

- [ ] **Step 3: Add the inventory resolver**

Create `src/supplements.ts`:

```ts
import { SUPPLEMENT_DATABASE } from './constants';

export type OwnedSupplementRecord = {
  key: string;
  name: string;
};

export function resolveOwnedSupplements(ownedSupplementIds: string[]): OwnedSupplementRecord[] {
  return ownedSupplementIds.map((key) => ({
    key,
    name: SUPPLEMENT_DATABASE[key]?.name ?? key,
  }));
}
```

- [ ] **Step 4: Remove recommendation metadata**

Remove `supplements: string[]` from the `PHASES` type and delete the `supplements` property from all four phase objects. Replace `SUPPLEMENT_DATABASE` with:

```ts
export const SUPPLEMENT_DATABASE: Record<string, { name: string }> = {
  'vitamin-d3': { name: '维生素D3' },
  creatine: { name: '肌酸' },
  omega3: { name: 'Omega-3' },
  iron: { name: '铁剂' },
  magnesium: { name: '镁片' },
  calcium: { name: '钙' },
  'vitamin-b': { name: '维生素B群' },
  probiotics: { name: '益生菌' },
  'vitamin-c': { name: '维生素C' },
  zinc: { name: '锌' },
  coq10: { name: '辅酶Q10' },
  'folic-acid': { name: '叶酸' },
  collagen: { name: '胶原蛋白' },
  melatonin: { name: '褪黑素' },
  'evening-primrose': { name: '月见草油' },
  ashwagandha: { name: '南非醉茄' },
};
```

- [ ] **Step 5: Use the inventory resolver in App**

Add:

```ts
import { resolveOwnedSupplements, type OwnedSupplementRecord } from './supplements';
```

Replace the dynamic filtering IIFE with:

```ts
const computedSupplements = resolveOwnedSupplements(profile?.mySupplements ?? []);
```

Replace the supplement module with:

```tsx
<ModuleCard title="我的补剂记录" icon={<Pill className="w-5 h-5" />} subtitle="Supplement log" index={1}>
  <p className="text-xs text-gray-500 mb-4 bg-gray-50 rounded-lg px-3 py-2 leading-relaxed">
    这里仅记录你已在使用的补剂，不代表 App 建议开始、停用或调整服法。请以产品标签或医生、药师的建议为准。
  </p>
  {interventionState?.active ? (
    <div className="p-4 bg-purple-50 rounded-xl border border-purple-100">
      <p className="text-sm leading-relaxed text-purple-900">
        干预记录期间不提供日常补剂打卡。补剂可能与药物或个人健康状况相互影响，请先向医生或药师确认。
      </p>
    </div>
  ) : computedSupplements.length === 0 ? (
    <p className="text-sm text-gray-500">在设置中添加你已在使用的补剂，方便记录每日使用情况。</p>
  ) : (
    <SupplementList
      supplements={computedSupplements}
      supplementLogs={supplementLogs}
      todayStr={todayStr}
      onToggle={handleToggleSupplement}
    />
  )}
</ModuleCard>
```

- [ ] **Step 6: Remove timing UI from SupplementList**

Change the prop type to `supplements: OwnedSupplementRecord[]`. Delete `timingOrder`, `selectedTiming`, `groupedByTiming`, `activeTimings`, `activeTiming`, the four timing buttons, and the `sup.timing` label. Render the same existing supplement button with:

```tsx
<div className="mt-2 space-y-2">
  {supplements.map((sup) => {
    const isChecked = supplementLogs.find(
      (log) => log.date === todayStr && log.supplement === sup.name
    )?.checked || false;
    const emoji = supplementEmoji[sup.name] || '💊';
    return (
      <motion.button
        key={sup.key}
        type="button"
        onClick={() => onToggle(sup.name, !isChecked)}
        whileTap={{ scale: 0.98 }}
        className={cn(
          'w-full min-h-[68px] rounded-2xl border px-3 py-3 text-left transition-all flex items-center gap-3',
          isChecked
            ? 'bg-[#87A878]/12 border-[#87A878]/30'
            : 'bg-white border-black/5 hover:border-[#87A878]/25'
        )}
      >
        <span className="relative w-8 h-10 flex-shrink-0">
          <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-7 h-8 rounded-b-lg bg-gradient-to-b from-amber-200 to-amber-400 border border-amber-500/30 flex items-center justify-center shadow-sm">
            <span className="text-sm">{emoji}</span>
          </span>
          <motion.span
            animate={isChecked ? { y: 0, rotate: 0 } : { y: -4, rotate: -18 }}
            transition={{ type: 'spring', stiffness: 300, damping: 16 }}
            className="absolute top-0 left-1/2 -translate-x-1/2 w-5 h-2.5 rounded-t-sm bg-gray-100 border border-gray-300"
            style={{ originX: 0, originY: 1 }}
          />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium text-gray-800">{sup.name}</span>
        </span>
        <span className={cn(
          'w-7 h-7 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors',
          isChecked ? 'bg-[#87A878] border-[#87A878] text-white' : 'bg-gray-50 border-gray-200 text-transparent'
        )}>
          <Check className="w-4 h-4" />
        </span>
      </motion.button>
    );
  })}
</div>
```

Change `Today stack` to `今日记录`; keep the existing progress calculation and progress card.

- [ ] **Step 7: Verify and commit**

Run:

```powershell
node --import tsx --test src/diet-supplement-safety.test.ts
npm.cmd run lint
git add src/supplements.ts src/diet-supplement-safety.test.ts src/constants.ts src/App.tsx
git commit -m "fix: make supplements inventory-only records"
```

Expected: tests and TypeScript pass; one focused commit is created.

### Task 3: Make phase food general and condition notices non-prescriptive

**Files:**
- Modify: `src/diet-supplement-safety.test.ts`
- Modify: `src/constants.ts:26-207,350-399`
- Modify: `src/App.tsx:621-627,2209-2227,3496-3595`

- [ ] **Step 1: Add failing diet-boundary tests**

Change the constants import to:

```ts
import { PHASES, SPECIAL_CONDITIONS, SUPPLEMENT_DATABASE } from './constants';
```

Append:

```ts
test('special health conditions provide a notice without replacing phase meals', () => {
  for (const condition of Object.values(SPECIAL_CONDITIONS)) {
    assert.equal('dietOverride' in condition, false);
    assert.equal(typeof condition.dietNotice, 'string');
    assert.ok(condition.dietNotice.length > 20);
  }
});

test('menstrual iron copy stays conditional when the app has no flow input', () => {
  assert.match(PHASES.Menstrual.diet, /如果你经量偏多/);
  assert.match(PHASES.Menstrual.diet, /不要自行服铁剂/);
});
```

- [ ] **Step 2: Verify the red state**

Run `node --import tsx --test src/diet-supplement-safety.test.ts`.

Expected: FAIL because conditions still have `dietOverride` and menstrual copy lacks the explicit iron boundary.

- [ ] **Step 3: Replace the four phase diet strings**

Use:

```ts
Menstrual: '经期可以优先考虑规律、温和、好消化的一餐。如果你经量偏多，可以留意红肉、豆类、深绿叶菜等含铁食物；持续乏力、头晕或经量明显增加时，建议就医评估，不要自行服铁剂。',
Follicular: '主食、蛋白质来源和蔬果搭配起来，就是一顿均衡的日常餐；想吃清爽些，可以选择鸡蛋、豆类、鱼禽和当季蔬果。',
Ovulatory: '照常安排主食、蛋白质来源和蔬果即可；鱼类、豆类、坚果和多样蔬菜都可以按喜好轮换。',
Luteal: '部分人在这几天会感觉食欲变化。可以把全谷物或薯类、蛋奶豆鱼肉和蔬菜搭配在一起，按自己的饥饿感规律进食。',
```

Assign each string to the matching phase's existing `diet` property and leave unrelated phase fields unchanged.

- [ ] **Step 4: Replace condition diet overrides with notices**

Delete each `dietOverride` object and add:

```ts
// pcos
dietNotice: '没有一种固定饮食适合所有 PCOS 用户。优先选择能够长期坚持的均衡饮食；如有血糖、体重或其他个体化目标，请咨询医生或注册营养师。',

// endometriosis
dietNotice: '均衡饮食不能替代子宫内膜异位症的诊断与治疗；疼痛或消化症状影响生活时，请咨询医生或注册营养师。',

// perimenopause
dietNotice: '围绝经期的周期可能不规律，不需要按 App 阶段切换饮食。保持规律均衡；如需调整蛋白质或其他营养摄入，请由医生或注册营养师评估。',
```

Keep `workoutOverride` and `notes` unchanged.

- [ ] **Step 5: Always use phase food and display the condition notice separately**

Replace diet resolution with:

```ts
const activeDiet = currentPhase.diet;
const dietNotice = specialCondition !== 'none'
  ? SPECIAL_CONDITIONS[specialCondition].dietNotice
  : null;
```

Change the card title and content to:

```tsx
<ModuleCard title="今天怎么吃" icon={<Utensils className="w-5 h-5" />} subtitle="Daily meals" index={0}>
  {interventionState?.active ? (
    <div className="p-4 bg-purple-50 rounded-xl border border-purple-100">
      <p className="text-sm leading-relaxed text-purple-900">
        干预记录期间优先遵循医生或药师给你的方案。饮食保持日常、规律即可；如有恶心、头痛或其他不适，请及时咨询专业人员。
      </p>
    </div>
  ) : (
    <>
      <p className="text-sm leading-relaxed text-gray-700 mb-4">{activeDiet}</p>
      {dietNotice && (
        <p className="text-xs text-indigo-700 mb-4 bg-indigo-50 rounded-lg px-3 py-2 leading-relaxed">
          {dietNotice}
        </p>
      )}
      <MealPlanDisplay phase={currentPhaseKey} />
    </>
  )}
</ModuleCard>
```

- [ ] **Step 6: Replace all 12 meal reasons**

Keep the item arrays and replace the `reason` values with:

```ts
Menstrual: {
  breakfast: '热粥容易入口；鸡蛋提供蛋白质，蓝莓也能补充水果和膳食纤维',
  lunch: '牛肉和菠菜都是含铁食物，番茄提供维生素C；如果经量偏多，可以把这类食物纳入日常搭配',
  dinner: '鲈鱼提供蛋白质，红薯是主食，配一份西兰花让这餐更完整',
},
Follicular: {
  breakfast: '吐司、鸡蛋和水果组合了主食、蛋白质与水果，也可以按食量调整份量',
  lunch: '鸡胸肉和鹰嘴豆提供蛋白质，黄瓜和其他蔬菜可以增加这餐的食物多样性',
  dinner: '三文鱼提供蛋白质和脂肪，荞麦面作为主食，再配一份蔬菜就是一餐',
},
Ovulatory: {
  breakfast: '酸奶提供蛋白质，坚果提供脂肪，草莓补充水果；不喝奶也可以换成无糖豆浆',
  lunch: '三文鱼、牛油果和多样蔬菜组成一餐；按饥饿感再搭配米饭、面包或薯类',
  dinner: '虾仁提供蛋白质，玉米可以作为主食的一部分，再配芦笋或其他喜欢的蔬菜',
},
Luteal: {
  breakfast: '燕麦是全谷物，搭配水果和坚果，适合想吃一顿简单早餐的时候',
  lunch: '红薯、鸡蛋和时蔬组合了主食、蛋白质与蔬菜；食欲变化时也可以按饥饿感增减份量',
  dinner: '鸡肉提供蛋白质，小米粥作为主食，搭配胡萝卜或其他蔬菜，温热也容易入口',
},
```

Change `Phase fit` to `Meal idea`. Replace the bottom notice with:

```tsx
<p className="mt-2 px-1 text-[10px] text-gray-400 leading-relaxed">
  以上是日常饮食参考，不构成医疗或个体化营养建议；身体不适或有特殊健康状况时，请咨询医生或注册营养师。
</p>
```

- [ ] **Step 7: Verify and commit**

Run:

```powershell
node --import tsx --test src/diet-supplement-safety.test.ts
npm.cmd run lint
git add src/diet-supplement-safety.test.ts src/constants.ts src/App.tsx
git commit -m "fix: make diet guidance general and conditional"
```

Expected: focused tests and TypeScript pass; one focused commit is created.

### Task 4: Block and replace fixed nutrition and strong phase claims

**Files:**
- Modify: `src/content-policy.test.ts:9-38`
- Modify: `src/App.tsx:654-660,1046-1053,1099-1105,3019-3028`

- [ ] **Step 1: Strengthen content-policy rules**

Replace the nutrition exception comment with:

```ts
// - 面向普通用户的运动后固定分钟和固定蛋白质克数：不允许；
// - 补剂只做用户自有记录，不主动建议增加；
// - 周期阶段不能被写成减脂或增肌的特殊窗口。
```

Replace the old training-time rule and add:

```ts
{ pattern: /训练后[^\n]{0,16}\d+\s*(?:分钟|min)/i, reason: '固定运动后补充窗口不适合作为通用建议' },
{ pattern: /蛋白质[^\n]{0,50}\d+(?:\.\d+)?\s*(?:[-–—~～至]\s*\d+(?:\.\d+)?)?\s*(?:g|克)/i, reason: '固定蛋白质克数需要个体化评估' },
{ pattern: /增加镁元素的补充|建议[^。\n]{0,20}(?:增加|补充)[^。\n]{0,12}(?:镁片|镁元素|铁剂|补剂)/, reason: 'App 不主动建议用户增加补剂' },
{ pattern: /卵泡期[^。\n]{0,40}(?:代谢较高|减脂的好时机|肌肉合成效率更高)/, reason: '周期阶段不应被表述为减脂或增肌窗口' },
{ pattern: /精准(?:饮食地图|补剂清单)/, reason: '模块不应暗示精准个体化推荐' },
```

Keep all unrelated existing blacklist entries.

- [ ] **Step 2: Verify the policy test is red**

Run `node --import tsx --test src/content-policy.test.ts`.

Expected: FAIL on the existing protein ranges, follicular fat-loss/muscle-gain claims, and magnesium recommendation.

- [ ] **Step 3: Replace fitness-goal protein copy**

Use:

```ts
const fitnessGoalNote = (() => {
  const mealTimingNote = '训练后不必卡固定时间。正常在接下来的一餐安排蛋、奶、鱼、肉、豆制品等含蛋白质食物即可；一天整体吃够、分散到各餐，比精确计算训练后多少分钟更重要。';
  if (fitnessGoal === 'lose_fat')
    return `减脂目标：${mealTimingNote}也别为了短期体重变化过度节食。`;
  if (fitnessGoal === 'build_muscle')
    return `增肌目标：${mealTimingNote}如果经常进行力量训练，蛋白质需求会受到体重、训练量和日常饮食影响；需要具体克数时，建议请注册营养师评估。`;
  return null;
})();
```

- [ ] **Step 4: Replace weight and mood alerts**

Use:

```ts
message: '体重变化更适合看长期趋势。继续保持规律饮食和适合自己的活动节奏，别因为单次波动过度节食。'
```

and:

```ts
message: '你在连续三个黄体后期记录到情绪低落。可以先留意睡眠、压力和日常饮食；如果反复影响生活，建议咨询医生，不要仅凭这条提示改变补剂使用。'
```

- [ ] **Step 5: Replace WeightTrend phase-window claims**

Use:

```ts
if (fitnessGoal === 'lose_fat' && phase === 'Follicular') {
  return '体重变化更适合看长期趋势；保持规律饮食和稳定训练，不需要根据周期阶段额外限制饮食。';
}
if (fitnessGoal === 'build_muscle' && (phase === 'Follicular' || phase === 'Ovulatory')) {
  return '增肌进展会受到训练、饮食、睡眠和个体差异共同影响；保持稳定计划，比追逐某个周期阶段更重要。';
}
```

- [ ] **Step 6: Verify and commit**

Run:

```powershell
node --import tsx --test src/content-policy.test.ts src/diet-supplement-safety.test.ts
npm.cmd run lint
git add src/content-policy.test.ts src/App.tsx
git commit -m "fix: remove fixed nutrition and phase-window claims"
```

Expected: policy tests, unit tests, and TypeScript pass; one focused commit is created.

### Task 5: Full verification

**Files:**
- Verify: `src/App.tsx`
- Verify: `src/constants.ts`
- Verify: `src/supplements.ts`
- Verify: `src/diet-supplement-safety.test.ts`
- Verify: `src/content-policy.test.ts`
- Verify generated: `dist/`

- [ ] **Step 1: Run all automated checks**

Run:

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

Expected: all tests pass, TypeScript reports no diagnostics, and Vite writes `dist/`.

- [ ] **Step 2: Search source and build output for retired copy**

Run:

```powershell
rg -n "训练后\s*45\s*分钟|35\s*(克|g)\s*蛋白质|精准饮食地图|精准补剂清单" src dist
```

Expected: no matches; `rg` exits 1.

- [ ] **Step 3: Confirm the final diff is scoped and clean**

Run:

```powershell
git status --short
git diff --check
git log --oneline main..HEAD
```

Expected: only planned files and commits appear, with no whitespace errors or unrelated worktree changes.

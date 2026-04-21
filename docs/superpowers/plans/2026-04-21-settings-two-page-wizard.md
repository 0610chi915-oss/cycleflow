# Settings Two-Page Wizard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将设置页拆成两页 step wizard，移除补剂库/改善问题的折叠交互，并在顶部加填写完整度提示文案。

**Architecture:** 仅修改 `src/App.tsx` 中的 `SettingsModal` 组件。新增 `step: 1 | 2` state 控制分页；移除 `showSupplementPicker` / `showImprovementPicker` state；顶部根据已填字段数量显示完整度文案。

**Tech Stack:** React, TypeScript, Tailwind CSS, motion/react (framer-motion)

---

## File Map

| File | Action | What changes |
|------|--------|--------------|
| `src/App.tsx` | Modify | `SettingsModal` 组件内部：state、布局、导航按钮、完整度文案 |

---

### Task 1: 移除折叠 state，补剂库和改善问题默认全部展示

**Files:**
- Modify: `src/App.tsx` — `SettingsModal` 组件

- [ ] **Step 1: 删除 `showSupplementPicker` 和 `showImprovementPicker` state**

在 `SettingsModal` 函数体内，找到并删除这两行：
```tsx
const [showSupplementPicker, setShowSupplementPicker] = useState(false);
const [showImprovementPicker, setShowImprovementPicker] = useState(false);
```

- [ ] **Step 2: 替换补剂库区块 — 移除折叠按钮，直接展示网格**

找到补剂库的 `<div>` 块（label "我的补剂库"），将折叠按钮和条件渲染替换为始终展示的网格：

```tsx
<div>
  <label className="block text-sm font-medium text-gray-700 mb-2">我的补剂库</label>
  <div className="flex flex-wrap gap-2 mb-3">
    {mySupplements.map((sup, idx) => (
      <span key={idx} className="bg-[#5A5A40]/10 text-[#5A5A40] px-3 py-1 rounded-full text-sm flex items-center gap-1">
        {SUPPLEMENT_DATABASE[sup]?.name || sup}
        <button onClick={() => setMySupplements(mySupplements.filter((_, i) => i !== idx))} className="hover:text-red-600">
          <X className="w-3 h-3" />
        </button>
      </span>
    ))}
  </div>
  <div className="grid grid-cols-2 gap-2">
    {Object.entries(SUPPLEMENT_DATABASE).map(([key, sup]) => (
      <button
        key={key}
        onClick={() => {
          if (!mySupplements.includes(key)) {
            setMySupplements([...mySupplements, key]);
          }
        }}
        disabled={mySupplements.includes(key)}
        className={cn(
          "text-xs p-2 rounded-lg border transition-colors text-left",
          mySupplements.includes(key)
            ? "bg-gray-100 text-gray-400 border-gray-200"
            : "bg-white border-gray-200 hover:border-[#5A5A40] hover:bg-[#5A5A40]/5"
        )}
      >
        {sup.name}
      </button>
    ))}
  </div>
</div>
```

- [ ] **Step 3: 替换改善问题区块 — 移除折叠按钮，直接展示网格**

找到改善问题的 `<div>` 块（label "我想改善的问题"），替换为：

```tsx
<div>
  <label className="block text-sm font-medium text-gray-700 mb-2">我想改善的问题</label>
  <div className="flex flex-wrap gap-2 mb-3">
    {improvementGoals.map((goal, idx) => (
      <span key={idx} className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-sm flex items-center gap-1">
        {IMPROVEMENT_GOALS[goal as keyof typeof IMPROVEMENT_GOALS] || goal}
        <button onClick={() => setImprovementGoals(improvementGoals.filter((_, i) => i !== idx))} className="hover:text-red-600">
          <X className="w-3 h-3" />
        </button>
      </span>
    ))}
  </div>
  <div className="grid grid-cols-2 gap-2">
    {Object.entries(IMPROVEMENT_GOALS).map(([key, label]) => (
      <button
        key={key}
        onClick={() => {
          if (!improvementGoals.includes(key)) {
            setImprovementGoals([...improvementGoals, key]);
          }
        }}
        disabled={improvementGoals.includes(key)}
        className={cn(
          "text-xs p-2 rounded-lg border transition-colors",
          improvementGoals.includes(key)
            ? "bg-gray-100 text-gray-400 border-gray-200"
            : "bg-white border-gray-200 hover:border-emerald-500 hover:bg-emerald-50"
        )}
      >
        {label}
      </button>
    ))}
  </div>
</div>
```

- [ ] **Step 4: 验证页面可正常渲染，补剂和目标网格直接可见**

打开设置页，确认补剂库和改善问题的所有选项直接展示，无需点击"添加"按钮。

---

### Task 2: 添加 step state，拆分两页内容

**Files:**
- Modify: `src/App.tsx` — `SettingsModal` 组件

- [ ] **Step 1: 在 `SettingsModal` 函数体顶部添加 `step` state**

在现有 state 声明之后添加：
```tsx
const [step, setStep] = useState<1 | 2>(1);
```

- [ ] **Step 2: 将现有 `<div className="space-y-5">` 内容拆成两页**

用 `step === 1` / `step === 2` 条件渲染替换原来的单一 `space-y-5` 容器。完整替换如下：

```tsx
{/* Page 1: 基础信息 */}
{step === 1 && (
  <div className="space-y-5">
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">上次月经开始日期</label>
      <input
        type="date"
        value={startDate}
        onChange={(e) => setStartDate(e.target.value)}
        className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20"
      />
    </div>

    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">平均周期长度 (天)</label>
      <input
        type="number"
        value={cycleLength}
        onChange={(e) => setCycleLength(e.target.value)}
        className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20"
      />
    </div>

    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">年龄 (可选)</label>
      <div className="flex gap-2 mb-3">
        <button
          type="button"
          onClick={() => setAgeInputMode('slider')}
          className={cn(
            'flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
            ageInputMode === 'slider'
              ? 'bg-[#5A5A40] text-white'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          )}
        >
          滑动选择
        </button>
        <button
          type="button"
          onClick={() => setAgeInputMode('birthdate')}
          className={cn(
            'flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
            ageInputMode === 'birthdate'
              ? 'bg-[#5A5A40] text-white'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          )}
        >
          出生日期
        </button>
      </div>
      {ageInputMode === 'slider' ? (
        <>
          <input
            type="range"
            min="15"
            max="55"
            value={age}
            onChange={(e) => setAge(parseInt(e.target.value))}
            className="w-full"
          />
          <div className="text-center text-2xl font-serif text-gray-700 mt-2">{age} 岁</div>
        </>
      ) : (
        <>
          <input
            type="date"
            value={birthdate}
            onChange={(e) => handleBirthdateChange(e.target.value)}
            max={new Date().toISOString().split('T')[0]}
            className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20"
          />
          {birthdate && (
            <div className="text-center text-2xl font-serif text-gray-700 mt-2">{age} 岁</div>
          )}
        </>
      )}
    </div>

    <button
      onClick={() => setStep(2)}
      className="w-full bg-[#5A5A40] text-white rounded-xl py-4 font-medium mt-4 hover:bg-[#4a4a35] transition-colors"
    >
      下一步：个性化设置 →
    </button>
  </div>
)}

{/* Page 2: 个性化设置 */}
{step === 2 && (
  <div className="space-y-5">
    {/* 补剂库 — 始终展开 */}
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">我的补剂库</label>
      <div className="flex flex-wrap gap-2 mb-3">
        {mySupplements.map((sup, idx) => (
          <span key={idx} className="bg-[#5A5A40]/10 text-[#5A5A40] px-3 py-1 rounded-full text-sm flex items-center gap-1">
            {SUPPLEMENT_DATABASE[sup]?.name || sup}
            <button onClick={() => setMySupplements(mySupplements.filter((_, i) => i !== idx))} className="hover:text-red-600">
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(SUPPLEMENT_DATABASE).map(([key, sup]) => (
          <button
            key={key}
            onClick={() => {
              if (!mySupplements.includes(key)) {
                setMySupplements([...mySupplements, key]);
              }
            }}
            disabled={mySupplements.includes(key)}
            className={cn(
              "text-xs p-2 rounded-lg border transition-colors text-left",
              mySupplements.includes(key)
                ? "bg-gray-100 text-gray-400 border-gray-200"
                : "bg-white border-gray-200 hover:border-[#5A5A40] hover:bg-[#5A5A40]/5"
            )}
          >
            {sup.name}
          </button>
        ))}
      </div>
    </div>

    {/* 改善问题 — 始终展开 */}
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">我想改善的问题</label>
      <div className="flex flex-wrap gap-2 mb-3">
        {improvementGoals.map((goal, idx) => (
          <span key={idx} className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-sm flex items-center gap-1">
            {IMPROVEMENT_GOALS[goal as keyof typeof IMPROVEMENT_GOALS] || goal}
            <button onClick={() => setImprovementGoals(improvementGoals.filter((_, i) => i !== idx))} className="hover:text-red-600">
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(IMPROVEMENT_GOALS).map(([key, label]) => (
          <button
            key={key}
            onClick={() => {
              if (!improvementGoals.includes(key)) {
                setImprovementGoals([...improvementGoals, key]);
              }
            }}
            disabled={improvementGoals.includes(key)}
            className={cn(
              "text-xs p-2 rounded-lg border transition-colors",
              improvementGoals.includes(key)
                ? "bg-gray-100 text-gray-400 border-gray-200"
                : "bg-white border-gray-200 hover:border-emerald-500 hover:bg-emerald-50"
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>

    {/* 运动目标 */}
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">运动目标</label>
      <select
        value={fitnessGoal}
        onChange={(e) => setFitnessGoal(e.target.value as FitnessGoal)}
        className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20"
      >
        <option value="maintain">保持健康</option>
        <option value="lose_fat">减脂</option>
        <option value="build_muscle">增肌</option>
      </select>
    </div>

    {/* 特殊关怀 */}
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-3">特殊状态（可选）</label>
      <div className="space-y-3">
        {[
          { value: 'none', title: '无特殊状态', symptoms: ['月经周期规律，无明显不适'] },
          { value: 'pcos', title: '多囊卵巢综合征 PCOS', symptoms: ['月经不规律或长期不来', '体毛较多、痤疮明显', '体重容易增加难以减少', '曾被医生诊断或怀疑'] },
          { value: 'endometriosis', title: '子宫内膜异位症', symptoms: ['经期疼痛剧烈，需要止痛药', '非经期也有盆腔疼痛', '性交时疼痛', '曾被医生诊断或怀疑'] },
          { value: 'perimenopause', title: '围绝经期', symptoms: ['月经开始不规律', '潮热、夜间盗汗', '睡眠变差、情绪波动明显', '年龄在 40 岁以上'] },
        ].map((condition) => (
          <button
            key={condition.value}
            type="button"
            onClick={() => setSpecialCondition(condition.value as SpecialCondition)}
            className={cn(
              'w-full text-left p-4 rounded-xl border-2 transition-all',
              specialCondition === condition.value
                ? 'border-[#5A5A40] bg-[#5A5A40]/5'
                : 'border-gray-200 bg-white hover:border-gray-300'
            )}
          >
            <div className="flex items-start justify-between mb-2">
              <h3 className="font-medium text-gray-900">{condition.title}</h3>
              <div className={cn('w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0', specialCondition === condition.value ? 'border-[#5A5A40] bg-[#5A5A40]' : 'border-gray-300')}>
                {specialCondition === condition.value && <Check className="w-3 h-3 text-white" />}
              </div>
            </div>
            <ul className="space-y-1">
              {condition.symptoms.map((symptom, idx) => (
                <li key={idx} className="text-xs text-gray-600 flex items-start">
                  <span className="mr-1.5 mt-0.5">•</span>
                  <span>{symptom}</span>
                </li>
              ))}
            </ul>
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-500 mt-3 text-center">以上仅供自查参考，如有疑问请咨询医生</p>
    </div>

    {/* 底部导航 */}
    <div className="flex gap-3 mt-4">
      <button
        onClick={() => setStep(1)}
        className="flex-1 bg-gray-100 text-gray-700 rounded-xl py-4 font-medium hover:bg-gray-200 transition-colors"
      >
        ← 上一步
      </button>
      <button
        onClick={handleSave}
        className="flex-2 flex-grow bg-[#5A5A40] text-white rounded-xl py-4 font-medium hover:bg-[#4a4a35] transition-colors"
      >
        保存设置
      </button>
    </div>
  </div>
)}
```

- [ ] **Step 3: 验证两页切换正常，保存功能正常**

- 打开设置，确认默认显示第一页（日期、周期、年龄）
- 点击"下一步"，确认跳转到第二页（补剂、改善问题、运动目标、特殊状态）
- 点击"上一步"，确认返回第一页
- 在第二页点击"保存设置"，确认数据正确保存并关闭弹窗

---

### Task 3: 顶部添加填写完整度提示文案

**Files:**
- Modify: `src/App.tsx` — `SettingsModal` 组件

- [ ] **Step 1: 在 `SettingsModal` 函数体内添加完整度计算逻辑**

在 `handleSave` 函数之前添加：

```tsx
const completionItems = [
  { label: '经期日期', done: !!startDate },
  { label: '周期天数', done: !!cycleLength && parseInt(cycleLength) > 0 },
  { label: '年龄', done: !!age },
  { label: '补剂库', done: mySupplements.length > 0 },
  { label: '改善目标', done: improvementGoals.length > 0 },
];
const completedCount = completionItems.filter(i => i.done).length;
const totalCount = completionItems.length;

const completionText = (() => {
  if (completedCount === totalCount) return '资料已填写完整，建议定期更新 ✓';
  if (step === 1) {
    const page1Done = completionItems.slice(0, 3).filter(i => i.done).length;
    if (page1Done < 2) return `基础信息填写中（${page1Done}/3）`;
    return `基础信息已完成，继续完善个性化设置`;
  }
  return `已完成 ${completedCount}/${totalCount} 项，个性化设置越完整，建议越精准`;
})();
```

- [ ] **Step 2: 在 Modal 标题下方、内容区上方插入完整度提示**

找到 `<div className="flex justify-between items-center mb-6">` 块，在其后、`{step === 1 && ...}` 之前插入：

```tsx
{/* 完整度提示 */}
<div className="mb-5 px-4 py-3 bg-[#5A5A40]/5 rounded-xl flex items-center justify-between">
  <p className="text-xs text-[#5A5A40] leading-relaxed">{completionText}</p>
  <div className="flex gap-1 ml-3 flex-shrink-0">
    {[1, 2].map(s => (
      <div
        key={s}
        className={cn(
          "h-1.5 w-8 rounded-full transition-colors",
          step >= s ? "bg-[#5A5A40]" : "bg-gray-200"
        )}
      />
    ))}
  </div>
</div>
```

- [ ] **Step 3: 验证完整度文案随填写状态动态变化**

- 初次打开设置（无数据）：应显示"基础信息填写中（0/3）"
- 填写日期和周期后：应显示"基础信息已完成，继续完善个性化设置"
- 切换到第二页并选择补剂和目标后：应显示"已完成 X/5 项，个性化设置越完整，建议越精准"
- 全部填写后：应显示"资料已填写完整，建议定期更新 ✓"
- 两个进度点：第一页时第一个点高亮，第二页时两个点都高亮

---

## Self-Review

**Spec coverage:**
- ✓ 设置页拆成两页（Task 2）
- ✓ 第一页：经期开始日期、周期天数、年龄（Task 2 Page 1）
- ✓ 第二页：补剂库、改善的问题、运动目标、特殊关怀（Task 2 Page 2）
- ✓ 补剂库移除折叠交互（Task 1 + Task 2）
- ✓ 改善问题移除折叠交互（Task 1 + Task 2）
- ✓ 顶部填写完整度提示文案（Task 3）

**Notes:**
- Task 1 的内容已被 Task 2 完全包含（Task 2 直接写了两页的完整代码）。Task 1 可作为独立验证步骤，也可直接跳到 Task 2 一次性完成。
- "体重"字段在原设置中不存在（体重是在主页面记录的日志），故不新增，仅按现有字段分配。
- `initialData` 存在时，`step` 初始化为 1，用户可从第一页开始回顾。

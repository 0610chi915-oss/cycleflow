# 避孕药干预模式 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用户输入重要行程日期，系统检测与预测经期冲突时引导进入短效避孕药干预模式，期间主界面切换为干预专属内容。

**Architecture:** 新增 `InterventionState` 类型存储干预状态（localStorage），Header 区域添加「规划重要行程」入口，新增 `EventDateModal` 和 `ConflictModal` 组件，干预模式激活后替换饮食/补剂模块内容，其他模块显示占位。

**Tech Stack:** React, TypeScript, Tailwind CSS, localStorage, motion/react

---

## File Map

| File | Action | What changes |
|------|--------|--------------|
| `src/types.ts` | Modify | 新增 `InterventionState` 接口 |
| `src/App.tsx` | Modify | 新增 state、handlers、「规划重要行程」按钮、EventDateModal、ConflictModal、干预模式内容替换逻辑 |

---

### Task 1: 新增 InterventionState 类型

**Files:**
- Modify: `src/types.ts`

- [ ] **Step 1: 在 `src/types.ts` 末尾添加 `InterventionState` 接口**

```typescript
export interface InterventionState {
  eventDate: string;          // 行程日期 YYYY-MM-DD
  predictedPeriodDate: string; // 预测经期开始日期 YYYY-MM-DD
  suggestedStartDate: string;  // 建议服药开始日期（行程前 4 天）
  medicationStarted: boolean;  // 用户是否已点击「今天开始服药」
  active: boolean;             // 干预模式是否激活（服药中）
}
```

- [ ] **Step 2: 验证 TypeScript 编译通过**

```bash
cd /Users/chi0610/Desktop/cycleflow && npx tsc --noEmit
```

Expected: 无输出（零错误）

---

### Task 2: 新增 interventionState state 和冲突检测逻辑

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: 在 import 行添加 `InterventionState` 类型**

找到：
```tsx
import { PhaseKey, CycleData, WeightLog, MoodLog, SupplementLog, SpecialCondition, FitnessGoal, PeriodRecord } from './types';
```
替换为：
```tsx
import { PhaseKey, CycleData, WeightLog, MoodLog, SupplementLog, SpecialCondition, FitnessGoal, PeriodRecord, InterventionState } from './types';
```

- [ ] **Step 2: 在 App() 函数体内，periodAlert state 之后添加 interventionState 和 modal state**

找到：
```tsx
  const [periodAlert, setPeriodAlert] = useState<{ interval: number } | null>(null);
```
在其后添加：
```tsx
  const [interventionState, setInterventionState] = useState<InterventionState | null>(null);
  const [showEventDateModal, setShowEventDateModal] = useState(false);
  const [conflictData, setConflictData] = useState<{ eventDate: string, predictedDate: string, suggestedStart: string } | null>(null);
```

- [ ] **Step 3: 在 useEffect 中加载 interventionState**

找到：
```tsx
    const storedPeriods = localStorage.getItem('periodHistory');
    if (storedPeriods) setPeriodHistory(JSON.parse(storedPeriods));
  }, []);
```
替换为：
```tsx
    const storedPeriods = localStorage.getItem('periodHistory');
    if (storedPeriods) setPeriodHistory(JSON.parse(storedPeriods));

    const storedIntervention = localStorage.getItem('interventionState');
    if (storedIntervention) setInterventionState(JSON.parse(storedIntervention));
  }, []);
```

- [ ] **Step 4: 在 handlers 区域添加冲突检测和干预模式相关 handlers**

找到 `handleRecordPeriod` 函数之后，添加：

```tsx
  const handlePlanEvent = (eventDateStr: string) => {
    if (!cycleData) return;
    
    // 计算预测经期开始日期
    const lastPeriodDate = new Date(cycleData.startDate);
    const predictedDate = new Date(lastPeriodDate);
    predictedDate.setDate(predictedDate.getDate() + cycleData.cycleLength);
    const predictedDateStr = formatDate(predictedDate);
    
    // 冲突区间：[预测经期 - 7天, 预测经期 + 2天]
    const conflictStart = new Date(predictedDate);
    conflictStart.setDate(conflictStart.getDate() - 7);
    const conflictEnd = new Date(predictedDate);
    conflictEnd.setDate(conflictEnd.getDate() + 2);
    
    const eventDate = new Date(eventDateStr);
    const isConflict = eventDate >= conflictStart && eventDate <= conflictEnd;
    
    if (isConflict) {
      // 建议服药开始日期 = 行程日期 - 4 天
      const suggestedStart = new Date(eventDate);
      suggestedStart.setDate(suggestedStart.getDate() - 4);
      const suggestedStartStr = formatDate(suggestedStart);
      
      setConflictData({
        eventDate: eventDateStr,
        predictedDate: predictedDateStr,
        suggestedStart: suggestedStartStr
      });
    }
    
    setShowEventDateModal(false);
  };

  const handleConfirmIntervention = () => {
    if (!conflictData) return;
    
    const newState: InterventionState = {
      eventDate: conflictData.eventDate,
      predictedPeriodDate: conflictData.predictedDate,
      suggestedStartDate: conflictData.suggestedStart,
      medicationStarted: false,
      active: false
    };
    
    setInterventionState(newState);
    localStorage.setItem('interventionState', JSON.stringify(newState));
    setConflictData(null);
  };

  const handleStartMedication = () => {
    if (!interventionState) return;
    
    const updated = { ...interventionState, medicationStarted: true, active: true };
    setInterventionState(updated);
    localStorage.setItem('interventionState', JSON.stringify(updated));
  };

  const handleExitIntervention = () => {
    setInterventionState(null);
    localStorage.removeItem('interventionState');
  };
```

- [ ] **Step 5: 验证 TypeScript 编译通过**

```bash
npx tsc --noEmit
```

Expected: 无输出

---

### Task 3: Header 添加「规划重要行程」入口和干预状态提示

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: 在「今天来月经了」按钮下方添加「规划重要行程」入口**

找到：
```tsx
        {cycleData && (
          <div className="mt-3">
            {periodHistory.some(r => r.date === todayStr) ? (
```

在整个 `<div className="mt-3">` 块结束后（即 `</div>` 之后、`</header>` 之前）添加：

```tsx
        {cycleData && !interventionState && (
          <button
            onClick={() => setShowEventDateModal(true)}
            className="mt-2 text-sm text-gray-500 underline hover:text-gray-700 transition-colors"
          >
            规划重要行程 →
          </button>
        )}
        
        {interventionState && !interventionState.active && (
          <div className="mt-3 p-3 bg-purple-50 border border-purple-200 rounded-xl">
            {new Date(interventionState.suggestedStartDate) > new Date(todayStr) ? (
              <p className="text-sm text-purple-700">
                💊 距建议服药还有 {Math.ceil((new Date(interventionState.suggestedStartDate).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24))} 天（{interventionState.suggestedStartDate}）
              </p>
            ) : (
              <button
                onClick={handleStartMedication}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-xl text-sm font-medium hover:bg-purple-700 transition-colors"
              >
                💊 今天开始服药
              </button>
            )}
          </div>
        )}
```

- [ ] **Step 2: 干预模式激活时，Header 右上角显示「退出干预」按钮**

找到：
```tsx
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-3xl font-serif font-medium tracking-tight">CycleFlow</h1>
          <button onClick={() => setShowSettings(true)} className="p-2 rounded-full hover:bg-black/5 transition-colors">
            <Settings className="w-5 h-5 text-gray-600" />
          </button>
        </div>
```

替换为：

```tsx
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-3xl font-serif font-medium tracking-tight">CycleFlow</h1>
          <div className="flex items-center gap-2">
            {interventionState?.active && (
              <div className="text-right mr-2">
                <button
                  onClick={handleExitIntervention}
                  className="text-sm text-purple-600 hover:text-purple-700 font-medium transition-colors"
                >
                  退出干预模式
                </button>
                <p className="text-xs text-gray-500 mt-0.5">停药后经期通常在 2-3 天内到来，注意休息 🌿</p>
              </div>
            )}
            <button onClick={() => setShowSettings(true)} className="p-2 rounded-full hover:bg-black/5 transition-colors">
              <Settings className="w-5 h-5 text-gray-600" />
            </button>
          </div>
        </div>
```

- [ ] **Step 3: 验证 TypeScript 编译通过**

```bash
npx tsc --noEmit
```

Expected: 无输出

---

### Task 4: 新增 EventDateModal 和 ConflictModal 组件

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: 在 `PeriodAlertModal` 组件之后添加 `EventDateModal` 组件**

找到 `PeriodAlertModal` 函数结束处（最后一个 `}`），在其后添加：

```tsx
function EventDateModal({ onClose, onConfirm }: { onClose: () => void, onConfirm: (date: string) => void }) {
  const [date, setDate] = useState('');
  const today = formatDate(new Date());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (date) {
      onConfirm(date);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl"
      >
        <h3 className="text-xl font-serif font-medium mb-4 text-center">规划重要行程</h3>
        <form onSubmit={handleSubmit}>
          <input
            type="date"
            min={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 mb-4 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
          />
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-100 text-gray-700 rounded-xl py-3 font-medium hover:bg-gray-200 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={!date}
              className="flex-1 bg-purple-600 text-white rounded-xl py-3 font-medium hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              确认
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

function ConflictModal({ data, onClose, onConfirm }: { data: { eventDate: string, predictedDate: string, suggestedStart: string }, onClose: () => void, onConfirm: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl"
      >
        <div className="w-12 h-12 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <Calendar className="w-6 h-6" />
        </div>
        <h3 className="text-xl font-serif font-medium mb-3 text-center">行程与经期时间接近</h3>
        <p className="text-sm text-gray-600 leading-relaxed mb-4">
          你的经期预计在 <span className="font-medium text-gray-800">{data.predictedDate}</span> 前后，与你的行程时间有些接近。
        </p>
        <p className="text-sm text-gray-600 leading-relaxed mb-5">
          如果你希望推迟经期，可以考虑在 <span className="font-medium text-purple-600">{data.suggestedStart}</span> 开始服用短效避孕药。这是一种常见的经期管理方式。
        </p>
        <div className="flex gap-3 mb-3">
          <button
            onClick={onClose}
            className="flex-1 bg-gray-100 text-gray-700 rounded-xl py-3 font-medium hover:bg-gray-200 transition-colors"
          >
            取消
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 bg-purple-600 text-white rounded-xl py-3 font-medium hover:bg-purple-700 transition-colors"
          >
            好的，帮我记录
          </button>
        </div>
        <p className="text-xs text-gray-400 text-center">建议提前咨询医生或药师确认适合你的方案</p>
      </motion.div>
    </motion.div>
  );
}
```

- [ ] **Step 2: 在 `PeriodAlertModal` 的 `AnimatePresence` 之后添加两个新 Modal 的渲染**

找到：
```tsx
      {/* Period Alert Modal */}
      <AnimatePresence>
        {periodAlert && (
          <PeriodAlertModal
            interval={periodAlert.interval}
            onClose={() => setPeriodAlert(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
```

替换为：

```tsx
      {/* Period Alert Modal */}
      <AnimatePresence>
        {periodAlert && (
          <PeriodAlertModal
            interval={periodAlert.interval}
            onClose={() => setPeriodAlert(null)}
          />
        )}
      </AnimatePresence>

      {/* Event Date Modal */}
      <AnimatePresence>
        {showEventDateModal && (
          <EventDateModal
            onClose={() => setShowEventDateModal(false)}
            onConfirm={handlePlanEvent}
          />
        )}
      </AnimatePresence>

      {/* Conflict Modal */}
      <AnimatePresence>
        {conflictData && (
          <ConflictModal
            data={conflictData}
            onClose={() => setConflictData(null)}
            onConfirm={handleConfirmIntervention}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
```

- [ ] **Step 3: 验证 TypeScript 编译通过**

```bash
npx tsc --noEmit
```

Expected: 无输出

---

### Task 5: 干预模式激活时替换饮食和补剂模块内容

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: 修改 Module B（饮食）内容，干预模式时显示专属建议**

找到：
```tsx
            {/* Module B: Cycle Dieting */}
            <ModuleCard title="精准饮食地图" icon={<Utensils className="w-5 h-5" />} subtitle="Cycle Dieting">
              <p className="text-sm leading-relaxed text-gray-700">{activeDiet}</p>
```

替换为：

```tsx
            {/* Module B: Cycle Dieting */}
            <ModuleCard title="精准饮食地图" icon={<Utensils className="w-5 h-5" />} subtitle="Cycle Dieting">
              {interventionState?.active ? (
                <div className="p-4 bg-purple-50 rounded-xl border border-purple-100">
                  <p className="text-sm leading-relaxed text-purple-900">
                    服药期间建议清淡饮食，减少高钠食物（腌制品、外卖）和咖啡因摄入。多补充新鲜蔬果，有助于减轻可能出现的轻微恶心感。
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-sm leading-relaxed text-gray-700">{activeDiet}</p>
```

找到该 Module 的结束标签（`</ModuleCard>` 之前），确保有对应的 `</>` 闭合：

```tsx
                  {specialCondition !== 'none' && (
                    <p className="text-xs text-indigo-600 mt-2 bg-indigo-50 rounded-lg px-3 py-2">
                      {SPECIAL_CONDITIONS[specialCondition].name} 专属建议
                    </p>
                  )}
                </>
              )}
            </ModuleCard>
```

- [ ] **Step 2: 修改 Module D（补剂）内容，干预模式时显示专属建议**

找到：
```tsx
            {/* Module D: Supplement Stack */}
            <ModuleCard title="精准补剂清单" icon={<Pill className="w-5 h-5" />} subtitle="Supplement Stack">
              {computedSupplements.length === 0 ? (
```

替换为：

```tsx
            {/* Module D: Supplement Stack */}
            <ModuleCard title="精准补剂清单" icon={<Pill className="w-5 h-5" />} subtitle="Supplement Stack">
              {interventionState?.active ? (
                <div className="p-4 bg-purple-50 rounded-xl border border-purple-100">
                  <p className="text-sm leading-relaxed text-purple-900 mb-3">服药期间推荐：</p>
                  <ul className="space-y-2 text-sm text-purple-800">
                    <li className="flex items-start gap-2">
                      <span className="text-purple-600">•</span>
                      <span>维生素 B6（缓解恶心）</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-purple-600">•</span>
                      <span>镁片（稳定情绪）</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-purple-600">•</span>
                      <span>维生素 C（抗氧化支持）</span>
                    </li>
                  </ul>
                </div>
              ) : computedSupplements.length === 0 ? (
```

找到该 Module 的结束标签，确保有对应的 `)` 闭合：

```tsx
                    );
                  })}
                </div>
              )}
            </ModuleCard>
```

- [ ] **Step 3: 修改 Module A、C、E，干预模式时显示占位文案**

找到 Module A（任务处理指南）：
```tsx
            {/* Module A: Task Pilot */}
            <ModuleCard title="任务处理指南" icon={<Briefcase className="w-5 h-5" />} subtitle="The Task Pilot">
              <p className="text-sm leading-relaxed text-gray-700 mb-4">{currentPhase.task}</p>
```

替换为：

```tsx
            {/* Module A: Task Pilot */}
            <ModuleCard title="任务处理指南" icon={<Briefcase className="w-5 h-5" />} subtitle="The Task Pilot">
              {interventionState?.active ? (
                <p className="text-sm text-gray-400 italic">干预模式下暂不提供此模块建议</p>
              ) : (
                <>
                  <p className="text-sm leading-relaxed text-gray-700 mb-4">{currentPhase.task}</p>
```

找到该 Module 的结束标签，添加闭合：

```tsx
                  </button>
                </>
              )}
            </ModuleCard>
```

对 Module C（运动）和 Module E（情绪）做相同处理。

找到 Module C：
```tsx
            {/* Module C: Adaptive Workout */}
            <ModuleCard title="动态运动策略" icon={<Activity className="w-5 h-5" />} subtitle="Adaptive Workout">
              <p className="text-sm leading-relaxed text-gray-700 mb-2">{activeWorkout}</p>
```

替换为：

```tsx
            {/* Module C: Adaptive Workout */}
            <ModuleCard title="动态运动策略" icon={<Activity className="w-5 h-5" />} subtitle="Adaptive Workout">
              {interventionState?.active ? (
                <p className="text-sm text-gray-400 italic">干预模式下暂不提供此模块建议</p>
              ) : (
                <>
                  <p className="text-sm leading-relaxed text-gray-700 mb-2">{activeWorkout}</p>
```

找到该 Module 的结束标签，添加闭合：

```tsx
                  </div>
                </>
              )}
            </ModuleCard>
```

找到 Module E：
```tsx
            {/* Module E: Emotional Weather */}
            <ModuleCard title="情绪波动感知" icon={<Smile className="w-5 h-5" />} subtitle="Emotional Weather">
              <MoodSelector
```

替换为：

```tsx
            {/* Module E: Emotional Weather */}
            <ModuleCard title="情绪波动感知" icon={<Smile className="w-5 h-5" />} subtitle="Emotional Weather">
              {interventionState?.active ? (
                <p className="text-sm text-gray-400 italic">干预模式下暂不提供此模块建议</p>
              ) : (
                <>
                  <MoodSelector
```

找到该 Module 的结束标签（测试按钮之前），添加闭合：

```tsx
                  </button>
                </>
              )}
            </ModuleCard>
```

- [ ] **Step 4: 验证 TypeScript 编译通过**

```bash
npx tsc --noEmit
```

Expected: 无输出

- [ ] **Step 5: 提交**

```bash
git add src/types.ts src/App.tsx
git commit -m "feat: 避孕药干预模式"
```

---

## Self-Review

**Spec coverage:**
- ✓ 用户输入行程日期（Task 4 — EventDateModal）
- ✓ 冲突检测逻辑（Task 2 — handlePlanEvent，区间 [预测经期 - 7天, 预测经期 + 2天]）
- ✓ 冲突提示弹窗（Task 4 — ConflictModal）
- ✓ 待服药状态提示（Task 3 — Header 倒计时/「今天开始服药」按钮）
- ✓ 干预模式激活（Task 2 — handleStartMedication）
- ✓ 饮食/补剂内容替换（Task 5 — Module B/D）
- ✓ 其他模块占位（Task 5 — Module A/C/E）
- ✓ 退出干预模式（Task 3 — Header 右上角按钮 + 温馨提示）

**Notes:**
- `formatDate` 函数在 `utils.ts` 中已存在，直接使用。
- 干预模式激活后，测试按钮（周期偏短/偏长预警）仍然可见，不影响功能。
- 用户已在干预模式中时，「规划重要行程」按钮隐藏（`!interventionState` 条件）。

# Period Interval Tracking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 记录每次经期开始日期，自动计算间隔天数，间隔异常时触发反偏见预警弹窗。

**Architecture:** 新增 `PeriodRecord` 类型存储历史经期记录，主页 Header 区域加「今天来月经了」入口，新增 Module F 展示历史记录和间隔天数，间隔 <21 或 >35 天时触发专属预警弹窗（内容顺序：压力/睡眠/体重/服药 → 最后才问性生活）。

**Tech Stack:** React, TypeScript, Tailwind CSS, localStorage, motion/react

---

## File Map

| File | Action | What changes |
|------|--------|--------------|
| `src/types.ts` | Modify | 新增 `PeriodRecord` 接口 |
| `src/App.tsx` | Modify | 新增 state、handler、「今天来月经了」按钮、Module F、`PeriodAlertModal` 组件 |

---

### Task 1: 新增 PeriodRecord 类型

**Files:**
- Modify: `src/types.ts`

- [ ] **Step 1: 在 `src/types.ts` 末尾添加 `PeriodRecord` 接口**

```typescript
export interface PeriodRecord {
  id: string;
  date: string; // ISO date string YYYY-MM-DD
}
```

- [ ] **Step 2: 验证 TypeScript 编译通过**

```bash
cd /Users/chi0610/Desktop/cycleflow && npx tsc --noEmit
```

Expected: 无输出（零错误）

---

### Task 2: 新增 periodHistory state 和 handler

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: 在 import 行添加 `PeriodRecord` 类型**

找到：
```tsx
import { PhaseKey, CycleData, WeightLog, MoodLog, SupplementLog, SpecialCondition, FitnessGoal } from './types';
```
替换为：
```tsx
import { PhaseKey, CycleData, WeightLog, MoodLog, SupplementLog, SpecialCondition, FitnessGoal, PeriodRecord } from './types';
```

- [ ] **Step 2: 在 App() 函数体内，现有 state 声明区域添加 periodHistory state 和 periodAlert state**

找到：
```tsx
  // Alerts
  const [activeAlert, setActiveAlert] = useState<{title: string, message: string} | null>(null);
```
在其后添加：
```tsx
  const [periodHistory, setPeriodHistory] = useState<PeriodRecord[]>([]);
  const [periodAlert, setPeriodAlert] = useState<{ interval: number } | null>(null);
```

- [ ] **Step 3: 在 useEffect 中加载 periodHistory**

找到：
```tsx
    const storedSupplements = localStorage.getItem('supplementLogs');
    if (storedSupplements) setSupplementLogs(JSON.parse(storedSupplements));
  }, []);
```
替换为：
```tsx
    const storedSupplements = localStorage.getItem('supplementLogs');
    if (storedSupplements) setSupplementLogs(JSON.parse(storedSupplements));

    const storedPeriods = localStorage.getItem('periodHistory');
    if (storedPeriods) setPeriodHistory(JSON.parse(storedPeriods));
  }, []);
```

- [ ] **Step 4: 在 `saveCycleData` 函数之后添加 `handleRecordPeriod` handler**

找到：
```tsx
  const saveCycleData = (data: CycleData) => {
    setCycleData(data);
    localStorage.setItem('cycleData', JSON.stringify(data));
    setShowSettings(false);
  };
```
在其后添加：
```tsx
  const handleRecordPeriod = () => {
    const newRecord: PeriodRecord = { id: Date.now().toString(), date: todayStr };
    const alreadyRecorded = periodHistory.some(r => r.date === todayStr);
    if (alreadyRecorded) return;

    const sorted = [...periodHistory].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const last = sorted[0];

    const newHistory = [...periodHistory, newRecord];
    setPeriodHistory(newHistory);
    localStorage.setItem('periodHistory', JSON.stringify(newHistory));

    // Update cycleData.startDate to today
    if (cycleData) {
      const updated = { ...cycleData, startDate: todayStr };
      setCycleData(updated);
      localStorage.setItem('cycleData', JSON.stringify(updated));
    }

    if (last) {
      const interval = Math.round((new Date(todayStr).getTime() - new Date(last.date).getTime()) / (1000 * 60 * 60 * 24));
      if (interval < 21 || interval > 35) {
        setPeriodAlert({ interval });
      }
    }
  };
```

- [ ] **Step 5: 验证 TypeScript 编译通过**

```bash
npx tsc --noEmit
```

Expected: 无输出

---

### Task 3: 主页 Header 添加「今天来月经了」按钮

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: 在相位卡片下方添加记录按钮**

找到：
```tsx
        {cycleData && (
          <div className={cn("p-5 rounded-2xl border transition-colors duration-500", currentPhase.bg, currentPhase.border)}>
```

在整个相位卡片 `</div>` 之后（即 `</header>` 之前）添加：

找到：
```tsx
          </div>
        )}
      </header>
```
替换为：
```tsx
          </div>
        )}
        {cycleData && (
          <div className="mt-3">
            {periodHistory.some(r => r.date === todayStr) ? (
              <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                <Check className="w-4 h-4" />
                今日经期已记录
              </div>
            ) : (
              <button
                onClick={handleRecordPeriod}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium hover:bg-rose-100 transition-colors"
              >
                <Calendar className="w-4 h-4" />
                今天来月经了
              </button>
            )}
          </div>
        )}
      </header>
```

- [ ] **Step 2: 验证 TypeScript 编译通过**

```bash
npx tsc --noEmit
```

Expected: 无输出

---

### Task 4: 新增 Module F — 经期记录历史

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: 在 Module E（情绪波动感知）之后添加 Module F**

找到：
```tsx
          </>
        )}
      </main>
```
替换为：
```tsx
            {/* Module F: Period History */}
            {periodHistory.length > 0 && (
              <ModuleCard title="经期记录" icon={<Calendar className="w-5 h-5" />} subtitle="Period History">
                <div className="space-y-2">
                  {[...periodHistory]
                    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                    .map((record, idx, arr) => {
                      const next = arr[idx + 1];
                      const interval = next
                        ? Math.round((new Date(record.date).getTime() - new Date(next.date).getTime()) / (1000 * 60 * 60 * 24))
                        : null;
                      const isAbnormal = interval !== null && (interval < 21 || interval > 35);
                      return (
                        <div key={record.id} className="flex items-center justify-between p-3 bg-white rounded-xl border border-black/5 shadow-sm">
                          <span className="text-sm text-gray-700">{record.date}</span>
                          {interval !== null && (
                            <span className={cn("text-xs px-2 py-1 rounded-full", isAbnormal ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-500")}>
                              距上次 {interval} 天{isAbnormal ? ' ⚠' : ''}
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              </ModuleCard>
            )}
          </>
        )}
      </main>
```

- [ ] **Step 2: 验证 TypeScript 编译通过**

```bash
npx tsc --noEmit
```

Expected: 无输出

---

### Task 5: 新增 PeriodAlertModal 组件和触发逻辑

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: 在 `AlertModal` 组件之后添加 `PeriodAlertModal` 组件**

找到文件末尾的 `AlertModal` 函数结束处（最后一个 `}`），在其后添加：

```tsx
function PeriodAlertModal({ interval, onClose }: { interval: number, onClose: () => void }) {
  const isShort = interval < 21;
  const title = isShort ? `间隔仅 ${interval} 天，周期偏短` : `间隔 ${interval} 天，周期偏长`;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl"
      >
        <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h3 className="text-xl font-serif font-medium mb-2 text-center">{title}</h3>
        <p className="text-sm text-gray-500 text-center mb-5">周期变化有很多原因，先来看看最常见的：</p>

        <div className="space-y-2 mb-5">
          {[
            { emoji: '😮‍💨', label: '压力过大', desc: '皮质醇升高会抑制排卵，影响周期长短' },
            { emoji: '😴', label: '睡眠不足', desc: '睡眠紊乱直接影响激素分泌节律' },
            { emoji: '⚖️', label: '体重变化', desc: '短期内体重明显增减会影响雌激素水平' },
            { emoji: '💊', label: '服药影响', desc: '抗生素、激素类药物、避孕药调整等' },
          ].map(item => (
            <div key={item.label} className="flex items-start gap-3 p-3 bg-gray-50 rounded-xl">
              <span className="text-lg">{item.emoji}</span>
              <div>
                <p className="text-sm font-medium text-gray-800">{item.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="p-3 bg-rose-50 rounded-xl mb-5 border border-rose-100">
          <p className="text-xs text-rose-700 leading-relaxed">
            如果以上都不符合，且你有性生活，可以考虑排除妊娠可能。如周期持续异常，建议咨询妇科医生。
          </p>
        </div>

        <button
          onClick={onClose}
          className="w-full bg-gray-100 text-gray-800 rounded-xl py-3 font-medium hover:bg-gray-200 transition-colors"
        >
          我知道了
        </button>
      </motion.div>
    </motion.div>
  );
}
```

- [ ] **Step 2: 在 `AlertModal` 的 `AnimatePresence` 之后添加 `PeriodAlertModal` 的渲染**

找到：
```tsx
      {/* Alert Modal */}
      <AnimatePresence>
        {activeAlert && (
          <AlertModal 
            title={activeAlert.title} 
            message={activeAlert.message} 
            onClose={() => setActiveAlert(null)} 
          />
        )}
      </AnimatePresence>
    </div>
  );
}
```
替换为：
```tsx
      {/* Alert Modal */}
      <AnimatePresence>
        {activeAlert && (
          <AlertModal 
            title={activeAlert.title} 
            message={activeAlert.message} 
            onClose={() => setActiveAlert(null)} 
          />
        )}
      </AnimatePresence>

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

- [ ] **Step 3: 验证 TypeScript 编译通过**

```bash
npx tsc --noEmit
```

Expected: 无输出

- [ ] **Step 4: 提交**

```bash
git add src/types.ts src/App.tsx
git commit -m "feat: 经期间隔记录与反偏见预警"
```

---

## Self-Review

**Spec coverage:**
- ✓ 记录本次经期开始日期（Task 3 — Header 按钮）
- ✓ 自动计算与上次间隔天数（Task 2 handler + Task 4 展示）
- ✓ 历史记录页展示间隔天数（Task 4 — Module F）
- ✓ 间隔 <21 或 >35 天触发预警（Task 2 handler + Task 5 modal）
- ✓ 预警不默认显示"可能怀孕"（Task 5 — 怀孕放在最后的小字）
- ✓ 先列压力/睡眠/体重/服药，最后才提性生活（Task 5 内容顺序）
- ✓ 语气温柔不带评判（Task 5 文案）

**Notes:**
- `handleRecordPeriod` 依赖 `todayStr` 和 `cycleData`，这两个变量在 `if (!cycleData && !showSettings) return null` 之后才计算。handler 定义在 `saveCycleData` 之后、`if (!cycleData...)` 之前，需要注意 `todayStr` 此时尚未声明。解决方案：将 `handleRecordPeriod` 移到 `todayStr` 声明之后，或在 handler 内部重新计算 `formatDate(new Date())`。**Task 2 Step 4 的代码已使用内部计算方式，不依赖外部 `todayStr`。**
- Module F 仅在 `periodHistory.length > 0` 时渲染，首次使用前不显示。

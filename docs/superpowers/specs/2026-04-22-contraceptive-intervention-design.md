# 避孕药干预模式 Design Spec

**Date:** 2026-04-22

---

## Goal

用户输入重要行程日期，系统检测是否与预测经期冲突，冲突时引导用户进入短效避孕药干预模式，期间主界面切换为干预专属内容。

---

## Data Types

### 新增 `InterventionState`（存入 localStorage `interventionState`）

```typescript
interface InterventionState {
  eventDate: string;          // 行程日期 YYYY-MM-DD
  predictedPeriodDate: string; // 预测经期开始日期 YYYY-MM-DD
  suggestedStartDate: string;  // 建议服药开始日期（行程前 4 天）
  medicationStarted: boolean;  // 用户是否已点击「今天开始服药」
  active: boolean;             // 干预模式是否激活（服药中）
}
```

---

## 冲突检测逻辑

**预测经期开始日期** = `cycleData.startDate` + `cycleData.cycleLength` 天（下一次经期）

**冲突区间** = `[预测经期开始 - 7天, 预测经期开始 + 2天]`

如果用户输入的行程日期落在此区间内 → 触发冲突提示。

**建议服药开始日期** = 行程日期 - 4 天（短效避孕药推迟经期标准方案：行程前 3-5 天开始，取中间值 4 天）

---

## 交互流程

```
Header 「规划重要行程」按钮
  ↓ 点击
EventDateModal（日期选择器）
  ↓ 用户输入日期
  ├─ 不冲突 → 关闭弹窗，不做任何提示
  └─ 冲突 → ConflictModal（冲突提示 + 建议服药日期）
              ↓ 用户确认
              进入「待服药」状态（interventionState.active = false, medicationStarted = false）
              Header 显示倒计时 / 「今天开始服药」按钮
              ↓ 用户点击「今天开始服药」
              interventionState.active = true, medicationStarted = true
              主界面切换为干预模式
              ↓ 用户点击「退出干预模式」
              清除 interventionState
              主界面恢复正常
```

---

## UI 组件

### 1. Header 区域

现有：「今天来月经了」按钮

新增：「规划重要行程 →」文字按钮（小号，放在「今天来月经了」按钮下方）

待服药状态时，Header 额外显示：
- 距建议服药日期 > 0 天：`「💊 距建议服药还有 x 天（x 月 x 日）」`
- 当天到达建议服药日期：`「💊 今天开始服药」`按钮（点击激活干预模式）

### 2. EventDateModal

- 标题：「规划重要行程」
- 日期 input（type="date"，min = 今天）
- 确认按钮

### 3. ConflictModal

内容：
```
你的经期预计在 x 月 x 日前后，与你的行程时间有些接近。

如果你希望推迟经期，可以考虑在 x 月 x 日开始服用短效避孕药。
这是一种常见的经期管理方式。

[取消]  [好的，帮我记录]

（小字备注）建议提前咨询医生或药师确认适合你的方案
```

语气要求：温柔，不提避孕，不做医疗诊断，仅作提醒。

### 4. 干预模式主界面

激活后，以下模块内容替换：

**Module B（饮食）：**
> 服药期间建议清淡饮食，减少高钠食物（腌制品、外卖）和咖啡因摄入。多补充新鲜蔬果，有助于减轻可能出现的轻微恶心感。

**Module D（补剂）：**
> 服药期间推荐：维生素 B6（缓解恶心）、镁片（稳定情绪）、维生素 C（抗氧化支持）

**Module A（任务）、Module C（运动）、Module E（情绪）：**
> 显示占位文案：「干预模式下暂不提供此模块建议」

**退出入口：**
- 位置：页面顶部 Header 右侧，替换设置按钮旁
- 按钮文案：「退出干预模式」
- 按钮下方小字：「停药后经期通常在 2-3 天内到来，注意休息 🌿」

---

## 边界情况

- 用户已在干预模式中，再次点击「规划重要行程」→ 提示「当前已在干预模式中」，不允许重复进入
- 行程日期早于今天 → 日期选择器 min = 今天，不可选过去日期
- 用户取消 ConflictModal → 不保存任何状态
- 退出干预模式 → 清除 localStorage `interventionState`，所有模块恢复正常

---

## 语气原则

- 全程温柔，有温度
- 不提「避孕」作为推荐服药的原因
- 不做医疗诊断，仅作提醒
- 禁止 PUA 式说教

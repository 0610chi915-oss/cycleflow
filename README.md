# CycleFlow

CycleFlow 是一个围绕月经周期节律做日常陪伴的轻量全栈项目：前端根据用户的周期、阶段、特殊状态与目标，生成饮食 / 补剂 / 情绪 / 运动 / 工作建议；后端承担 PMS Bestie AI 对话能力；Supabase 承担邮箱认证、账号绑定设置与问卷结构化入库。

这个 README 的目标不是营销，而是**给接手的前端同学一个真实可用的交接说明**：看完即可知道项目现在能做什么、代码在哪、哪些地方不能误改、前后端是怎么接起来的。

## 当前已具备的功能

### 1. 周期首页总览
- 根据 `startDate + cycleLength` 计算当前周期天数与阶段
- 首页顶部展示当前阶段、Day 数、阶段说明
- 整个产品当前是单页应用，没有 router

相关文件：
- `src/App.tsx`
- `src/utils.ts`
- `src/constants.ts`

### 2. 设置 / 用户画像
支持配置：
- 上次月经开始日期
- 平均周期长度
- 年龄
- 补剂库存
- 想改善的问题
- 运动目标
- 特殊状态（none / pcos / endometriosis / perimenopause）
- PMS 关怀模式开关

相关文件：
- `src/App.tsx` 中 `SettingsModal`
- `src/types.ts`
- `src/constants.ts`

持久化：
- `localStorage.cycleData`

### 3. 经期记录 / 周期间隔
- 首页支持点击“今天来月经了”
- 会写入 `periodHistory`
- 会把 `cycleData.startDate` 更新为今天
- 会计算和上一次记录之间的间隔天数
- 间隔 `<18` 或 `>40` 天会触发异常提醒
- 记录落在预测窗口 ±2 天时会触发庆祝弹窗

相关文件：
- `src/App.tsx`
- `src/types.ts`

持久化：
- `localStorage.periodHistory`
- `localStorage.cycleData`
- 登录后 `period_records` 云同步（本地与云端按日期合并）

### 4. 周期结束问卷
- 在至少形成一轮有效周期间隔后触发
- 不在记录成功当下强弹
- 在后续自然访问首页时展示轻量邀请卡片
- 支持：去填写 / 稍后再说 / 关闭
- 同周期 dismiss 2 次后不再提醒
- “稍后再说”后 7 天内不再提醒
- 提交完成后，历史模块可见“第 N 周期问卷已完成”

相关文件：
- `src/App.tsx`
- `src/types.ts`

持久化：
- `localStorage.surveyStatusByCycle`

### 5. 精准饮食地图
- 根据当前 phase 输出饮食建议
- 特殊状态会覆盖默认建议
- 包含分阶段三餐示例

相关文件：
- `src/App.tsx`
- `src/constants.ts`

### 6. 精准补剂清单
- 根据“用户已有补剂 × 当前 phase × 改善目标 × 特殊状态”做筛选
- 支持今日勾选

相关文件：
- `src/App.tsx`
- `src/constants.ts`

持久化：
- `localStorage.supplementLogs`

### 7. 情绪波动感知
- 用户可记录今日情绪：great / good / neutral / low / bad
- 会显示当前阶段对应的情绪解释、适合做/不适合做
- 连续 3 个黄体期出现 low/bad 时触发 PMS 提醒

相关文件：
- `src/App.tsx`
- `src/constants.ts`

持久化：
- `localStorage.moodLogs`

### 8. PMS Bestie 陪伴模式
- 设置中可开启 `pmsEnabled`
- 当满足条件时触发邀请：
  - 已开启 PMS 模式
  - 情绪为 low/bad
  - 当前处于黄体期
  - 且接近周期后段
- 支持选择 3 种陪伴人设：
  - 发疯 Bestie
  - 树洞 Bestie
  - 摆烂 Bestie
- 可单选或多选，多选进入 group mode
- 支持继续聊天、换搭子、每日 30 轮限制
- 底部带心理援助资源折叠区

相关文件：
- `src/App.tsx`
- `src/types.ts`
- `server.ts`

持久化：
- `localStorage.pmsPromptDate`

### 9. 动态运动策略
- 根据 phase 输出运动类型、时长和说明
- 特殊状态会覆盖默认建议
- 年龄和 fitnessGoal 会追加说明
- 可选记录体重
- 黄体期会触发水肿/体重波动提醒

相关文件：
- `src/App.tsx`
- `src/constants.ts`

持久化：
- `localStorage.weightLogs`

### 10. 任务处理指南
- 按 phase 输出更适合当前阶段的任务类型
- 以轻量卡片方式展示原因说明

相关文件：
- `src/App.tsx`

### 11. 经期 SOS 疼痛分级
- 只在月经期显示入口
- 入口文案：`🆘 经期不适？点这里`
- 引导用户进入疼痛分级
- 分为 1 / 2 / 3 级，并展示对应建议
- 用户可选择今天不再提示

相关文件：
- `src/App.tsx`

持久化：
- `localStorage.sosDismissedDate`

### 12. 重要行程 / 干预记录
- 用户输入重要行程日期
- 系统预测下次月经时间并判断是否冲突
- 若冲突，给出用于行程规划的参考开始时间
- 用户确认已获得医生或药师方案后，可开始干预记录
- 干预记录期间多个模块切换为安全边界提示
- 明确说明参考时间不是完整专家处方、不构成专业医疗推荐
- 具体药物、剂量和实际起止时间必须由医生或药师确认

相关文件：
- `src/App.tsx`
- `src/types.ts`

持久化：
- `localStorage.interventionState`

## 技术选型

### 前端
- React 19
- TypeScript
- Vite 6
- Tailwind CSS v4
- motion/react
- lucide-react
- `clsx` + `tailwind-merge`

相关文件：
- `package.json`
- `vite.config.ts`
- `tsconfig.json`
- `src/lib/utils.ts`
- `src/index.css`

### 后端
- Express 4
- TypeScript（通过 `tsx` 直接运行）
- `dotenv`
- Node 原生 `fetch`

相关文件：
- `server.ts`
- `package.json`

## 项目结构概览

```text
.
├── src/
│   ├── App.tsx          # 几乎所有前端业务逻辑都在这里
│   ├── main.tsx         # React 入口
│   ├── types.ts         # 数据类型定义
│   ├── constants.ts     # phase 内容、补剂库、特殊状态映射
│   ├── utils.ts         # 周期计算与日期工具
│   ├── index.css        # 全局样式 / Tailwind 主题
│   ├── lib/
│   │   ├── utils.ts     # cn()
│   │   └── supabase.ts  # Supabase 客户端与匿名登录
│   └── vite-env.d.ts    # Vite 环境变量类型
├── supabase/
│   └── migrations/
│       └── 20260528_user_cycle_state.sql  # 周期数据表
├── server.ts            # Express API
├── package.json         # 脚本 / 依赖
├── vite.config.ts       # Vite 配置与 /api 代理
├── tsconfig.json        # TS 配置
├── .env.example         # 环境变量模板
└── README.md            # 当前交接文档
```

## 前后端边界

### 前端负责什么
前端负责几乎所有产品状态与规则判断，包括：
- phase/day 计算
- 本地用户画像
- 周期记录
- 各模块个性化文案生成
- 问卷状态机
- PMS 触发判断
- 重要行程冲突提醒与干预记录
- 所有 modal / 页面交互

### 后端负责什么
当前后端只做一件事：

#### `POST /api/pms-chat`
- 接收 PMS Bestie 请求
- 要求有效 Supabase Bearer Token
- 服务端校验请求长度、人格、消息角色和轮次，并按用户限流
- 按 bestieType 拼接系统 prompt
- 调用 DeepSeek Chat API
- 返回 AI 回复

注意：
- 当前前端实际调用的后端能力只有 `/api/pms-chat`

## 持久化结构

### localStorage（前端本地）
项目采用 **localStorage-first** 策略：优先写本地，云端同步作为增强。

主要 key：
- `cycleData` — 周期设置与用户画像
- `weightLogs`
- `moodLogs`
- `supplementLogs`
- `periodHistory` — 经期记录历史
- `interventionState`
- `surveyStatusByCycle`
- `sosDismissedDate`
- `pmsPromptDate`
- `pmsChatSession_YYYY-MM-DD` — 当日 PMS 聊天（隐私保护，不上传）

### Supabase（云端认证与持久化）
已接入 Supabase 用于邮箱+密码认证，以及账号绑定数据持久化。

#### 表：`user_cycle_state`
存储周期核心字段：
- `user_id` (uuid, PK)
- `last_period_start_date` (date)
- `cycle_length_days` (int)
- `current_period_start_date` (date)
- `created_at` / `updated_at`

#### 表：`user_profiles`
存储个人设置白名单字段：
- `user_id`
- `last_period_start_date`
- `cycle_length_days`
- `age_range`
- `supplement_library` (jsonb)
- `goals_or_issues` (jsonb)
- `special_cycle_mode` (jsonb)

#### 表：`survey_responses`
存储问卷结构化答案：
- `id`
- `user_id`
- `answers` (jsonb)
- `survey_version`
- `created_at`

#### 同步策略
- **登录态**：Supabase Auth 邮箱密码登录，支持刷新后会话恢复
- **首次登录迁移**：云端无数据且本地有数据时，迁移最小白名单字段到云端
- **云端优先回填**：云端有数据时，以云端回填前端并同步到本地缓存
- **失败降级**：任何云端失败都不清空本地数据，允许稍后重试

#### 隐私边界（P0）
以下数据不入库、不持久化日志、不明文落盘：
- PMS Bestie 聊天文本
- prompt/response 原文

以下数据仍仅在本地：
- `moodLogs`
- `weightLogs`
- `supplementLogs`

相关文件：
- `src/lib/supabase.ts` — Supabase 客户端与认证/数据 API
- `supabase/migrations/20260528_user_cycle_state.sql`
- `supabase/migrations/20260601_auth_profiles_surveys.sql`
- `.env.example` — `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`

## 当前问卷功能的实现口径

### 触发逻辑
问卷首页邀请只在以下条件同时满足时出现：
1. 至少有 2 次经期开始记录，可形成有效间隔
2. 当前不处于 `Menstrual`
3. 当前不是经期第 1 天
4. 当前候选周期问卷状态不是 `completed`
5. 如果用户此前 dismiss 过：
   - `dismissCount < 2`
   - 且距离上次 dismiss 已至少 7 天

### 状态机
每个周期对应一份 survey state：
- `not_shown`
- `shown`
- `dismissed`
- `completed`

附加字段：
- `dismissCount`
- `lastShownAt`
- `lastDismissedAt`
- `completedAt`
- `response`

### 周期 ID
问卷没有复用 `getCycleId()`。

当前实现按“闭合这轮周期的那次经期记录”生成：
```ts
survey_cycle_${record.date}
```

## 开发命令

### 安装依赖
```bash
npm install
```

### 启动前后端联调
```bash
npm run start
```

会同时启动：
- 前端 Vite：`http://localhost:3000`
- 后端 Express：`http://localhost:3001`

### 只启动前端
```bash
npm run dev
```

注意：
- 只开前端时，依赖后端的 PMS Bestie 功能不可用

### 类型检查
```bash
npm run lint
```

注意：
- 这里的 `lint` 实际上只是 `tsc --noEmit`
- 当前项目没有单独配置 ESLint / 测试框架

### 构建前端
```bash
npm run build
```

### 预览前端构建产物
```bash
npm run preview
```

注意：
- `preview` 只预览前端静态构建，不会启动 Express API

## 环境变量
见 `.env.example`：

### 后端（server.ts）
- `DEEPSEEK_API_KEY` — PMS Bestie AI 对话必需
- `APP_URL` — 模板残留，当前主流程未见核心依赖

### 前端（Vite）
- `VITE_SUPABASE_URL` — Supabase 项目 URL（必需，用于云端同步）
- `VITE_SUPABASE_ANON_KEY` — Supabase 匿名密钥（必需）
- `GEMINI_API_KEY` — 模板残留，当前主功能未使用

## 当前架构约束

这些点非常重要，接手时不要误判：

1. **这是单页应用，不是多页面项目**
   - 没有 router
   - 所有流转都靠组件状态和 modal 控制

2. **`src/App.tsx` 是单文件核心**
   - 当前几乎所有业务逻辑都在这里
   - 任何“顺手拆文件 / 顺手重构”都容易引入回归

3. **后端数据库仅用于周期核心数据备份**
   - Supabase 只存储周期设置与经期记录（`user_cycle_state` 表）
   - 绝大多数能力仍是前端本地规则 + localStorage
   - 隐私敏感数据（情绪、体重、聊天记录）不上传云端

4. **前后端并不对称复杂**
   - 后端很薄，主要是 AI 与 Lark 集成
   - 不要假设存在后端用户态、问卷存储、周期数据存储

5. **部分模板遗留仍在仓库里**
   - README 原先还是 AI Studio 模板
   - `@google/genai` / `GEMINI_API_KEY` 目前更像遗留配置，不是当前主功能核心依赖

6. **没有自动化测试**
   - 当前主要靠手测 + `tsc` + `vite build`

## 前后端一致性注意事项

前端同学后续修改时请特别注意：

### 1. 不要随意改 localStorage key 或 Supabase 表结构
这些 key 已经是当前运行时数据协议的一部分：
- `cycleData` — 同步到 Supabase `user_cycle_state` 表
- `periodHistory` — 同步到 Supabase `user_cycle_state` 表
- `moodLogs` — 仅本地
- `supplementLogs` — 仅本地
- `weightLogs` — 仅本地
- `interventionState` — 仅本地
- `surveyStatusByCycle` — 仅本地
- `pmsChatSession_*` — 仅本地（隐私保护）

Supabase 表结构变更需要同步修改：
- `src/lib/supabase.ts` 中的类型定义
- `supabase/migrations/` 中的 SQL 文件

### 2. 不要把前端已有规则“偷偷挪到后端”
当前很多行为是纯前端产品逻辑：
- phase 判断
- 周期问卷触发
- 异常周期弹窗
- PMS 触发
- 干预模式切换

如果要迁移，必须成体系设计，而不是半迁半留。

### 3. PMS Bestie 的前后端约定不要改散
前端当前传：
- `bestieType`
- `messages`
- `turnCount`

后端按这个协议生成 prompt 并请求 DeepSeek。若要换模型或改接口，前后端要一起动。

### 4. `today` / 日期格式逻辑要谨慎
当前项目混用了：
- `formatDate(new Date())`
- `toDateString()`
- `toISOString().split('T')[0]`

后续如果统一日期策略，需要整体验证，不要局部替换。

### 5. 重要行程参考不能写成处方
`interventionState` 保存行程、预测日期、参考准备日期和用户自行确认的记录状态。参考时间必须始终和安全边界一起展示：它不是完整专家处方，也不构成专业医疗推荐；具体药物、剂量和起止时间由医生或药师确认。不要加入未经专业审核的具体药物或补剂推荐。

## 建议接手顺序

如果你是前端接手同学，建议按这个顺序上手：

1. 先读：
   - `src/types.ts`
   - `src/constants.ts`
   - `src/utils.ts`
2. 再读：
   - `src/App.tsx`
3. 再看后端：
   - `server.ts`
4. 本地跑：
   - `npm install`
   - `npm run start`
5. 手测关键路径：
   - 设置
   - 经期记录
   - 历史
   - 问卷
   - 情绪记录
   - PMS Bestie
   - SOS
   - 重要行程 / 干预记录

## 这次问卷需求的改动范围

本次只新增，不应破坏现有模块：
- 新增问卷类型：`src/types.ts`
- 新增问卷状态 / 首页卡片 / 弹窗 / 历史完成标记：`src/App.tsx`
- 重写 README 为交接文档：`README.md`

没有改动：
- `server.ts` 业务行为
- `src/constants.ts`
- `src/utils.ts`
- 现有模块的产品路径

## 部署执行清单（新环境 / 生产）

按顺序执行以下 SQL：

1. `supabase/migrations/20260528_user_cycle_state.sql`
2. `supabase/migrations/20260601_auth_profiles_surveys.sql`
3. 授权 `authenticated` 角色访问业务表：

```sql
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.user_cycle_state to authenticated;
grant select, insert, update, delete on table public.user_profiles to authenticated;
grant select, insert, update, delete on table public.survey_responses to authenticated;
```

> 说明：仅有 RLS policy 不足以完成前端写入，若缺 GRANT 会出现 403（permission denied）。

## 验收查询（SQL）

```sql
select tablename
from pg_tables
where schemaname='public'
  and tablename in ('user_cycle_state','user_profiles','survey_responses');

select tablename, rowsecurity
from pg_tables
where schemaname='public'
  and tablename in ('user_cycle_state','user_profiles','survey_responses');

select tablename, policyname, cmd
from pg_policies
where schemaname='public'
  and tablename in ('user_profiles','survey_responses')
order by tablename, policyname;
```

## 最终交接结论

当前已完成并验证：
- Supabase 邮箱+密码注册/登录/会话恢复
- 个人设置白名单字段账号绑定持久化（`user_profiles`）
- 周期核心字段持久化（`user_cycle_state`）
- 问卷结构化答案入库（`survey_responses`）
- 全表 RLS + owner-only policy 生效
- 隐私 P0：未新增聊天持久化表，PMS 聊天文本不入库

已知后续可迭代项：
- 问卷后台分析与导出
- 自动化测试
- 在不改行为前提下逐步降低 `App.tsx` 复杂度

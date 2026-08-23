# CycleFlow 项目总归档

> 归档日期：2026-07-14  
> 当前阶段：功能收尾与生产性能优化  
> 代码基线：`main` / `46eb764 Refine mobile navigation and companion tabs`  
> 远端仓库：<https://github.com/0610chi915-oss/cycleflow>

## 1. 项目定位

CycleFlow 是一款围绕月经周期节律提供日常陪伴的轻量全栈 Web 应用。产品不是单纯记录经期，而是根据用户当下真实的周期阶段，在饮食、补剂、运动、情绪、任务安排和人际关怀上提供温柔、具体、不说教的支持。

核心产品原则：

- 尊重用户身体的真实节律，不将预测结果凌驾于用户的实际感受之上。
- 用户手动标记经期开始后才进入经期模式；系统预测不自动替用户切换状态。
- 文案不爹味，不用“多喝热水”等空洞建议。
- AI Bestie 提供 7×24 小时的情绪承接，真实 Bestie 提供不可替代的真人温度。
- 默认最小化采集与展示隐私数据，聊天文本、体重、情绪等敏感内容不因功能扩展而自动上云。

## 2. 当前已具备的产品能力

### 2.1 周期与首页

- 根据上次月经开始日期和平均周期长度计算当前 Day 数与周期阶段。
- 首页 Today Dashboard 展示阶段说明与当日建议。
- 用户可手动记录“今天来月经了”，生成经期历史并更新周期起点。
- 计算相邻经期记录的间隔；小于 18 天或大于 40 天时提示异常。
- 当记录落入预测窗口 ±2 天时展示庆祝反馈。
- 移动端当前采用四个主标签：今日、关怀、提醒、我的。

### 2.2 节律建议

- 按周期阶段提供饮食地图与三餐示例。
- 根据已有补剂、改善目标、周期阶段和特殊状态筛选补剂。
- 根据周期阶段提供运动类型、时长与强度建议。
- 根据周期阶段提示更适合处理的任务类型。
- 支持 PCOS、子宫内膜异位症、围绝经期等特殊状态覆盖部分默认建议。

### 2.3 情绪与 PMS

- 支持记录 `great / good / neutral / low / bad` 五档情绪。
- 提供与当前阶段对应的情绪解释及适合/不适合做的事情。
- PMS Bestie 触发条件为：已开启 PMS 关怀、处于黄体期、位于周期最后 7 天、情绪为 low/bad；四项同时满足。
- 连续多个黄体期出现 low/bad 时提供 PMS 风险提醒。

### 2.4 AI PMS Bestie

- 接入 DeepSeek Chat API。
- 提供“发疯 Bestie”“树洞 Bestie”“摆烂 Bestie”三种人设。
- 支持单选、多选和 group mode。
- 每日最多 30 轮，接近上限时引导自然收尾。
- 包含自伤风险兜底和攻击性沟通边界。
- 当前会主动清除旧版 `pmsChatSession_*` 本地明文；新对话不写 localStorage，也不写数据库。

### 2.5 真实 Bestie 分享（第一期）

- 登录用户可以生成包含邀请人 ID 的分享链接。
- 被邀请者打开链接后先登录/注册，随后自动接受邀请。
- 每位用户最多连接 3 位 Bestie，可主动删除关系。
- 用户触发 PMS 条件时向已连接 Bestie 广播 PMS 状态。
- 用户手动标记经期第一天时广播经期状态。
- Bestie 端只看到 PMS/经期状态，不看到年龄、体重、特殊症状、情绪文本或问卷内容。
- PMS 状态可从产品审核过的预置关怀卡片中选择回应。
- 经期第一天可使用预置轻量表情回应。
- 每条状态通知只允许一次回应，不做多轮 IM。
- 用户端可看到“XX 给你发了一个拥抱”等轻量反馈。
- 第一期不做撤回分享；停止分享通过删除 Bestie 关系实现。

### 2.6 其他功能

- 周期结束问卷：按已闭合周期生成状态，支持填写、稍后提醒和关闭。
- 经期 SOS：按 1/2/3 级疼痛提供不同程度的支持与就医提示。
- 重要行程：判断未来经期是否与行程冲突，并支持进入药物干预状态。
- 账号体系：邮箱注册/登录、确认邮件、密码重置、手机号验证码登录。
- 云端同步：登录后同步周期核心资料、用户设置白名单与问卷结构化答案。

## 3. 技术架构

### 3.1 技术栈

| 层级 | 当前实现 |
| --- | --- |
| 前端 | React 19、TypeScript、Vite 6、Tailwind CSS 4 |
| 动效与图标 | motion/react、lucide-react |
| 服务端 | Express 4、TypeScript、Node 原生 `fetch` |
| 认证与数据库 | Supabase Auth、PostgreSQL、RLS |
| AI | DeepSeek Chat API |
| 国内短信 | Supabase Send SMS Hook → 阿里云号码认证服务 |
| 当前生产托管 | Render 上由 Express 同时提供 API 和静态文件 |

### 3.2 代码组织

- `src/App.tsx`：约 5081 行，承载绝大多数页面、状态机、交互和产品规则。
- `src/constants.ts`：周期文案、建议内容、补剂与特殊状态配置。
- `src/types.ts`：周期、日志、问卷、Bestie 等类型。
- `src/utils.ts`：周期与日期计算工具。
- `src/lib/supabase.ts`：认证、资料同步、Bestie 数据访问。
- `server.ts`：DeepSeek API、Supabase 短信 Hook、健康检查与生产静态托管。
- `supabase/migrations/`：账号资料、周期状态、Bestie 分享与邀请接受的数据迁移。

当前是无 Router 的单页应用。所有页面切换主要通过 React 状态和 Modal 完成。现阶段不要为了“代码看起来更漂亮”大规模重构 `App.tsx`；性能拆包应以小步、可回归为前提。

### 3.3 服务端接口

| 路径 | 作用 |
| --- | --- |
| `GET /healthz` | 服务存活检查 |
| `POST /api/pms-chat` | 组装 Bestie prompt 并调用 DeepSeek |
| `POST /api/auth/sms-hook` | 校验 Supabase Webhook，并通过阿里云发送 OTP |

生产模式下，Express 还会托管 `dist/`，并将其他路径回退到 `index.html`。

## 4. 数据与隐私边界

### 4.1 localStorage-first

本地存储是主要体验保障。云端同步失败时不应清空本地数据。

主要本地数据包括：

- `cycleData`
- `periodHistory`
- `moodLogs`
- `weightLogs`
- `supplementLogs`
- `interventionState`
- `surveyStatusByCycle`
- `sosDismissedDate`
- `pmsPromptDate`
- Bestie 邀请暂存和回应已读 ID

### 4.2 Supabase 数据

- `user_cycle_state`：周期核心字段。
- `user_profiles`：用户设置白名单字段。
- `survey_responses`：问卷结构化答案。
- Bestie 关系、状态通知与一次性回应相关表。
- 所有业务表应启用 RLS，并维持 owner/relationship scoped 权限。

### 4.3 P0 隐私要求

- PMS 聊天 prompt、用户原文和模型回复不入库、不持久化到 localStorage、不写明文日志。
- Bestie 分享界面不得展示年龄、体重、PCOS、子宫内膜异位症等信息。
- 情绪、体重和补剂日志当前不因登录而自动上传。
- 数据表调整必须同步复查 RLS、GRANT 和安全查询函数，不能只改前端展示。

## 5. 当前代码与开发进度基线

截至 2026-07-14，`main` 最新提交为：

```text
46eb764 2026-07-14 Refine mobile navigation and companion tabs
88a1d4b 2026-07-13 Fix bestie invites and period tracking UX
c1e1f97 2026-07-12 Fix Aliyun SMS phone normalization
0401d04 2026-07-12 Fix auth callback and restore SMS login
8e661d5 2026-06-28 Add shareable CycleFlow pitch deck
```

远端 `feat/cycle-end-survey-handoff` 的内容已包含在后续 `main` 中，当前未发现相对 `main` 的未合并代码差异。

本地工作区与 `origin/main` 对齐。本归档创建前存在的未跟踪内容为 `AGENTS.md`、Pitch Deck 分享副本、海报与临时目录；它们不是本次归档操作产生的文件，也未被修改。

## 6. 生产性能现状

### 6.1 已有线上测量

另一轮只读检查在 2026-07-14 对当前 Render 地址进行了两次测量：

| 场景 | 测量结果 |
| --- | ---: |
| 服务休眠后的第一次请求 | 首字节约 114.18 秒 |
| 服务唤醒后的第二次请求 | 约 1.20 秒 |

这组数据强烈表明，当前“第一次打开需要很久”的首要原因是 Render 实例休眠后的冷启动，而不是页面业务逻辑损坏。该测量应在迁移前再使用统一工具留一份基线，以便和阿里云部署结果公平比较。

### 6.2 本地生产构建测量

2026-07-14 在当前 `main` 上执行 `npm run build`：

| 资源 | 原始大小 | gzip 后 |
| --- | ---: | ---: |
| `index.html` | 0.73 KB | 0.43 KB |
| 主 CSS | 40.09 KB | 7.88 KB |
| 主 JavaScript | 722.37 KB | 214.18 KB |

Vite 已提示主 JavaScript chunk 超过 500 KB。当前设置、问卷、AI 聊天、Bestie、SOS 等代码基本随首屏一次加载。

### 6.3 已识别的加载风险

1. Render 冷启动会让 HTML 首字节等待后端实例启动。
2. Express 同时承担静态资源和 API，静态页面可用性受 Node 进程状态影响。
3. 单个主 JS 包较大，移动网络下下载、解析和执行成本较高。
4. 带哈希的 JS/CSS 当前未配置理想的长期缓存策略。
5. `index.html` 直接依赖 Google Fonts，中国大陆网络存在可用性与速度风险。
6. `dist/pitch-deck/` 包含约 4.9 MB PPTX 等非首页资源，会增加部署制品体积，虽然浏览器不会在首页自动下载它。
7. Supabase 属于跨境依赖；认证与同步不应阻塞本地首页首屏。

## 7. 阿里云迁移状态与目标

用户已购买阿里云域名与轻量应用服务器，目前正在办理 ICP 备案。

目标：用户点击网站后，在真实手机网络环境下 2–3 秒内看到并可操作首页。

需要明确：域名本身不会带来性能提升。实际改善来自持续在线的服务器、国内链路、Nginx 静态服务、资源压缩与缓存，以及前端首屏减负。

建议生产拓扑：

```text
浏览器
  ├─ /assets/*、/index.html → Nginx 直接返回 dist 静态资源
  └─ /api/*               → Nginx 反向代理到常驻 Node/Express 进程
                                 ├─ DeepSeek
                                 └─ 阿里云 SMS

前端浏览器 ──按需──> Supabase Auth / Database
```

部署配置要点：

- Nginx 直接托管 `dist/`，Node 只承担 API。
- JS/CSS/SVG/字体等带哈希资源设置长期缓存和 `immutable`。
- `index.html` 不长期缓存，确保发布后能引用最新哈希资源。
- 启用 gzip；环境支持并验证无误后可增加 Brotli。
- 配置 HTTPS、HTTP/2 或 HTTP/3、SPA fallback 与安全响应头。
- Node 使用 systemd 或等价进程守护，开机自启并提供健康检查。
- 服务端密钥只进入服务器环境变量，不进入 Vite 前端构建。
- 将 Google Fonts 改为本地字体，或先使用可靠的系统字体降级方案。
- 不让 Supabase session 恢复或资料同步阻塞本地首页渲染。

## 8. 下一轮优化的执行顺序

### P0：建立可比较的性能基线

- 固定同一测试 URL、设备/网络条件和测量工具。
- 分别记录冷访问、热访问、TTFB、FCP、LCP、可交互时间和静态资源缓存命中。
- 保存 Render 当前结果，迁移后用相同方法复测。

### P0：完成阿里云生产基线

- Nginx 静态托管。
- Node API 常驻与健康检查。
- HTTPS、压缩、缓存、SPA fallback。
- 验证 `/api/pms-chat`、`/api/auth/sms-hook` 和 `/healthz`。

### P0：中国大陆依赖检查

- 本地化或移除 Google Fonts。
- 验证 Supabase 登录、刷新会话与数据同步耗时。
- 保证跨境请求失败或缓慢时，Today 首页仍能快速从本地数据展示。

### P1：前端首屏减负

- 优先延迟加载设置、周期问卷、AI 聊天和 Bestie 关怀面板。
- 对第三方依赖做 bundle 分析，再决定 vendor chunk 策略。
- 不以一次性大拆 `App.tsx` 的方式追求数字；每次拆分后回归关键状态机。
- 将 Pitch Deck 从核心部署制品中排除或独立托管。

### P1：真实验收

- 手机 4G/5G、家庭 Wi-Fi、首次访问和重复访问分别测试。
- 2–3 秒目标按“首页已显示且核心按钮可操作”验收，不只看服务器返回时间。
- 回归邮箱/手机号登录、短信、密码重置、Bestie 邀请、经期广播、PMS 广播、一次性回应和 DeepSeek 对话。

## 9. README 与实际代码的已知差异

后续应更新根目录 `README.md`，当前至少有以下落后点：

- README 说后端只提供 `/api/pms-chat`，实际还有 `/api/auth/sms-hook` 与 `/healthz`。
- README 中部分开发启动说明与当前 `package.json` scripts 不完全一致。
- README 仍将 `pmsChatSession_YYYY-MM-DD` 列为持久化数据；实际代码会清除旧明文，且不再持久化新聊天。
- README 的项目结构与部署 SQL 未完整覆盖最新 Bestie migrations、RLS 与邀请接受逻辑。
- README 对 Supabase 当前承担的能力描述偏旧，不应再称其仅用于周期核心备份。
- `@google/genai`、`GEMINI_API_KEY` 等仍是历史模板残留，不是当前主链路。

## 10. 修改时必须回归的关键路径

1. 无登录状态可以从 localStorage 快速打开 Today 首页。
2. 邮箱注册、确认、登录、密码重置、刷新会话。
3. 中国大陆手机号 OTP 发送与验证。
4. 经期记录新增、间隔计算、异常提示、删除记录。
5. PMS 触发条件与 AI Bestie 30 轮限制。
6. PMS 聊天原文不落 localStorage、不入数据库。
7. Bestie 邀请登录后自动接受，且最多 3 人。
8. 用户触发 PMS/经期时只向已接受关系发送状态。
9. Bestie 每条状态只能回应一次，且看不到隐私字段。
10. 问卷提醒状态、经期 SOS、行程干预模式不因 UI 拆分而回归。

## 11. 当前结论

CycleFlow 已经越过功能原型阶段，进入生产交付前的稳定性与性能收尾阶段。核心产品功能、账号体系、AI 陪伴和真实 Bestie 一期链路已经形成；当前最影响用户体验的问题是 Render 冷启动，其次是静态资源托管、缓存、字体跨境依赖和首屏单包偏大。

迁移到持续在线的阿里云轻量服务器是正确方向，但实现 2–3 秒可用目标需要将服务器迁移与 Nginx、压缩缓存、字体本地化、首屏非阻塞和保守代码拆包一起完成。下一轮工作应先测量、再部署、再拆包，最后以真实手机网络完成关键链路回归。

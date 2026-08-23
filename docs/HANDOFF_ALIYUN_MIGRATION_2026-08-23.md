# CycleFlow 部署到阿里云香港轻量应用服务器

> 日期：2026-08-23
> 服务器：阿里云轻量应用服务器，**香港地域**（免备案）
> 系统：Alibaba Cloud Linux 3（RHEL 系，用 `dnf` 不是 `apt`）
> 域名：`cycleflow.asia`（2026-07-13 注册，2027-07-13 到期）
> 安全要求：本文和任何聊天记录中都不得出现 AccessKey Secret、Hook Secret、数据库密码或验证码

## 为什么选香港

ICP 备案的触发条件是**域名解析到大陆 IP**，与用户量、内测还是正式、走哪个端口都无关。而 `.asia` 后缀大概率不在工信部批复列表内，备案可能根本过不了。

香港属境外节点，**域名直接解析即可，无需备案**。

附带的好处比省下的备案时间更实在：能签**标准 90 天证书**。如果用大陆机器 + 纯 IP 访问，只能签 Let's Encrypt 的 IP 证书，有效期仅 160 小时（约 6.6 天），一周就得续一次，是个持续的运维负担。走域名这个问题直接消失。

**杭州那台机器（47.97.187.222）本轮不用。** 轻量应用服务器不支持改地域，只能新买。那台是 79 元/年促销，沉没成本不大，留着做别的用途或到期不续。

### 不要试图绕过备案

网上有"用 Cloudflare 套一层回源大陆机器"的说法，别走这条：阿里云侧仍可能识别并停服，且 Cloudflare 免费节点对大陆访问本身不稳定。要么境外主机，要么老实备案。

## 架构

Express 一个进程同时做两件事：

- `isProduction` 时用 `express.static(dist)` 提供前端静态资源并做 SPA fallback（`server.ts:343-349`）
- 提供 `/healthz`、`/api/auth/sms-hook`、`/api/pms-chat` 三个接口

所以 Nginx 只需做 HTTPS 终止 + 反代到本地 3001，不需要单独配静态目录。

## 部署前置条件

**必须先把本地 main push 到 GitHub。** 服务器靠 `git clone` 拉代码，不 push 就只能拉到缺少 P0 安全修复的旧版本（缺医疗安全文案整改、`/api/pms-chat` 鉴权限流、日期 UTC 偏移修复、Bestie 多人回应）。

队友服务器 `cycleflow.chaiee.online` **在第 9 节验收完成前不要停机、不要改配置**，它是回退目标。

## 已知的跨境风险（本轮内测最大未知数）

CycleFlow 前端是**用户浏览器直连 Supabase**，不经过你的服务器。Supabase 托管在境外，所以无论服务器放哪，大陆内测用户的登录、周期数据同步、Bestie 功能都要走一次境外连接。

**建议：先找 3-5 个人跑通，确认 Supabase 连接稳定性和速度，再放开到 100 人。** 如果这块体验不行，需要考虑的是换国内数据库，不是换服务器位置。

---

## 1. 买机器与 DNS

### 1.1 购买

阿里云轻量应用服务器 → 地域选**中国香港** → 镜像选 **Alibaba Cloud Linux 3**（与本文命令一致；选 Ubuntu 则需把 `dnf` 换成 `apt`）。

规格 2核2G 起步够用。

### 1.2 DNS 解析

域名控制台 → `cycleflow.asia` → 解析设置，添加：

```text
类型 A    主机记录 @      记录值 <香港服务器公网 IP>
类型 A    主机记录 www    记录值 <香港服务器公网 IP>
```

香港节点无需备案，解析立即生效（TTL 10 分钟内）。验证：

```bash
dig +short cycleflow.asia
```

**必须先看到正确 IP 再做第 6 节的证书签发**，否则 http-01 验证会失败。

### 1.3 防火墙

轻量应用服务器的防火墙**在控制台面板配置，不是 ECS 安全组**。

控制台 → 实例 → 防火墙，放行：

| 应用类型 | 端口 | 说明 |
|---|---|---|
| SSH | 22 | 远程连接 |
| HTTP | 80 | certbot 验证 + HTTPS 跳转 |
| HTTPS | 443 | 主服务 |

**不要放行 3001。** Node 只被 Nginx 本地反代，暴露 3001 会绕过 HTTPS。

系统内的 firewalld 一并放行：

```bash
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https
sudo firewall-cmd --reload
```

---

## 2. 基础环境

```bash
sudo dnf update -y
sudo dnf install -y git nginx curl
```

Node 22（与本地版本一致，避免版本漂移）：

```bash
curl -fsSL https://rpm.nodesource.com/setup_22.x | sudo bash -
sudo dnf install -y nodejs
node -v    # 期望 v22.x
```

### swap（2G 内存必做）

`npm ci` 和 vite build 在 2G 内存上很可能被 OOM kill：

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h    # 确认 Swap 一行有 2.0Gi
```

---

## 3. 拉代码

```bash
sudo mkdir -p /var/www && sudo chown -R $USER:$USER /var/www
cd /var/www
git clone https://github.com/0610chi915-oss/cycleflow.git
cd cycleflow
git checkout main
git log --oneline -1    # 确认含 P0 安全修复
```

---

## 4. 环境变量

```bash
cd /var/www/cycleflow
cp .env.example .env
chmod 600 .env
vi .env
```

必填 11 项：

| 变量 | 值 / 来源 | 备注 |
|---|---|---|
| `DEEPSEEK_API_KEY` | DeepSeek 控制台 | PMS AI 陪伴 |
| `VITE_SUPABASE_URL` | Supabase Settings → API | 构建时注入前端 |
| `VITE_SUPABASE_ANON_KEY` | 同上 | anon key，可公开 |
| `SUPABASE_URL` | 同 `VITE_SUPABASE_URL` | 服务端校验 token |
| `SUPABASE_ANON_KEY` | 同 `VITE_SUPABASE_ANON_KEY` | **不是** service-role key |
| `VITE_APP_URL` | `https://cycleflow.asia` | 见下方警告 |
| `SUPABASE_SMS_HOOK_SECRET` | Supabase Auth Hooks | 保持原值不要重新生成 |
| `ALIYUN_ACCESS_KEY_ID` | 阿里云 RAM | 复用现有 |
| `ALIYUN_ACCESS_KEY_SECRET` | 阿里云 RAM | 用密码管理器传递，勿走聊天/截图 |
| `ALIYUN_SMS_SIGN_NAME` | 阿里云短信 | 已审核通过的签名 |
| `ALIYUN_SMS_TEMPLATE_CODE` | 阿里云短信 | 已审核通过的模板 |

### `VITE_APP_URL` 是构建时变量

`VITE_` 前缀的变量在 `npm run build` 时被**编译进静态文件**。改了它必须重新 build，只重启进程无效。

它决定 Supabase 邮件回跳地址和 Bestie 邀请链接的域名（`src/lib/supabase.ts:33-40`）。

> 阿里云短信 OpenAPI（`dypnsapi.aliyuncs.com`）是公网接口，不要求调用方在大陆，**从香港调用正常**，手机验证码链路不受影响。

---

## 5. 构建

```bash
cd /var/www/cycleflow
npm ci
npm run build
node --test tests/*.test.mjs    # 3 项应全部通过
```

> **不要跑 `npm run lint`。** 它是 `tsc --noEmit`，在 5200+ 行的 App.tsx 上极慢，2G 内存机器上大概率卡死（此前在两个不同环境都复现过）。这不是代码有错 —— 构建用 esbuild，语法和导入错误在 build 阶段就会暴露。

---

## 6. HTTPS 证书

DNS 已生效（`dig +short cycleflow.asia` 返回正确 IP）后再做这步。

```bash
sudo dnf install -y certbot python3-certbot-nginx
sudo systemctl enable --now nginx
```

签发：

```bash
sudo certbot --nginx \
  -d cycleflow.asia -d www.cycleflow.asia \
  --agree-tos -m <你的邮箱> --no-eff-email --redirect
```

`--redirect` 会自动加 80 → 443 跳转。

标准域名证书有效期 90 天，certbot 自带的 systemd timer 会自动续期：

```bash
sudo systemctl enable --now certbot-renew.timer
sudo certbot renew --dry-run    # 验证续期流程
```

---

## 7. 进程守护与 Nginx

### systemd

```bash
sudo vi /etc/systemd/system/cycleflow.service
```

```ini
[Unit]
Description=CycleFlow Node server
After=network.target

[Service]
Type=simple
User=nginx
WorkingDirectory=/var/www/cycleflow
Environment=NODE_ENV=production
Environment=PORT=3001
EnvironmentFile=/var/www/cycleflow/.env
ExecStart=/usr/bin/npm run serve
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
```

> Alibaba Cloud Linux 上 nginx 的运行用户是 `nginx`，不是 Debian 系的 `www-data`。

```bash
sudo chown -R nginx:nginx /var/www/cycleflow
sudo systemctl daemon-reload
sudo systemctl enable --now cycleflow
sudo systemctl status cycleflow
curl -i http://127.0.0.1:3001/healthz    # 期望 200 {"ok":true}
```

### Nginx

certbot 已自动改过配置，但需要确认反代部分。编辑 `/etc/nginx/conf.d/cycleflow.conf`（若 certbot 写进了 `nginx.conf`，把 server 块移出来）：

```nginx
server {
    listen 80;
    server_name cycleflow.asia www.cycleflow.asia;
    return 301 https://cycleflow.asia$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name cycleflow.asia www.cycleflow.asia;

    ssl_certificate     /etc/letsencrypt/live/cycleflow.asia/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/cycleflow.asia/privkey.pem;

    client_max_body_size 1m;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

> Alibaba Cloud Linux 的 nginx 用 `/etc/nginx/conf.d/*.conf`，没有 Debian 的 sites-available/sites-enabled 结构。若默认站点冲突，注释掉 `/etc/nginx/nginx.conf` 里的默认 `server` 块。

```bash
sudo nginx -t && sudo systemctl reload nginx
curl -i https://cycleflow.asia/healthz    # 期望 200 {"ok":true}
```

---

## 8. 切换 Supabase（唯一不可并行的步骤）

前七节全部通过后再做。做完这步短信开始走新服务器。

### 8.1 Send SMS Hook

Supabase → Authentication → Hooks → Send SMS hook：

```text
https://cycleflow.asia/api/auth/sms-hook
```

**Hook Secret 不要重新生成**，保持原值，`.env` 就不用动。若确实重新生成了，必须同步更新 `.env` 并 `sudo systemctl restart cycleflow`。

### 8.2 回跳白名单

Supabase → Authentication → URL Configuration：

- Site URL 改为 `https://cycleflow.asia`
- Redirect URLs 加入 `https://cycleflow.asia/auth/callback`

代码走的回调路径是 `/auth/callback`（`src/lib/supabase.ts:38-40`）。**旧域名的白名单先保留**，回退要用。

### 8.3 验证签名链路

```bash
curl -i -X POST https://cycleflow.asia/api/auth/sms-hook \
  -H 'Content-Type: application/json' -d '{}'
```

期望 `401 {"error":{"message":"Missing required headers"}}`。

这个 401 是**正确结果**，证明请求穿过 Nginx 到达了 Express 的签名校验代码。404 是 Nginx 路由问题；500 且提示 not configured 是 `.env` 没被进程读到。

---

## 9. 验收清单

### 9.1 基础

- [ ] `https://cycleflow.asia/healthz` → 200 `{"ok":true}`
- [ ] 浏览器无证书告警，`www.cycleflow.asia` 正常跳转
- [ ] 首页正常打开，样式和图标正常
- [ ] 刷新任意子页面不出现 404（SPA fallback 生效）
- [ ] `sudo systemctl restart cycleflow` 后服务自动恢复
- [ ] `sudo certbot certificates` 显示证书有效期约 90 天

### 9.2 手机验证码（核心）

- [ ] 输入手机号 → 收到短信
- [ ] Nginx access log 出现 `POST /api/auth/sms-hook`
- [ ] `sudo journalctl -u cycleflow -f` 出现 `[sms-hook] Aliyun SMS sent`
- [ ] 日志中**只有脱敏手机号和 requestId**，无 OTP、AccessKey、Hook Secret
- [ ] 输入验证码成功登录

### 9.3 数据与功能

- [ ] 已有账号能登录，周期数据完整（Supabase 库没换）
- [ ] PMS AI 陪伴能正常对话
- [ ] 未登录状态调用 `/api/pms-chat` 被拒绝
- [ ] Bestie 邀请链接生成的是 `https://cycleflow.asia/...`（若是旧地址说明 `VITE_APP_URL` 没生效，改后必须重新 `npm run build`）
- [ ] **在大陆网络下实测 Supabase 连接速度**（见开头「跨境风险」）

### 9.4 三账号 Bestie 手测（从未做过，必须走一遍）

生产库迁移已于 2026-08-23 确认全部到位（邀请 RPC 修复版、多人回应新约束、旧单人约束已移除、`period_records` 表存在），但端到端从未验证过。

1. Owner 邀请 A、B，两人状态均为「已连接」
2. Owner 标记经期第一天
3. A 打开关怀收件箱回应 → 成功
4. B 对**同一条**状态回应 → **必须也成功**（验证 `unique(notification_id, responder_id)` 生效）
5. A 再次回应同一条 → 提示「你已经回应过这条状态啦」
6. Owner 能分别看到 A、B 两条回应
7. A、B 界面**看不到** Owner 的年龄、体重、周期天数、特殊症状
8. 尝试连接第 4 位 → 被拒绝（上限 3 位）

另外验证邀请的两条路径都通：

- [ ] 复制邀请链接 → 对方浏览器打开 → 登录后自动连接
- [ ] 复制邀请码 → 对方粘贴进「输入邀请码」输入框 → 点连接

---

## 10. 回退方案

新环境出问题时，改回 Supabase 三处配置即可，**不用动服务器**：

1. Send SMS Hook 改回 `https://cycleflow.chaiee.online/api/auth/sms-hook`
2. Site URL 改回旧地址
3. 确认旧域名回调仍在 Redirect URLs 白名单

前后端共用同一个 Supabase 项目和库，回退**不丢用户数据**。这也是验收完成前不能停队友服务器的原因。

---

## 11. 内测跑通后要处理的

### A. 收紧阿里云 RAM 权限

RAM 用户 `power-application-user` 当前持有 `PowerUserAccess`，远超所需：

```json
{
  "Version": "1",
  "Statement": [
    { "Effect": "Allow", "Action": ["dypns:SendSmsVerifyCode"], "Resource": "*" }
  ]
}
```

授权后先成功发一次验证码，再解除 `PowerUserAccess`。

### B. 回收旧 AccessKey

先禁用观察几天，确认无异常再删除。

### C. 下线队友服务器

保留 3-7 天回退窗口。下线前确认 Supabase 无任何配置指向该域名。

### D. 杭州那台机器

轻量服务器不能改地域，本方案用不上。留作他用或到期不续。

### E. 日志轮转

`journalctl` 默认无上限，磁盘容易被占满：

```bash
sudo sed -i 's/^#SystemMaxUse=.*/SystemMaxUse=500M/' /etc/systemd/journald.conf
sudo systemctl restart systemd-journald
```

### F. 拆分 App.tsx

5267 行，是真实技术债，但**不在内测关键路径上**：构建通过、功能正常，且内测期代码会因反馈频繁改动，此时动地基冲突和回归风险最大。

注意：项目**没有 UI 层自动化测试**（现有 3 个测试只覆盖迁移 SQL 和源码文本断言），拆错不会有任何东西报警。拆分前先补关键路径测试。

建议内测结束后再做。

---

## 日常更新流程

```bash
cd /var/www/cycleflow
git pull
npm ci
npm run build
sudo systemctl restart cycleflow
curl -i https://cycleflow.asia/healthz
```

改过任何 `VITE_` 变量时，`npm run build` 这步不能省。

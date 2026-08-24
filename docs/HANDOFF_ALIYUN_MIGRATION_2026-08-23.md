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

### 2026-08-23 实测：不需要梯子（风险未成真）

大陆家庭宽带、**关闭代理**下测得：

```text
dig +short cycleflow.asia        → 47.82.117.148          解析正常
https://cycleflow.asia/healthz   → 200，总耗时 2.01 / 1.68 / 2.11 s（三次）
  其中 TLS 握手（time_appconnect） → 1.67 / 1.34 / 1.78 s   ← 占了绝大部分
  握手完到首字节                    → 约 0.34 s              ← 服务端本身很快
Supabase /auth/v1/health          → 401，耗时 1.07 s
```

另外把链接发给多位朋友，**均在不挂梯子的情况下正常打开**。

两点读法：

- Supabase 那条的 `401` 是**正确响应**。GoTrue 的 `/auth/v1/health` 要求带 `apikey` 头，裸 curl 被拒是预期的；有意义的信息是它 **1.07 秒内给了响应**，说明跨境这一跳在裸网下通。
- 慢的不是服务端逻辑（0.34s），而是**建连**。curl 每次都是新进程、新握手，浏览器有 HTTP/2 + 会话复用，整个页面只付一次这个成本，所以实际体感优于 2 秒这个数字。

**仍未验证**：朋友只是「打开了页面」，没有实际注册/登录。浏览器直连 Supabase 那一跳要等真人走完登录流程才算验收（见 9.3）。

---

## 当前进度（2026-08-23 暂停点）

服务器 `47.82.117.148`（香港轻量，ACL 3.21.04，2C2G），登录用户 `admin`（root 直连已禁用，SSH 密码登录也关着，目前只能走控制台「远程连接」）。

**已完成**：第 1-7 节全部。证书已签发在 `/etc/letsencrypt/live/cycleflow.asia/`，systemd + Nginx 跑通，`https://cycleflow.asia/healthz` 返回 200，页面和子页面刷新正常。`.env` 12 项齐全（属主 `nginx:nginx`，权限 600），`VITE_APP_URL` 已确认编译进 `dist`（`grep -o 'cycleflow\.asia' dist/assets/*.js` 命中），**不需要重新 build**。

`SUPABASE_SMS_HOOK_SECRET` 已换新值并修好格式，签名链路自检通过：

```text
curl -X POST .../api/auth/sms-hook -d '{}'  →  401 {"error":{"message":"Missing required headers"}}
```

`.env` 全部 12 项的引号已审计。除 hook secret 外还捞出一个真问题：**`DEEPSEEK_API_KEY` 当时是空值 `""`**（长度 2，只有一对空引号），已从本地 Mac 补齐为 35 字符的 `sk-` 开头值。这个变量只在调用 `/api/pms-chat` 时才读，服务照常启动，所以不做引号审计根本发现不了 —— 会一直到真机测 AI 陪伴时才炸。

### 服务器侧验收结果（2026-08-23 20:54 全部通过）

```text
systemctl is-active cycleflow            → active
GET  /healthz                            → 200
POST /api/auth/sms-hook  （无签名头）     → Missing required headers   ← 正确
POST /api/pms-chat       （未登录）       → 401
.env 变量数                               → 12
.env 权限                                 → -rw------- nginx nginx
证书                                      → cycleflow.asia，剩余 89 天（2026-11-21 到期）
```

服务器侧到此不需要再动。

第 8 节（Supabase 切换）已完成，第 9.1 / 9.2 / 9.3 全部通过。

### 开放内测前还剩什么（2026-08-23 收盘时的判断）

按「不做会怎样」排序，不是按工作量排序。

**1. 证书自动续期 —— 已实测通过（2026-08-23）**

```text
sudo certbot renew --dry-run
→ Congratulations, all simulated renewals succeeded
  /etc/letsencrypt/live/cycleflow.asia/fullchain.pem (success)
```

> 曾担心第 7 节手写 `cycleflow.conf` 之后，80 端口无条件 `return 301` 会挡掉 ACME 验证（nginx 的 `return` 执行在 server 层 rewrite 阶段，早于 location 匹配）。**这个担心不成立**：certbot 的 nginx 插件在验证时会临时往配置里插入精确匹配的 challenge location 并 reload，验证完再撤掉，本来就是为带跳转的配置设计的。dry-run 走的是完整真实流程（只是不真换证书），结果可信。
>
> 保留这条记录是因为：如果将来把 authenticator 从 nginx 插件换成 webroot，这个隐患就会变成真的 —— 那时必须在 `return 301` **之前**加 `location ^~ /.well-known/acme-challenge/`。

**2. 整机重启测试 + 内核安全更新 —— 已完成（2026-08-23）**

原先记的是「内测跑通后再做」，**这个判断是错的**：验收清单只测过 `systemctl restart cycleflow`，从未测过整机重启，所以「nginx 开机自启」「swap 真的从 `/etc/fstab` 挂上」「断电后服务自己恢复」三件事一直只是假设。0 用户时重启零成本，100 人在用时就是线上事故。已改为内测前做。

`dnf upgrade-minimal --security` 报 `Nothing to do` —— 这是**正常的**。登录横幅那两行的含义是「新内核已安装，但仍在跑旧内核」，差的只是重启：

```text
rpm -q kernel-core  →  5.10.134-19.1（运行中）
                       5.10.134-19.8（已装，待重启启用）
```

重启后实测，全部未经手动干预自行恢复：

```text
uptime      up 0 min
uname -r    5.10.134-19.8.al8.x86_64     ← 内核已切换
nginx       active                        ← 开机自启成功
cycleflow   active                        ← 开机自启成功
swap        /swapfile 2G，USED 0B         ← 从 fstab 正常挂载
healthz     HTTP/2 200                    ← 站点自动恢复
```

**3. journald 日志上限 —— 已完成（2026-08-23）**

`/etc/systemd/journald.conf` 第 22 行 `SystemMaxUse=500M`。当前占用 8M。日志自 2025-06-29 起累积，此前无上限，磁盘占满会连带搞挂服务。

**4. 清理 Supabase Redirect URLs 里的 onrender 条目**（见第 11 节 E）。两分钟，随时可做。

**5. 数据库备份 —— 确认为「无备份」，这是扩量前的硬门槛（2026-08-23 查证）**

Supabase Dashboard → Database → Backups 显示：

> **Free Plan does not include project backups.** Upgrade to the Pro Plan for up to 7 days of scheduled backups.

页面顶部那句「Projects are backed up daily around midnight」是**通用说明文字，不是当前项目的状态**，容易看反。当前实际状态：**一份备份都没有**，内测用户录入的周期数据一旦丢失不可恢复。

同一层级还有第二个免费版限制：**项目闲置约一周会被自动暂停**。暂停后页面仍能打开（静态资源在自己的服务器上），但所有登录和数据同步失败 —— 故障表现容易被误判成代码问题。内测期间每天有人用不会触发，内测断档或结束后放着不管就会。

放开到 100 人前必须二选一：

- **升 Pro（约 $25/月）** —— 7 天滚动备份 + 不会自动暂停，一步到位。**推荐**：用户数据丢失没有第二次机会，这是本项目最便宜的一次风险对冲。
- **自建 `pg_dump` 定时任务** —— 免费，但要把数据库密码放上服务器（多一个密钥要管），且**解决不了自动暂停问题**。

3-5 人这一轮可以先不升级，但开测前应手动导出一次全量备份存本地。

**6. 没有任何监控告警。** `Restart=always` 只能救进程崩溃，救不了磁盘占满、OOM 循环、证书续期失败这类问题 —— 出事时你只能等用户来报。小规模内测可接受，扩量前需要补。

**7. 第 9.4 节三账号 Bestie 手测**（唯一需要真人配合的项，见下）。第 8 步「第 4 位被拒绝」需要**第四个账号**，两位朋友只够走前七步。

> 9.4 **不需要守着服务器**。服务已 `enable` 且 `Restart=always`，7×24 自己跑；journald 留存历史日志，不必开着 `journalctl -f` 盯。但 Owner 必须在场 —— 第 1、2、6 步是 Owner 视角，第 7 步可让朋友各自截屏发来。

### 两个坑（已踩）

- `.env` 权限是 600/nginx，用 `admin` 直接 `< .env` 会 Permission denied，检查脚本要用 `sudo cat .env |` 管道读。
- 编辑用 `sudo nano`，**不要用 `sudo -u nginx nano`** —— nginx 是无 home 的系统账号，nano 会打开空 buffer，看起来像文件被清空了。
- `sed -i 's|^VITE_APP_URL=.*|...|'` 在该行不存在时**静默无效**，不会报错。补 `VITE_APP_URL` 要用追加，不能靠 sed 替换。
- 本地 Mac 的 `.env` 只有 3 项，**不是完整配置**。别再假设"从本地拷一份就行"，先 `grep -o '^[A-Z_]*=' .env` 确认有几项再动手。

### 待处理的安全项

- ~~`SUPABASE_SMS_HOOK_SECRET` 旧值曾在聊天截图中明文出现，必须换新~~ —— 已于 2026-08-23 重新生成并填入 `.env`。
- `ALIYUN_ACCESS_KEY_ID` / `SECRET` 由队友经微信传递过，验收通过后在 RAM 新建一对替换，旧的先禁用观察几天再删（见第 11 节 B）。
- ~~系统有 7 个内核安全更新待装~~ —— 已于 2026-08-23 完成：新内核本就已安装，重启后切换到 `5.10.134-19.8`，重启验证一并通过。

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

必填 12 项（`sudo grep -c '^[A-Z_]*=..*' .env` 应输出 `12`）：

| 变量 | 值 / 来源 | 备注 |
|---|---|---|
| `DEEPSEEK_API_KEY` | DeepSeek 控制台 | PMS AI 陪伴 |
| `VITE_SUPABASE_URL` | Supabase Settings → API | 构建时注入前端 |
| `VITE_SUPABASE_ANON_KEY` | 同上 | anon key，可公开 |
| `SUPABASE_URL` | 同 `VITE_SUPABASE_URL` | 服务端校验 token |
| `SUPABASE_ANON_KEY` | 同 `VITE_SUPABASE_ANON_KEY` | **不是** service-role key |
| `VITE_APP_URL` | `https://cycleflow.asia` | 见下方警告 |
| `SUPABASE_SMS_HOOK_SECRET` | Supabase Auth Hooks | 本轮必须重新生成，格式要求见 8.1 |
| `ALIYUN_ACCESS_KEY_ID` | 阿里云 RAM | 复用现有 |
| `ALIYUN_ACCESS_KEY_SECRET` | 阿里云 RAM | 用密码管理器传递，勿走聊天/截图 |
| `ALIYUN_SMS_SIGN_NAME` | 阿里云短信 | 已审核通过的签名 |
| `ALIYUN_SMS_TEMPLATE_CODE` | 阿里云短信 | 已审核通过的模板 |
| `ALIYUN_SMS_VALID_MINUTES` | `10` | 验证码有效期，`server.ts:87` 读取 |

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
    listen 443 ssl http2;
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

> ACL 3 自带的是 **nginx 1.24**，只认 `listen 443 ssl http2;` 这种旧写法。`http2 on;` 是 1.25.1 才引入的指令，在这里会报 `unknown directive "http2"`。

### www 必须 301 到主域名（不只是 SEO 问题）

上面的配置刻意把 `www.cycleflow.asia` 拆成**独立的 443 server 块并 301 到主域名**，而不是像 80 端口那样把两个域名写进同一个 `server_name`。

原因和本项目架构直接相关：**localStorage 按 origin 隔离**。CycleFlow 是 localStorage-first 的，如果 www 和主域名都能直接提供服务，用户从 www 进和从主域名进会看到两份互不相通的周期数据，表现是「我的记录怎么没了」，而且从代码层面完全查不出来。内测用户互相转发链接时最容易踩到。

验证（**reload 之后要等几秒再测**）：

```bash
curl -sI https://www.cycleflow.asia | head -1     # 期望 HTTP/2 301
curl -sI http://cycleflow.asia | head -1          # 期望 HTTP/1.1 301
```

> `systemctl reload nginx` 是优雅重载，旧 worker 会把手上的连接服务完才退出。**紧跟在 reload 后面用 `&&` 串一条 curl 会打到旧配置**，看起来像改了没生效。2026-08-23 因此误判过一次。

> 备份文件不要留在 `/etc/nginx/conf.d/`。虽然 `include` 匹配的是 `*.conf`、`.conf.bak` 不会被加载，但一旦被改名就会出现两个块声明同一 `server_name` —— 这种冲突 nginx 不报错，只是静默按第一个匹配走。备份放 `/etc/nginx/backup/`。

### 手写 server 块会丢掉 certbot 的 TLS 加固（2026-08-23 踩到）

certbot 原本在每个 443 块里写了一行 `include /etc/letsencrypt/options-ssl-nginx.conf;`。用 `tee` 重写配置解决 www 跳转时，**这行被覆盖没了**，实测确认：

```text
grep -n 'ssl_\|include' /etc/nginx/conf.d/cycleflow.conf
→ 只有 4 行 ssl_certificate / ssl_certificate_key，没有任何 include
```

丢了之后 nginx 回退默认值，两个后果：**`ssl_session_cache` 默认是关的**（`nginx.conf` 第 65-66 行那两条是注释状态），每个新连接都做完整握手；而且 TLSv1 / TLSv1.1 会被打开。后者是安全回退，比性能更要紧。

修法是把这行补回两个 443 块（`options-ssl-nginx.conf` 里的 `ssl_session_cache` 用的是同名共享内存区，在多个 server 块里重复 include 是 certbot 自己的标准做法，不会冲突）：

```bash
sudo sed -i '/ssl_certificate_key/a\    include /etc/letsencrypt/options-ssl-nginx.conf;' /etc/nginx/conf.d/cycleflow.conf
```

> 别指望它能压掉那 1.7 秒首次握手 —— 会话复用只对**同一客户端的后续连接**有效，首次建连的跨境 RTT 是物理上限。这一项主要是安全修复。

### gzip 默认是关的

ACL 3 的 `nginx.conf` 里没有任何生效的 `gzip` 指令，实测两侧字节数完全一致：

```text
不压缩 367582 字节
压缩后 367582 字节   ← 带 Accept-Encoding: gzip 也没压
```

也就是每个用户打开页面都在跨境拉 367KB 原始 JS。这是当前性价比最高的一处优化，开启后实测：

```text
367582 字节  →  112148 字节     压掉 69.5%
```

不要往已有的 server 块里塞，单独放一个 http 层配置文件（`conf.d/*.conf` 是被 include 在 `http{}` 里的，裸指令即作用于 http 层，被所有 server 块继承）：

```bash
sudo tee /etc/nginx/conf.d/00-gzip.conf > /dev/null <<'EOF'
gzip on;
gzip_comp_level 6;
gzip_min_length 1024;
gzip_proxied any;
gzip_vary on;
gzip_types text/plain text/css application/javascript application/json application/manifest+json image/svg+xml;
EOF
```

> 加之前**必须先确认 `nginx.conf` 里没有生效的 `gzip on;`**。nginx 对同一层级的重复指令是 `[emerg] "gzip" directive is duplicate`，直接拒绝启动。
> `gzip_proxied any;` 不能省 —— 响应是从 Node 反代回来的，该指令默认 `off` 会跳过代理响应。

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

**URL 必须带完整路径。** 只填 `https://cycleflow.asia` 会被 SPA fallback 接走，Supabase 拿到的是 index.html。

**本轮 Hook Secret 必须重新生成**（旧值曾在聊天截图中明文出现）。点 `Generate secret` 拿到新值后：**先填服务器 `.env`、重启、验证格式，再回来点 Save** —— 反过来做会让中间这段时间的线上验证码全部失败。

### Hook Secret 的格式要求（踩过坑）

`server.ts:100` 剥掉 `v1,whsec_` 前缀后，把剩余部分交给 `standardwebhooks`，其构造函数**在任何签名校验之前就做 base64 解码**。所以 secret 值本身不合法时，报的是 `401 Base64Coder: incorrect characters for decoding`，与请求有没有带签名头无关 —— 别被 401 误导去查 Nginx。

**这一行绝对不能加引号**（2026-08-23 实际踩到，耗了很久）。

`.env` 是通过 systemd 的 `EnvironmentFile=` 注入的，而 **systemd 的解析规则和 shell 不同，它会把双引号当成值的一部分原样传给进程**。写成 `SUPABASE_SMS_HOOK_SECRET="v1,whsec_XXX"` 时，进程拿到的是 `v1,whsec_XXX"`，结尾多一个引号：`server.ts:100` 的 `startsWith('v1,whsec_')` 仍为 true、前缀正常剥离，但残留的 `"` 是非法 base64 字符，于是报 `Base64Coder`。

坑在于**报错信息完全不指向引号**，而且开头 9 个字符看起来一切正常。base64 字符集里没有空格和特殊符号，这一行本来就不需要引号。正确写法：

```bash
sudo sed -i '/^SUPABASE_SMS_HOOK_SECRET=/d' /var/www/cycleflow/.env
echo 'SUPABASE_SMS_HOOK_SECRET=新值' | sudo tee -a /var/www/cycleflow/.env > /dev/null
sudo chown nginx:nginx /var/www/cycleflow/.env && sudo chmod 600 /var/www/cycleflow/.env
```

> `sudo sed -i` 会把文件属主改成 root（它是新建文件再重命名，不是原地改），所以每次用完都要补 `chown` 回 `nginx:nginx`。

### 体检这个值的正确姿势

**不要用 `tr -d '"'` 洗掉引号再量长度** —— 那正好把唯一的病因洗没了，会得到一个「长度完美」的假阳性结果，这次就是这么绕了好几轮。要量**原始长度**，并且和进程内的值对比：

```bash
# 文件里的原始长度（不洗引号）
sudo sed -n 's/^SUPABASE_SMS_HOOK_SECRET=//p' /var/www/cycleflow/.env | awk '{print "文件:", length($0)}'

# 进程内存里的真实长度
for P in $(pgrep -f 'server.ts'); do V=$(sudo cat /proc/$P/environ | tr '\0' '\n' | sed -n 's/^SUPABASE_SMS_HOOK_SECRET=//p'); echo "进程 $P: ${#V}"; done
```

两者必须相等（`v1,whsec_` + 80 字符 = 89 是本轮的实际值）。**不相等就是 systemd 注入环节动了值**，不用再怀疑文件内容。

> 读 `/proc/$PID/environ` 必须用 `sudo cat ... | ` 管道。写成 `sudo cmd < /proc/$PID/environ` 会 Permission denied —— 重定向由当前 shell 执行，`sudo` 管不到它。同理 `.env` 也不能用 `sudo cmd < .env`。

### 8.2 回跳白名单

Supabase → Authentication → URL Configuration：

- Site URL 改为 `https://cycleflow.asia`
- Redirect URLs 加入 `https://cycleflow.asia/auth/callback`

代码只有一处回调：`getAuthRedirectUrl()` 拼 `VITE_APP_URL` + `/auth/callback`（`src/lib/supabase.ts:39-41`），用在邮箱注册、magic link、重置密码。所以白名单**只需要 `/auth/callback` 这一条，不需要通配符**。

2026-08-23 实际状态：Site URL 已改为 `https://cycleflow.asia`，白名单含 `https://cycleflow.asia/auth/callback` 以及两条历史遗留的 `https://cycleflow-tqgn.onrender.com/...`（更早的 Render 部署）。

**回退所需的 `https://cycleflow.chaiee.online/auth/callback` 原本不在白名单里** —— 队友服务器编译进去的 `VITE_APP_URL` 是那个域名，回退后邮箱注册和重置密码会被 Supabase 拒绝（手机验证码不走回调，不受影响）。已补加。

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

- [x] `https://cycleflow.asia/healthz` → 200 `{"ok":true}`
- [x] 首页正常打开，样式和图标正常
- [x] 刷新任意子页面不出现 404（SPA fallback 生效）
- [x] `sudo systemctl restart cycleflow` 后服务自动恢复
- [x] `sudo certbot certificates` 显示证书有效期 89 天
- [x] `www.cycleflow.asia` → 301 到 `https://cycleflow.asia`（HTTP 和 HTTPS 两侧都跳）
- [x] certbot 的 `options-ssl-nginx.conf` include 已补回两个 443 块（TLSv1/1.1 关闭 + 会话复用）
- [x] gzip 已开启，主 JS 包 367582 → 112148 字节

### 9.2 手机验证码（核心）

- [x] 输入手机号 → 收到短信（2026-08-23 用一个新手机号实测通过）
- [x] `sudo journalctl -u cycleflow` 出现 `[sms-hook] Aliyun SMS sent`
- [x] 日志中**只有脱敏手机号和 requestId**，无 OTP、AccessKey、Hook Secret
- [x] 输入验证码成功登录

实际日志形状（2026-08-23 21:18:04）：

```text
[sms-hook] Aliyun SMS sent {
  provider: 'dypnsapi.SendSmsVerifyCode',
  phone: '86***7040',        ← 只留国家码 + 后四位
  requestId: '...',
  bizId: '...'
}
```

这条一次性证明了整条链路：Supabase → 香港服务器（签名校验通过）→ 阿里云短信 API（AccessKey、签名 `恒创联众`、模板 `100001` 全部有效）。**日志会留存，不需要为了验收重发一次短信。**

> 之前担心过 `ALIYUN_SMS_TEMPLATE_CODE="100001"` 太短不像正常模板号，实测证明是对的 —— 这些值来自队友那台正在跑生产的服务器。

### 9.3 数据与功能

- [ ] 已有账号能登录，周期数据完整（Supabase 库没换）
- [x] PMS AI 陪伴能正常对话（今天补的 `DEEPSEEK_API_KEY` 有效）
- [x] 未登录状态调用 `/api/pms-chat` 被拒绝（返回 401）
- [x] 每日轮次限流生效（界面显示「今天已聊 1/30 轮」）
- [x] 医疗安全文案在线上可见（对话底部「如果你现在感觉很不好 → 这里有一些支持资源」）
- [x] Bestie 邀请链接生成的是 `https://cycleflow.asia/?bestieInvite=...`，确认 `VITE_APP_URL` 已编译进 `dist`，无需重新 build
- [x] **在大陆网络下实测 Supabase 连接速度** —— 裸网可达，1.07s 响应；多位朋友无梯子可打开页面（见开头「跨境风险」）
- [ ] **真人在大陆裸网下完成一次注册/登录**（上一条只验证了网络可达，没验证登录流程）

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

> **这一项同时是权属项，优先级比原先记的高**（2026-08-24 补）。短信签名是 `恒创联众`、模板 `100001`，值来自队友那台生产服务器 —— 也就是说核心登录链路跑在**别人主体的阿里云账号**下。签名和模板按企业主体审核，无法迁移到你自己账号。对方欠费、被封或不再提供，用户直接登不进来，且你修不了。另外用户收到验证码时看到的发信方是一个陌生公司名，对一个讲信任的女性健康产品是实打实的体验损失。
>
> 建议在扩量之前，用你自己的实名主体去阿里云申请 CycleFlow 的短信签名和模板（审核通常几个工作日）。先去确认那对 AccessKey 属于谁的主账号。详见 `HANDOFF_IP_OWNERSHIP_2026-08-24.md` 第 5 步。

### C. 下线队友服务器

保留 3-7 天回退窗口。下线前确认 Supabase 无任何配置指向该域名。

### D. 杭州那台机器

轻量服务器不能改地域，本方案用不上。留作他用或到期不续。

### E. 清理 Supabase Redirect URLs 里的历史条目

白名单里还有两条 `https://cycleflow-tqgn.onrender.com/auth/callback` 和 `https://cycleflow-tqgn.onrender.com/**`，来自更早的 Render 部署。

`/**` 通配符指向一个可能已弃用的免费服务。**Render 的子域名在服务被删除后可被他人重新注册**，届时它就成了一个被 Supabase 允许的 auth token 接收地址。概率很低，但属于该清的东西 —— 确认那个 Render 服务不再需要后就删掉这两条。

### F. 日志轮转

~~`journalctl` 默认无上限，磁盘容易被占满~~ —— 已于 2026-08-23 完成，`SystemMaxUse=500M`：

```bash
sudo sed -i 's/^#\?SystemMaxUse=.*/SystemMaxUse=500M/' /etc/systemd/journald.conf
sudo systemctl restart systemd-journald
```

> 原文写的是 `s/^#SystemMaxUse=/`，只能匹配注释状态那一行。用 `^#\?` 才能兼容「已取消注释」的情况。改完务必 `grep -n '^SystemMaxUse'` 确认真的写进去了 —— sed 不匹配时是**静默无效**，不报错。

### G. 拆分 App.tsx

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

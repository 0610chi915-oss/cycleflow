# CycleFlow 手机验证码链路交接

> 日期：2026-07-30  
> 目标：先在当前队友服务器修通 Supabase → CycleFlow Hook → 阿里云短信，再迁移服务器。  
> 安全要求：本文和任何聊天记录中都不得出现 AccessKey Secret、Hook Secret 或验证码。

## 当前已确认

- Supabase 项目名称：`cycleflow`
- Supabase Project Ref（该项目的唯一 ID，不是另一个项目）：`qqhjybyudqsaonuwngwp`
- Send SMS Hook 已启用。
- Hook Endpoint 已从旧 Render 地址更新为：

```text
https://cycleflow.chaiee.online/api/auth/sms-hook
```

- Hook Secret 未重新生成，仍保持原值。
- 新域名健康检查正常：

```text
GET https://cycleflow.chaiee.online/healthz → 200
```

- Nginx 到 Express 的 Hook 路由正常。2026-07-30 使用无签名空请求测试：

```text
POST https://cycleflow.chaiee.online/api/auth/sms-hook → 401
{"error":{"message":"Missing required headers"}}
```

该 401 是预期结果，证明请求已到达 Express 的签名校验代码，不是 Nginx 404。

## 阿里云 RAM 检查结果

- 已确认 CycleFlow 使用的 RAM 用户：

```text
power-application-user
```

- 旧 AccessKey 仍为“已启用”，并非过期。
- 旧 AccessKey 最近一次 Dypns 使用时间为 2026-07-13。
- AccessKey 没有启用公网或专有网络 IP 限制。
- RAM 用户目前拥有 `PowerUserAccess`，可以调用短信，但权限过大。
- 因旧 Secret 已无法确认保存位置，用户已创建并安全保存一组新 AccessKey。
- 旧 AccessKey 暂时保留，成功验收前不得禁用或删除。

## 队友需要执行

### 1. 更新实际运行环境

在服务器实际加载的 `.env` 中，只替换以下两项：

```env
ALIYUN_ACCESS_KEY_ID=<新 AccessKey ID>
ALIYUN_ACCESS_KEY_SECRET=<新 AccessKey Secret>
```

不要修改：

```env
SUPABASE_SMS_HOOK_SECRET
ALIYUN_SMS_SIGN_NAME
ALIYUN_SMS_TEMPLATE_CODE
```

注意：

- 新密钥由用户通过密码管理器、当面输入或其他安全方式提供。
- 不要把密钥发到普通聊天、日志、截图或工单。
- 不要提交 `.env` 到 Git。
- 修改前确认这是服务进程实际读取的 `.env`，不要只改本地 `E:\cycleflow\.env` 却漏掉服务器运行目录。

### 2. 验证配置完整性

只输出 present/missing，不打印真实值：

```bash
for key in \
  ALIYUN_ACCESS_KEY_ID \
  ALIYUN_ACCESS_KEY_SECRET \
  SUPABASE_SMS_HOOK_SECRET \
  ALIYUN_SMS_SIGN_NAME \
  ALIYUN_SMS_TEMPLATE_CODE
do
  if grep -Eq "^${key}=.+$" .env; then
    echo "${key}=present"
  else
    echo "${key}=missing"
  fi
done
```

如果通过 Windows 本地目录中转，至少确认服务器最终运行目录也已收到新文件；不要仅以 `scp` 命令成功作为部署完成依据。

### 3. 重启当前服务

使用当前服务器实际采用的进程管理方式重启 Node/Express，例如 systemd、PM2、Docker 或现有部署脚本。不要猜服务名；先查看当前运行方式再重启。

重启后检查：

```bash
curl -i https://cycleflow.chaiee.online/healthz
```

预期：

```text
HTTP 200
{"ok":true}
```

### 4. 进行一次真实 OTP 验收

1. 在 CycleFlow 登录界面输入测试手机号并请求验证码。
2. 同时观察 Nginx access log，应出现：

```text
POST /api/auth/sms-hook
```

3. 观察 Node 应用日志。

成功时应出现类似：

```text
[sms-hook] Aliyun SMS sent
```

日志只应包含脱敏手机号、requestId/bizId，不应打印 OTP、AccessKey 或 Hook Secret。

4. 确认测试手机收到验证码。
5. 输入验证码并确认 Supabase 登录成功。

## 错误定位

| 现象 | 优先检查 |
| --- | --- |
| Nginx 没有 POST 记录 | Supabase Hook Endpoint/Enabled 状态 |
| Hook 返回 401 | `SUPABASE_SMS_HOOK_SECRET` 与 Supabase Hook Secret 不一致 |
| Hook 返回 500，提示 credentials/sign/template 未配置 | 服务器 `.env` 缺少对应变量，或服务未重新加载 |
| Hook 返回 502 | 阿里云 AccessKey、RAM 权限、短信签名/模板或供应商返回错误 |
| Hook 超时 | HTTP Hook 需快速完成；检查服务器到阿里云接口的网络及响应时间 |
| Nginx 有请求但应用无日志 | Nginx upstream、进程重启或日志查看对象不正确 |

## 验收成功后再做

### A. 禁用旧 AccessKey

先禁用，不立即删除。保留一个短回滚窗口，确认新 Key 连续正常后再回收旧 Key。

### B. 收紧 RAM 权限

当前 `PowerUserAccess` 过大。创建并授权以下最小自定义策略：

```json
{
  "Version": "1",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "dypns:SendSmsVerifyCode"
      ],
      "Resource": "*"
    }
  ]
}
```

授权该策略后，先再次发送一次验证码；成功后再解除 `PowerUserAccess`。

### C. 最终迁移

当前链路修通后，再将以下内容一起迁移到用户自己的服务器：

- `dist/` 静态资源与 Node 服务
- Nginx 域名、HTTPS、SPA fallback 与 `/api` 反向代理
- 所有服务器环境变量
- 进程守护与健康检查
- 日志路径和轮转策略

迁移后使用同一手机号测试流程重新验收，成功后再下线队友服务器。

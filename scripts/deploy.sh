#!/usr/bin/env bash
#
# CycleFlow 服务器部署脚本。用法（本地）：
#   ssh -t admin@47.82.117.148 'bash /var/www/cycleflow/scripts/deploy.sh'
#
# 为什么整个脚本必须以 root 运行（2026-08-30 在服务器上实测确认）：
#   1. /var/www/cycleflow 属主是 nginx，admin 跑任何 git 命令都会撞
#      "fatal: detected dubious ownership"。
#   2. .env 是 600 nginx:nginx，admin 读不到。这条最危险：Vite 读不到 .env
#      时**不会报错**，只会静默产出一个 VITE_SUPABASE_* 全为 undefined 的前端，
#      构建显示成功、站点却连不上数据库。所以下面除了权限，还要在构建后
#      反查 dist 里有没有真的编译进 Supabase 地址。
#
# 失败即回滚：健康检查或产物校验任一不过，自动 reset 回部署前的 commit
# 重新构建重启，宁可停留在旧版本，也不留一个坏站点。

set -Eeuo pipefail

APP_DIR=/var/www/cycleflow
SERVICE=cycleflow
HEALTH_URL=https://cycleflow.asia/healthz
HEALTH_RETRIES=10
HEALTH_INTERVAL=3

# 允许直接以 admin 身份调用，脚本自己提权
if [ "$(id -u)" -ne 0 ]; then
  exec sudo bash "$0" "$@"
fi

# 仓库属主是 nginx，root 同样会被 git 的 safe.directory 拦下来。
# 用 -c 逐条注入而不是写进全局配置，避免在服务器上留下隐式状态。
GIT=(git -C "$APP_DIR" -c "safe.directory=$APP_DIR")

cd "$APP_DIR"

PREV_COMMIT="$("${GIT[@]}" rev-parse HEAD)"
echo "==> 当前版本 ${PREV_COMMIT:0:7}"

echo "==> 拉取最新代码"
"${GIT[@]}" fetch origin main
NEW_COMMIT="$("${GIT[@]}" rev-parse origin/main)"

if [ "$PREV_COMMIT" = "$NEW_COMMIT" ]; then
  echo "==> 已经是最新版本，无需部署"
  exit 0
fi

# --ff-only：服务器上的 main 永远只应该是远端的镜像。
# 如果这里失败，说明有人直接在服务器上改了代码，那是必须人工处理的情况，
# 不能让脚本自作主张 merge。
"${GIT[@]}" merge --ff-only origin/main

echo "==> 校验 .env"
if [ ! -r .env ]; then
  echo "!! 读不到 .env，中止部署（继续下去会构建出一个没有 Supabase 配置的前端）"
  exit 1
fi
for key in VITE_SUPABASE_URL VITE_SUPABASE_ANON_KEY VITE_APP_URL; do
  if ! grep -q "^${key}=" .env; then
    echo "!! .env 里缺少 ${key}，中止部署"
    exit 1
  fi
done

build_and_restart() {
  npm ci
  npm run build
  # 构建产物此刻属于 root，改回 nginx（服务的运行用户）；.env 权限单独兜回 600
  chown -R nginx:nginx "$APP_DIR"
  chmod 600 "$APP_DIR/.env"
  systemctl restart "$SERVICE"
}

# 站点从外部真的可访问，而不是只有进程活着
check_health() {
  local i
  for ((i = 1; i <= HEALTH_RETRIES; i++)); do
    if curl -fsS -o /dev/null "$HEALTH_URL"; then
      return 0
    fi
    sleep "$HEALTH_INTERVAL"
  done
  return 1
}

# 反查 .env 确实被 Vite 读到了。这是本脚本存在的主要理由之一：
# 没有这一步，一次静默的空配置构建会伪装成"部署成功"。
check_bundle() {
  grep -q 'supabase\.co' "$APP_DIR"/dist/assets/*.js
}

echo "==> 构建并重启（${PREV_COMMIT:0:7} -> ${NEW_COMMIT:0:7}）"
build_and_restart

echo "==> 验证"
if check_health && check_bundle; then
  echo "==> 部署成功：${NEW_COMMIT:0:7}"
  exit 0
fi

echo "!! 验证未通过，回滚到 ${PREV_COMMIT:0:7}"
"${GIT[@]}" reset --hard "$PREV_COMMIT"
build_and_restart

if check_health && check_bundle; then
  echo "!! 部署失败，已回滚到 ${PREV_COMMIT:0:7}，站点恢复正常。请查上面的报错。"
else
  echo "!! 部署失败，且回滚后站点仍不正常 —— 需要人工介入，立刻查 journalctl -u ${SERVICE} -n 50"
fi
exit 1

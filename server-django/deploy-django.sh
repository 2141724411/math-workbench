#!/usr/bin/env bash
# 高数工作台 Django 后端一键部署（登录 OIDC + 学习数据云端同步）
# 在服务器上以 root 执行：sudo bash deploy-django.sh
set -euo pipefail

APP_DIR="${MW_DJANGO_DIR:-/opt/math-workbench-django}"
SERVICE_NAME="math-workbench-django"
LISTEN_HOST="127.0.0.1"
LISTEN_PORT="${MW_DJANGO_PORT:-8000}"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ "$(id -u)" -ne 0 ]; then
  echo "请用 root 运行：sudo bash deploy-django.sh" >&2
  exit 1
fi

echo "[1/6] 准备 Python 3（需要 >= 3.10）"
PYTHON_BIN="$(command -v python3.12 || command -v python3.11 || command -v python3)"
"$PYTHON_BIN" -c 'import sys; assert sys.version_info >= (3, 10), "Python 版本过低，需要 >= 3.10"'
if ! dpkg -s python3-venv >/dev/null 2>&1 && command -v apt-get >/dev/null; then
  apt-get update -qq && apt-get install -y -qq python3-venv
fi

echo "[2/6] 同步代码到 $APP_DIR"
mkdir -p "$APP_DIR"
cp -r "$SRC_DIR/manage.py" "$SRC_DIR/requirements.txt" "$SRC_DIR/mwserver" "$SRC_DIR/oidc_auth" "$SRC_DIR/sync" "$APP_DIR/"

echo "[3/6] 创建/更新 venv 并安装依赖"
python3 -m venv "$APP_DIR/venv" 2>/dev/null || "$PYTHON_BIN" -m venv "$APP_DIR/venv"
"$APP_DIR/venv/bin/pip" install -q --upgrade pip
"$APP_DIR/venv/bin/pip" install -q -r "$APP_DIR/requirements.txt"

echo "[4/6] 环境配置与密钥权限（不把密钥写进代码库）"
if [ ! -f "$APP_DIR/.env" ]; then
  cp "$SRC_DIR/.env.example" "$APP_DIR/.env"
  SECRET="$("$APP_DIR/venv/bin/python" -c 'import secrets; print(secrets.token_urlsafe(48))')"
  sed -i "s/^DJANGO_SECRET_KEY=.*/DJANGO_SECRET_KEY=${SECRET}/" "$APP_DIR/.env"
  echo "已生成 $APP_DIR/.env（请编辑填入重置后的 OIDC_CLIENT_SECRET 与正式 OIDC_REDIRECT_URI）"
fi
chmod 600 "$APP_DIR/.env"

echo "[5/6] 数据库迁移与静态文件"
cd "$APP_DIR"
"$APP_DIR/venv/bin/python" manage.py migrate --noinput
"$APP_DIR/venv/bin/python" manage.py collectstatic --noinput

echo "[6/6] 配置并启动 systemd 服务（监听 $LISTEN_HOST:$LISTEN_PORT）"
cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<UNIT
[Unit]
Description=Math Workbench Django (OIDC + Study Sync)
After=network.target

[Service]
Type=simple
WorkingDirectory=${APP_DIR}
EnvironmentFile=${APP_DIR}/.env
ExecStart=${APP_DIR}/venv/bin/gunicorn mwserver.wsgi:application --bind ${LISTEN_HOST}:${LISTEN_PORT} --workers 2 --timeout 30
Restart=always
RestartSec=3
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=${APP_DIR}

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable "$SERVICE_NAME"
systemctl restart "$SERVICE_NAME"
sleep 2
curl -fsS "http://${LISTEN_HOST}:${LISTEN_PORT}/healthz"
echo
echo "完成！请在 Nginx 中启用 /auth/ 与 /api/sync/ 反代到 127.0.0.1:${LISTEN_PORT}（参考 nginx-django.conf）。"
echo "若首次安装，请访问 https://你的域名/django-admin/ 前先创建管理员：cd $APP_DIR && sudo venv/bin/python manage.py createsuperuser"

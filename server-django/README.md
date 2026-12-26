# 高数工作台 Django 后端（登录 + 存数据）

按「HTML+CSS+JS 三件套 → 前端框架（React 同生态 Preact）→ 后端 Django」微分重构路线实现的 Python 后端，用来替换早先的零依赖 Node `oidc-server.mjs`。

## 功能
- **OIDC 登录**（`/auth/login`、`/auth/callback`、`/auth/me`、`/auth/logout`、`/healthz`）：
  - Authorization Code + `state` 一次性防重放 + `nonce` + PKCE(S256)；
  - Token 端点使用 **`application/x-www-form-urlencoded`**（适配线上 `accountapi.emoera.com/api/oidc/token`）；
  - RS256 签名验证（拒绝 `alg=none`/`HS256`），JWKS 缓存 + 未知 `kid` 自动重拉，校验 `iss/aud/exp/iat/nonce` 以及 `UserInfo.sub == ID Token.sub`；
  - Session Cookie `HttpOnly`、`SameSite=Lax`；`/auth/me` 额外下发 `csrfToken` 供云同步请求使用。
- **云端备份存数据**（`/api/sync/`）：
  - `GET /status`：登录状态与最新版本号（未登录返回 401 且带 `backend: "django"`，供前端识别后端能力）；
  - `PUT /state`：上传备份（**强制 CSRF `X-CSRFToken`**、12MB 上限、按 `owner_sub` 隔离、自动递增 `revision`、仅保留最近 **10** 版）；
  - `GET /state[?revision=N]`：拉取最新或指定历史版本；`GET /history`：最近 10 版摘要；
  - Django 管理后台 `django-admin/`（快照只读审计，防误改）。
- 前端契约与已有 `oidc.ts` 完全一致；在 GitHub Pages 等纯静态环境没有 `/api/sync` 时，前端自动隐藏云端按钮、登录按钮静默提示「未检测到登录服务」，不影响学习。

## 本地开发运行（Python ≥ 3.10）
```bash
cd server-django
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
OIDC_CLIENT_SECRET='你的新密钥' OIDC_REDIRECT_URI='http://localhost:8081/auth/callback' \
  python manage.py runserver 127.0.0.1:8081
# 另开终端自检：全部离线 mock，不访问外网 IdP
python manage.py test -v 2
```
本地跑起来后，前端构建时默认同源（或 `VITE_OIDC_BASE=http://localhost:8081 pnpm run build:web`）即可完整使用登录与云备份。

## 服务器一键部署（Ubuntu/Debian + Nginx）
1. 在通行证后台把回调地址登记为 `http(s)://你的域名或IP/auth/callback`。
2. 上传 `server-django/` 到服务器，编辑 `.env.example` 说明后执行：
   ```bash
   sudo bash deploy-django.sh
   sudo nano /opt/math-workbench-django/.env   # 填 OIDC_CLIENT_SECRET、OIDC_REDIRECT_URI、DJANGO_ALLOWED_HOSTS、CSRF_TRUSTED_ORIGINS
   sudo systemctl restart math-workbench-django
   ```
3. 把 `nginx-django.conf` 中的三个 `location` 合并进站点 server 块（替换旧的 `proxy_pass http://127.0.0.1:8081` 的 `/auth/`），然后 `sudo nginx -t && sudo systemctl reload nginx`。
4. 创建后台管理员：`cd /opt/math-workbench-django && sudo venv/bin/python manage.py createsuperuser`，访问 `http(s)://你的域名/django-admin/`。
5. 若启用 HTTPS（推荐 Let's Encrypt），把 `DJANGO_SECURE_COOKIES=1` 写进 `.env`，`OIDC_REDIRECT_URI` 与 `CSRF_TRUSTED_ORIGINS` 同步改为 `https://...` 并重启服务。

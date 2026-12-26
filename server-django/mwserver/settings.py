"""高数工作台 Django 后端配置：环境变量驱动，默认 SQLite 即可运行。"""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# 简易 .env 读取（仅填充尚未存在的环境变量；生产用 systemd EnvironmentFile 时不会重复覆盖）
_env_file = BASE_DIR / '.env'
if _env_file.exists():
    for _line in _env_file.read_text(encoding='utf-8').splitlines():
        _line = _line.strip()
        if _line and not _line.startswith('#') and '=' in _line:
            _k, _v = _line.split('=', 1)
            os.environ.setdefault(_k.strip(), _v.strip().strip('"\''))


def _bool(name: str, default: bool) -> bool:
    v = os.environ.get(name)
    if v is None:
        return default
    return v.strip().lower() in ('1', 'true', 'yes', 'on')


SECRET_KEY = os.environ.get('DJANGO_SECRET_KEY', 'dev-only-insecure-secret-change-me')
DEBUG = _bool('DJANGO_DEBUG', False)
ALLOWED_HOSTS = [h.strip() for h in os.environ.get('DJANGO_ALLOWED_HOSTS', '*').split(',') if h.strip()]
_csrf_origins = [h.strip() for h in os.environ.get('CSRF_TRUSTED_ORIGINS', '').split(',') if h.strip()]
CSRF_TRUSTED_ORIGINS = _csrf_origins

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'oidc_auth',
    'sync',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'mwserver.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'mwserver.wsgi.application'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': os.environ.get('DJANGO_DB_PATH', str(BASE_DIR / 'db.sqlite3')),
    }
}

LANGUAGE_CODE = 'zh-hans'
TIME_ZONE = 'Asia/Shanghai'
USE_I18N = True
USE_TZ = True

STATIC_URL = '/django-static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

DATA_UPLOAD_MAX_MEMORY_SIZE = 14 * 1024 * 1024  # 14MB，单份备份应用层再限 12MB

SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'Lax'
CSRF_COOKIE_SAMESITE = 'Lax'
CSRF_COOKIE_HTTPONLY = False
SESSION_COOKIE_SECURE = _bool('DJANGO_SECURE_COOKIES', False)
CSRF_COOKIE_SECURE = _bool('DJANGO_SECURE_COOKIES', False)
# 反向代理后根据 X-Forwarded-Proto 识别 HTTPS（用于 CSRF referer 与 Secure Cookie）
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
X_FRAME_OPTIONS = 'DENY'

MW_OIDC = {
    'CLIENT_ID': os.environ.get('OIDC_CLIENT_ID', 'auto-1su2acchc3zg'),
    'CLIENT_SECRET': os.environ.get('OIDC_CLIENT_SECRET', ''),
    'REDIRECT_URI': os.environ.get('OIDC_REDIRECT_URI', 'http://localhost:8081/auth/callback'),
    'APP_ORIGIN': os.environ.get('OIDC_APP_ORIGIN', '/'),
    'DISCOVERY_URL': os.environ.get('OIDC_DISCOVERY_URL', 'https://accountapi.emoera.com/api/.well-known/openid-configuration'),
    'USE_PKCE': _bool('OIDC_USE_PKCE', True),
    # 允许逗号分隔多个 issuer；留空则自动取 Discovery 的 issuer 与两个常见 E时代 域名 issuer
    'ALLOWED_ISS': [s.strip() for s in os.environ.get('OIDC_ALLOWED_ISS', '').split(',') if s.strip()],
}

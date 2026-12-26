import secrets
import urllib.parse

from django.http import HttpResponseBadRequest, HttpResponseRedirect, JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods

from . import oidc

SESSION_KEY = 'mw_user'
TX_KEY = 'mw_oidc_tx'  # {state, nonce, verifier, next}


def _safe_next(raw: str | None) -> str:
    """防开放重定向：只允许相对路径 '/'（非 '//'）或同源/配置的 APP_ORIGIN。"""
    if raw and raw.startswith('/') and not raw.startswith('//'):
        return raw
    return '/'


@require_GET
def login_view(request):
    state = secrets.token_urlsafe(24)
    nonce = secrets.token_urlsafe(24)
    verifier, challenge = oidc.make_pkce()
    tx = {'state': state, 'nonce': nonce, 'verifier': verifier if oidc.cfg().get('USE_PKCE', True) else None,
          'next': _safe_next(request.GET.get('next'))}
    request.session[TX_KEY] = tx
    request.session.modified = True

    disc = oidc.get_discovery()
    params = {
        'response_type': 'code',
        'client_id': oidc.cfg()['CLIENT_ID'],
        'redirect_uri': oidc.cfg()['REDIRECT_URI'],
        'scope': 'openid profile email',
        'state': state,
        'nonce': nonce,
    }
    if oidc.cfg().get('USE_PKCE', True):
        params['code_challenge'] = challenge
        params['code_challenge_method'] = 'S256'
    sep = '&' if '?' in disc['authorization_endpoint'] else '?'
    return HttpResponseRedirect(f"{disc['authorization_endpoint']}{sep}{urllib.parse.urlencode(params)}")


@require_GET
def callback_view(request):
    if request.GET.get('error'):
        return HttpResponseBadRequest('登录授权被拒绝或取消（error=' + request.GET['error'] + '）。')
    code = request.GET.get('code')
    state = request.GET.get('state')
    tx = request.session.get(TX_KEY)
    if not code or not state or not tx or not secrets.compare_digest(str(state), str(tx.get('state', ''))):
        return HttpResponseBadRequest('登录状态校验失败（state 无效或已过期），请重新点击登录。')

    # 一次性消费，防止 state/code 重放
    request.session.pop(TX_KEY, None)
    request.session.modified = True
    expected_nonce = tx.get('nonce')
    verifier = tx.get('verifier')

    try:
        access_token, id_token = oidc.exchange_code(code, verifier)
        claims = oidc.verify_id_token(id_token, expected_nonce) if id_token else None
        info = oidc.fetch_userinfo(access_token) if access_token else {}
        if claims and info.get('sub') is not None and str(info.get('sub')) != str(claims.get('sub')):
            return HttpResponseBadRequest('身份信息不一致（UserInfo.sub ≠ ID Token.sub）。', status=400)
        base = claims or {}
        sub = str((info or {}).get('sub') or base.get('sub'))
        user = {
            'sub': sub,
            'name': (info or {}).get('name') or (info or {}).get('username') or base.get('name') or base.get('username'),
            'email': (info or {}).get('email') or base.get('email'),
            'picture': (info or {}).get('picture') or (info or {}).get('avatar') or base.get('picture'),
        }
        request.session[SESSION_KEY] = user
        request.session.modified = True
    except Exception as e:  # noqa: BLE001 - 对外只给通用错误，避免泄露内部细节
        return HttpResponseBadRequest('登录令牌交换或验签失败：' + str(e)[:120], status=400)

    app_origin = (oidc.cfg().get('APP_ORIGIN') or '/').strip()
    next_path = tx.get('next') or '/'
    if app_origin.startswith('http://') or app_origin.startswith('https://'):
        target = app_origin.rstrip('/') + next_path if next_path != '/' else app_origin
    else:
        target = next_path
    return HttpResponseRedirect(target)


@require_GET
def me_view(request):
    user = request.session.get(SESSION_KEY)
    if not user:
        get_token(request)  # 匿名页也下发 CSRF cookie，便于前端预取
        return JsonResponse({'authenticated': False}, status=401)
    return JsonResponse({'authenticated': True, 'user': user, 'csrfToken': get_token(request)})


@csrf_exempt
@require_http_methods(['POST'])
def logout_view(request):
    request.session.flush()
    return JsonResponse({'ok': True})


@require_GET
def healthz(request):
    return JsonResponse({'ok': True, 'backend': 'django'})

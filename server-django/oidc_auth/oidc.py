"""E时代通行证 OIDC 协议层：Discovery、form Token、JWKS RS256 验签、UserInfo。
纯标准库 HTTP（urllib）+ cryptography 验签，模块级缓存 TTL；测试可 patch _http_get_json/_http_post_form。
"""
from __future__ import annotations

import base64
import hashlib
import json
import time
import urllib.parse
import urllib.request
from typing import Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from django.conf import settings

_DISCOVERY_CACHE: tuple[float, dict] | None = None
_JWKS_CACHE: tuple[float, dict] | None = None


def cfg() -> dict:
    return settings.MW_OIDC


def clear_caches() -> None:
    global _DISCOVERY_CACHE, _JWKS_CACHE
    _DISCOVERY_CACHE = None
    _JWKS_CACHE = None


def b64url_decode(s: str) -> bytes:
    s = s + '=' * ((4 - len(s) % 4) % 4)
    return base64.urlsafe_b64decode(s.encode('ascii'))


def b64url_encode(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode('ascii').rstrip('=')


def make_pkce() -> tuple[str, str]:
    verifier = b64url_encode(__import__('secrets').token_bytes(32))
    challenge = b64url_encode(hashlib.sha256(verifier.encode('ascii')).digest())
    return verifier, challenge


# ---- 可替换的底层 HTTP（测试 patch 这两个函数即可，不发真实网络请求） ----
def _http_get_json(url: str, headers: dict[str, str] | None = None) -> dict:
    req = urllib.request.Request(url, headers={'Accept': 'application/json', **(headers or {})}, method='GET')
    with urllib.request.urlopen(req, timeout=15) as resp:  # noqa: S310 - URL 来自受控 Discovery/配置
        raw = resp.read().decode('utf-8')
        return json.loads(raw)


def _http_post_form(url: str, data: dict[str, str]) -> dict:
    body = urllib.parse.urlencode(data).encode('utf-8')
    req = urllib.request.Request(
        url,
        data=body,
        headers={'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json'},
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=20) as resp:  # noqa: S310
        raw = resp.read().decode('utf-8')
        return json.loads(raw)


def get_discovery(force: bool = False) -> dict:
    global _DISCOVERY_CACHE
    now = time.time()
    if not force and _DISCOVERY_CACHE and now - _DISCOVERY_CACHE[0] < 600:
        return _DISCOVERY_CACHE[1]
    doc = _http_get_json(cfg()['DISCOVERY_URL'])
    _DISCOVERY_CACHE = (now, doc)
    return doc


def get_jwks(force: bool = False) -> dict:
    global _JWKS_CACHE
    now = time.time()
    if not force and _JWKS_CACHE and now - _JWKS_CACHE[0] < 3600:
        return _JWKS_CACHE[1]
    disc = get_discovery()
    url = disc.get('jwks_uri') or (disc.get('issuer', '').rstrip('/') + '/jwks')
    jwks = _http_get_json(url)
    _JWKS_CACHE = (now, jwks)
    return jwks


def allowed_issuers() -> list[str]:
    iss = list(cfg().get('ALLOWED_ISS') or [])
    if not iss:
        disc_iss = get_discovery().get('issuer')
        if disc_iss:
            iss.append(disc_iss)
        for extra in ('https://accountapi.emoera.com/api', 'https://account.emoera.com/api'):
            if extra not in iss:
                iss.append(extra)
    return iss


def verify_id_token(token: str, expected_nonce: str | None = None) -> dict[str, Any]:
    parts = token.split('.')
    if len(parts) != 3:
        raise ValueError('ID Token 不是合法 JWT')
    try:
        header = json.loads(b64url_decode(parts[0]))
        payload = json.loads(b64url_decode(parts[1]))
    except Exception as e:  # noqa: BLE001
        raise ValueError('JWT 头部或载荷解析失败') from e

    alg = header.get('alg')
    if alg != 'RS256':  # 拒绝 none / HS256 算法混淆攻击
        raise ValueError(f'不支持的签名算法: {alg!r}（只接受 RS256）')
    kid = header.get('kid')

    def _find_key(jwks: dict):
        keys = [k for k in jwks.get('keys', []) if k.get('kty') == 'RSA']
        if kid:
            for k in keys:
                if k.get('kid') == kid:
                    return k
            return None
        return keys[0] if len(keys) == 1 else None

    jwk = _find_key(get_jwks())
    if jwk is None:
        jwk = _find_key(get_jwks(force=True))  # 未知 kid：强制重拉 JWKS 一次（支持密钥轮换）
    if jwk is None:
        raise ValueError('JWKS 中找不到匹配的签名密钥 (kid)')

    n = int.from_bytes(b64url_decode(jwk['n']), 'big')
    e = int.from_bytes(b64url_decode(jwk['e']), 'big')
    pub = rsa.RSAPublicNumbers(e, n).public_key()
    signing_input = f'{parts[0]}.{parts[1]}'.encode('ascii')
    try:
        pub.verify(b64url_decode(parts[2]), signing_input, padding.PKCS1v15(), hashes.SHA256())
    except InvalidSignature as err:
        raise ValueError('ID Token RS256 签名验证失败') from err

    now = time.time()
    exp = payload.get('exp')
    if not isinstance(exp, (int, float)) or now >= exp + 60:
        raise ValueError('ID Token 已过期或缺少 exp')
    iat = payload.get('iat')
    if isinstance(iat, (int, float)) and iat > now + 60:
        raise ValueError('ID Token iat 时间在未来')
    aud = payload.get('aud')
    aud_ok = (aud == cfg()['CLIENT_ID']) if isinstance(aud, str) else (isinstance(aud, list) and cfg()['CLIENT_ID'] in aud)
    if not aud_ok:
        raise ValueError('ID Token aud 与当前客户端不匹配')
    if payload.get('iss') not in allowed_issuers():
        raise ValueError(f"ID Token iss 不受信任: {payload.get('iss')!r}")
    if expected_nonce is not None and payload.get('nonce') != expected_nonce:
        raise ValueError('ID Token nonce 不匹配')
    if not payload.get('sub'):
        raise ValueError('ID Token 缺少 sub')
    return payload


def exchange_code(code: str, code_verifier: str | None) -> tuple[str | None, str | None]:
    disc = get_discovery()
    data = {
        'grant_type': 'authorization_code',
        'client_id': cfg()['CLIENT_ID'],
        'client_secret': cfg()['CLIENT_SECRET'],
        'code': code,
        'redirect_uri': cfg()['REDIRECT_URI'],
    }
    if code_verifier:
        data['code_verifier'] = code_verifier
    # 线上实测 token 端点只接受 application/x-www-form-urlencoded，JSON 会 500
    resp = _http_post_form(disc['token_endpoint'], data)
    inner = resp.get('data') if isinstance(resp.get('data'), dict) else resp
    access = inner.get('accessToken') or inner.get('access_token')
    id_token = inner.get('idToken') or inner.get('id_token')
    if not access and not id_token:
        raise ValueError('Token 端点响应缺少 accessToken / idToken')
    return access, id_token


def fetch_userinfo(access_token: str) -> dict[str, Any]:
    disc = get_discovery()
    url = disc.get('userinfo_endpoint') or 'https://accountapi.emoera.com/api/oidc/userinfo'
    return _http_get_json(url, headers={'Authorization': f'Bearer {access_token}'})

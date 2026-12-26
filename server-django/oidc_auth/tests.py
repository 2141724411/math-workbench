import base64
import json
import time
import unittest.mock as mock
import urllib.parse

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from django.test import Client, TestCase, override_settings

from . import oidc
from .oidc import b64url_encode

REAL_POST_FORM = oidc._http_post_form  # 在 mock 之前保留原函数引用

ISS = 'https://accountapi.emoera.com/api'
DISCOVERY = {
    'issuer': ISS,
    'authorization_endpoint': 'https://account.emoera.com/api/oauth2/authorize',
    'token_endpoint': ISS + '/oidc/token',
    'userinfo_endpoint': ISS + '/oidc/userinfo',
    'jwks_uri': ISS + '/jwks',
}


def _jwk_for(key, kid):
    nums = key.public_key().public_numbers()
    n_bytes = nums.n.to_bytes((nums.n.bit_length() + 7) // 8, 'big')
    e_bytes = nums.e.to_bytes((nums.e.bit_length() + 7) // 8, 'big')
    return {'kty': 'RSA', 'kid': kid, 'use': 'sig', 'alg': 'RS256', 'n': b64url_encode(n_bytes), 'e': b64url_encode(e_bytes)}


class FakeIdP:
    def __init__(self):
        self.key1 = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        self.key2 = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        self.jwks_extra_keys = False
        self.jwks_hits = 0
        self.posts = []
        self.token_overrides = {}
        self.raw_token = None
        self.userinfo = {'sub': '123', 'name': '文森特', 'email': 'v@example.com', 'picture': None}
        self.expected_nonce = None

    def make_token(self, nonce=None, sub='123', aud='test-client', overrides=None, alg='RS256', tamper=False, kid='kid-1', signing_key=None):
        now = int(time.time())
        header = {'alg': alg, 'typ': 'JWT', 'kid': kid}
        payload = {'iss': ISS, 'sub': sub, 'aud': aud, 'iat': now, 'exp': now + 3600, 'nonce': nonce or self.expected_nonce or 'n'}
        if overrides:
            payload.update(overrides)
        h = b64url_encode(json.dumps(header).encode()).encode()
        p = b64url_encode(json.dumps(payload).encode()).encode()
        si = h + b'.' + p
        if alg == 'none':
            return (si + b'.').decode()
        key = signing_key or (self.key2 if kid == 'kid-2' else self.key1)
        sig = key.sign(si, padding.PKCS1v15(), hashes.SHA256())
        if tamper:
            p2 = b64url_encode(json.dumps({**payload, 'sub': sub + '-hacked'}).encode()).encode()
            return (h + b'.' + p2 + b'.' + b64url_encode(sig).encode()).decode()
        return (si + b'.' + b64url_encode(sig).encode()).decode()

    def fake_get(self, url, headers=None):
        if url == DISCOVERY['jwks_uri']:
            self.jwks_hits += 1
            keys = [_jwk_for(self.key1, 'kid-1')]
            if self.jwks_extra_keys or self.jwks_hits >= 2:
                keys.append(_jwk_for(self.key2, 'kid-2'))
            return {'keys': keys}
        if url == DISCOVERY['userinfo_endpoint']:
            assert headers and headers.get('Authorization', '').startswith('Bearer '), 'UserInfo 必须带 Bearer'
            return dict(self.userinfo)
        raise AssertionError('未预期的 GET: ' + url)

    def fake_post(self, url, data):
        assert url == DISCOVERY['token_endpoint']
        assert isinstance(data, dict) and 'grant_type' in data
        self.posts.append((url, dict(data)))
        tok = self.raw_token if self.token_overrides.get('use_raw') else self.make_token(nonce=data.get('_nonce_hint'))
        if self.raw_token is not None and not self.token_overrides.get('use_raw'):
            tok = self.raw_token
        return {'code': 200, 'data': {'accessToken': 'at-live-1', 'idToken': tok}}


OIDC_TEST_CONF = {
    'CLIENT_ID': 'test-client',
    'CLIENT_SECRET': 'test-secret',
    'REDIRECT_URI': 'http://testserver/auth/callback',
    'APP_ORIGIN': '/',
    'DISCOVERY_URL': 'https://test-discovery/.well-known/openid-configuration',
    'USE_PKCE': True,
    'ALLOWED_ISS': [],
}


@override_settings(MW_OIDC=OIDC_TEST_CONF)
class OidcFlowTests(TestCase):
    def setUp(self):
        oidc.clear_caches()
        self.idp = FakeIdP()
        # 先请求一次 login 以记录 session 中的真实 nonce，再据此签发 token
        p1 = mock.patch('oidc_auth.oidc._http_get_json', side_effect=self._get_router)
        p2 = mock.patch('oidc_auth.oidc._http_post_form', side_effect=self._post_router)
        p1.start()
        p2.start()
        self.addCleanup(p1.stop)
        self.addCleanup(p2.stop)
        self.addCleanup(oidc.clear_caches)
        self.client = Client()

    def _get_router(self, url, headers=None):
        if 'well-known' in url:
            return dict(DISCOVERY)
        return self.idp.fake_get(url, headers)

    def _post_router(self, url, data):
        # 从当前 session 里取不到 nonce（POST 服务端上下文无 request），所以用最新一次 login 的 nonce
        return self.idp.fake_post(url, data)

    def _login_start(self, next_param=None):
        url = '/auth/login' + (('?next=' + urllib.parse.quote(next_param)) if next_param else '')
        r = self.client.get(url)
        self.assertEqual(r.status_code, 302)
        loc = r['Location']
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(loc).query)
        tx = self.client.session['mw_oidc_tx']
        self.idp.expected_nonce = tx['nonce']
        # 用 session 的 nonce 签发下一次 token
        self.idp.raw_token = self.idp.make_token(nonce=tx['nonce'])
        return loc, q, tx

    def _callback_url(self, state, code='code-abc'):
        return f'/auth/callback?code={code}&state={urllib.parse.quote(state)}'

    def test_01_login_redirect_has_pkce_state_nonce(self):
        loc, q, tx = self._login_start()
        self.assertTrue(loc.startswith('https://account.emoera.com/api/oauth2/authorize?'))
        self.assertEqual(q['response_type'], ['code'])
        self.assertEqual(q['client_id'], ['test-client'])
        self.assertEqual(q['code_challenge_method'], ['S256'])
        self.assertTrue(len(q['code_challenge'][0]) >= 40)
        self.assertEqual(q['state'][0], tx['state'])

    def test_02_callback_without_session_400(self):
        r = self.client.get('/auth/callback?code=abc&state=whatever')
        self.assertEqual(r.status_code, 400)

    def test_03_wrong_state_rejected(self):
        self._login_start()
        r = self.client.get(self._callback_url('wrong-state'))
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.idp.posts, [])

    def test_04_state_replay_rejected(self):
        _, q, _ = self._login_start()
        st = q['state'][0]
        self.assertEqual(self.client.get(self._callback_url(st)).status_code, 302)
        self.assertEqual(self.client.get(self._callback_url(st)).status_code, 400)

    def test_05_full_login_me_logout_and_pkce_verifier_sent(self):
        _, q, tx = self._login_start()
        r = self.client.get(self._callback_url(q['state'][0]))
        self.assertEqual(r.status_code, 302)
        me = self.client.get('/auth/me')
        self.assertEqual(me.status_code, 200)
        body = me.json()
        self.assertTrue(body['authenticated'])
        self.assertEqual(body['user']['sub'], '123')
        self.assertEqual(body['user']['name'], '文森特')
        self.assertIn('csrfToken', body)
        # Token 交换带上了 PKCE code_verifier 且 client_secret 不泄露给前端
        self.assertEqual(self.idp.posts[0][1].get('code_verifier'), tx['verifier'])
        out = self.client.post('/auth/logout')
        self.assertEqual(out.status_code, 200)
        self.assertEqual(self.client.get('/auth/me').status_code, 401)

    def test_06_alg_none_rejected(self):
        _, q, _ = self._login_start()
        self.idp.raw_token = self.idp.make_token(nonce=self.idp.expected_nonce, alg='none')
        self.assertEqual(self.client.get(self._callback_url(q['state'][0])).status_code, 400)
        self.assertEqual(self.client.get('/auth/me').status_code, 401)

    def test_07_hs256_rejected(self):
        _, q, _ = self._login_start()
        self.idp.raw_token = self.idp.make_token(nonce=self.idp.expected_nonce, alg='HS256')
        self.assertEqual(self.client.get(self._callback_url(q['state'][0])).status_code, 400)

    def test_08_tampered_signature_rejected(self):
        _, q, _ = self._login_start()
        self.idp.raw_token = self.idp.make_token(nonce=self.idp.expected_nonce, tamper=True)
        self.assertEqual(self.client.get(self._callback_url(q['state'][0])).status_code, 400)

    def test_09_wrong_aud_rejected(self):
        _, q, _ = self._login_start()
        self.idp.raw_token = self.idp.make_token(nonce=self.idp.expected_nonce, aud='someone-else')
        self.assertEqual(self.client.get(self._callback_url(q['state'][0])).status_code, 400)

    def test_10_wrong_nonce_rejected(self):
        _, q, _ = self._login_start()
        self.idp.raw_token = self.idp.make_token(nonce='evil-nonce')
        self.assertEqual(self.client.get(self._callback_url(q['state'][0])).status_code, 400)

    def test_11_expired_rejected(self):
        _, q, _ = self._login_start()
        self.idp.raw_token = self.idp.make_token(nonce=self.idp.expected_nonce, overrides={'exp': int(time.time()) - 600})
        self.assertEqual(self.client.get(self._callback_url(q['state'][0])).status_code, 400)

    def test_12_userinfo_sub_mismatch_rejected(self):
        _, q, _ = self._login_start()
        self.idp.userinfo = {'sub': '999', 'name': '别人'}
        self.assertEqual(self.client.get(self._callback_url(q['state'][0])).status_code, 400)

    def test_13_unknown_kid_triggers_jwks_refetch(self):
        _, q, _ = self._login_start()
        self.idp.raw_token = self.idp.make_token(nonce=self.idp.expected_nonce, kid='kid-2')
        before_hits = self.idp.jwks_hits
        r = self.client.get(self._callback_url(q['state'][0]))
        self.assertEqual(r.status_code, 302, 'JWKS 未知 kid 重拉后应能验签通过')
        self.assertGreaterEqual(self.idp.jwks_hits, 2)

    def test_14_real_post_form_encodes_x_www_form_urlencoded(self):
        fake_resp = mock.MagicMock()
        fake_resp.read.return_value = b'{"accessToken":"a","idToken":"b"}'
        fake_resp.__enter__.return_value = fake_resp
        with mock.patch('urllib.request.urlopen', return_value=fake_resp) as m_open:
            out = REAL_POST_FORM('https://example.test/token', {'grant_type': 'authorization_code', 'code': 'abc'})
        self.assertEqual(out['accessToken'], 'a')
        req = m_open.call_args[0][0]
        self.assertIn('application/x-www-form-urlencoded', req.get_header('Content-type'))
        self.assertEqual(req.data, b'grant_type=authorization_code&code=abc')

    def test_15_open_redirect_next_blocked(self):
        self._login_start('//evil.example.com')
        st = self.client.session['mw_oidc_tx']['state']
        r = self.client.get(self._callback_url(st))
        self.assertEqual(r.status_code, 302)
        self.assertEqual(r['Location'], '/')

    def test_16_healthz(self):
        r = self.client.get('/healthz')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json(), {'ok': True, 'backend': 'django'})

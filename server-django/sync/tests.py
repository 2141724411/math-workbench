import json

from django.test import Client, TestCase

from .models import StudySnapshot


def _login_session(client, sub):
    s = client.session
    s['mw_user'] = {'sub': sub, 'name': sub, 'email': None, 'picture': None}
    s.save()


class SyncApiTests(TestCase):
    def setUp(self):
        self.c = Client(enforce_csrf_checks=True)

    def _csrf(self, client):
        r = client.get('/auth/me')
        assert r.status_code == 200
        return r.json()['csrfToken']

    def test_unauthenticated_rejected(self):
        # 未带 CSRF token 时先被 CSRF 中间件拦截为 403
        self.assertEqual(self.c.put('/api/sync/state', data='{}', content_type='application/json').status_code, 403)
        # 带上合法 CSRF token 后，未登录用户进入视图返回 401
        r_me = self.c.get('/auth/me')
        csrf_val = r_me.cookies['csrftoken'].value
        self.assertEqual(self.c.put('/api/sync/state', data='{}', content_type='application/json', HTTP_X_CSRFTOKEN=csrf_val).status_code, 401)
        self.assertEqual(self.c.get('/api/sync/state').status_code, 401)
        r = self.c.get('/api/sync/status')
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.json()['backend'], 'django')
        self.assertFalse(r.json()['loggedIn'])

    def test_csrf_enforced_on_write(self):
        _login_session(self.c, 'u1')
        self._csrf(self.c)  # 种下 csrftoken cookie，但故意不带 X-CSRFToken 头
        r = self.c.put('/api/sync/state', data=json.dumps({'a': 1}), content_type='application/json')
        self.assertEqual(r.status_code, 403)

    def test_roundtrip_revisions_and_csrf_ok(self):
        _login_session(self.c, 'u1')
        tok = self._csrf(self.c)
        env = {'format': 'mw-backup-envelope', 'data': {'wrong': [1, 2]}}
        r1 = self.c.put('/api/sync/state', data=json.dumps(env), content_type='application/json', HTTP_X_CSRFTOKEN=tok)
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.json()['revision'], 1)
        r2 = self.c.put('/api/sync/state', data=json.dumps({'wrong': [3]}), content_type='application/json', HTTP_X_CSRFTOKEN=tok)
        self.assertEqual(r2.json()['revision'], 2)
        latest = self.c.get('/api/sync/state').json()
        self.assertEqual(latest['revision'], 2)
        self.assertEqual(latest['data'], {'wrong': [3]})
        rev1 = self.c.get('/api/sync/state?revision=1').json()
        self.assertEqual(rev1['data'], {'wrong': [1, 2]})
        st = self.c.get('/api/sync/status').json()
        self.assertEqual((st['latestRevision'], st['count'], st['loggedIn']), (2, 2, True))

    def test_user_isolation(self):
        _login_session(self.c, 'alice')
        tok = self._csrf(self.c)
        self.c.put('/api/sync/state', data=json.dumps({'secret': 'alice-only'}), content_type='application/json', HTTP_X_CSRFTOKEN=tok)
        cb = Client(enforce_csrf_checks=True)
        _login_session(cb, 'bob')
        r = cb.get('/api/sync/state')
        self.assertEqual(r.status_code, 404)
        self.assertEqual(r.json()['error'], 'NO_SNAPSHOT')
        self.assertEqual(StudySnapshot.objects.filter(owner_sub='bob').count(), 0)

    def test_keep_latest_10_and_history(self):
        _login_session(self.c, 'u9')
        tok = self._csrf(self.c)
        for i in range(12):
            r = self.c.put('/api/sync/state', data=json.dumps({'i': i}), content_type='application/json', HTTP_X_CSRFTOKEN=tok)
            self.assertEqual(r.status_code, 200)
        st = self.c.get('/api/sync/status').json()
        self.assertEqual((st['count'], st['latestRevision']), (10, 12))
        hist = self.c.get('/api/sync/history').json()['items']
        self.assertEqual(len(hist), 10)
        self.assertEqual(hist[0]['revision'], 12)

    def test_invalid_payload_400(self):
        _login_session(self.c, 'u2')
        tok = self._csrf(self.c)
        self.assertEqual(self.c.put('/api/sync/state', data='[1,2,3]', content_type='application/json', HTTP_X_CSRFTOKEN=tok).status_code, 400)
        self.assertEqual(self.c.put('/api/sync/state', data='not-json', content_type='application/json', HTTP_X_CSRFTOKEN=tok).status_code, 400)

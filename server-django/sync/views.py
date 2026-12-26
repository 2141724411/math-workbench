import json

from django.core.exceptions import RequestDataTooBig
from django.db import transaction
from django.db.models import Max
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods

from .envelope import unwrap_envelope
from .models import StudySnapshot

KEEP_REVISIONS = 10
SESSION_KEY = 'mw_user'


def _sub(request):
    user = request.session.get(SESSION_KEY)
    if user and user.get('sub'):
        return str(user['sub'])
    return None


@require_http_methods(['GET'])
def status_view(request):
    sub = _sub(request)
    if not sub:
        return JsonResponse({'ok': False, 'loggedIn': False, 'backend': 'django'}, status=401)
    qs = StudySnapshot.objects.filter(owner_sub=sub)
    latest = qs.aggregate(m=Max('revision'))['m']
    return JsonResponse({'ok': True, 'loggedIn': True, 'backend': 'django', 'latestRevision': latest, 'count': qs.count()})


def _state_get(request):
    sub = _sub(request)
    if not sub:
        return JsonResponse({'ok': False, 'loggedIn': False, 'backend': 'django', 'error': 'AUTH_REQUIRED'}, status=401)
    rev_raw = request.GET.get('revision')
    qs = StudySnapshot.objects.filter(owner_sub=sub)
    snap = qs.filter(revision=rev_raw).first() if rev_raw and rev_raw.isdigit() else qs.first()
    if snap is None:
        return JsonResponse({'ok': False, 'error': 'NO_SNAPSHOT'}, status=404)
    return JsonResponse({'ok': True, 'revision': snap.revision, 'updatedAt': snap.created_at.isoformat(), 'data': snap.payload})


def _state_write(request):
    # 注意：不加 csrf_exempt —— 写入接口强制走 Django CSRF 校验（X-CSRFToken 请求头）
    sub = _sub(request)
    if not sub:
        return JsonResponse({'ok': False, 'error': 'AUTH_REQUIRED'}, status=401)
    try:
        body = json.loads(request.body.decode('utf-8'))
    except (RequestDataTooBig, ValueError, UnicodeDecodeError):
        return JsonResponse({'ok': False, 'error': 'INVALID_JSON'}, status=400)
    try:
        inner = unwrap_envelope(body)
    except ValueError as e:
        return JsonResponse({'ok': False, 'error': str(e)}, status=400)

    with transaction.atomic():
        cur_max = StudySnapshot.objects.filter(owner_sub=sub).aggregate(m=Max('revision'))['m'] or 0
        rev = cur_max + 1
        snap = StudySnapshot.objects.create(owner_sub=sub, revision=rev, payload=inner)
        # 只保留最近 10 个版本，防无限膨胀
        keep_ids = list(StudySnapshot.objects.filter(owner_sub=sub).order_by('-revision').values_list('id', flat=True)[:KEEP_REVISIONS])
        StudySnapshot.objects.filter(owner_sub=sub).exclude(id__in=keep_ids).delete()
    return JsonResponse({'ok': True, 'revision': snap.revision, 'savedCount': len(keep_ids)})


@require_http_methods(['GET'])
def history_view(request):
    sub = _sub(request)
    if not sub:
        return JsonResponse({'ok': False, 'error': 'AUTH_REQUIRED'}, status=401)
    items = [{'revision': s.revision, 'createdAt': s.created_at.isoformat()} for s in StudySnapshot.objects.filter(owner_sub=sub)[:KEEP_REVISIONS]]
    return JsonResponse({'ok': True, 'items': items})


@require_http_methods(['GET', 'PUT'])
def state_dispatch(request):
    return _state_get(request) if request.method == 'GET' else _state_write(request)

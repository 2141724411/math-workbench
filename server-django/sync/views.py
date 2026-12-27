import json

from django.core.exceptions import RequestDataTooBig
from django.db import transaction
from django.db.models import Max
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods

from .envelope import unwrap_envelope
from .models import ActivityLog, AttemptEvent, HintEvent, StudySnapshot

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


# ================= V5 学习事件同步（与热铁盒云函数同契约） =================

def _err(code, message, status):
    return JsonResponse({'ok': False, 'error': {'code': code, 'message': message}}, status=status)


@require_http_methods(['GET', 'POST'])
def events_view(request):
    sub = _sub(request)
    if not sub:
        return _err('AUTH_REQUIRED', '请先登录', 401)
    if request.method == 'GET':
        limit = min(500, max(1, int(request.GET.get('limit', '200') or 200)))
        attempts = list(AttemptEvent.objects.filter(owner_sub=sub).order_by('-occurred_at').values()[:limit])
        hints = list(HintEvent.objects.filter(owner_sub=sub).order_by('-occurred_at').values()[:limit])
        acts = list(ActivityLog.objects.filter(owner_sub=sub).order_by('-day').values()[:limit])
        for a in attempts: a['occurred_at'] = a['occurred_at'].isoformat()
        for h in hints: h['occurred_at'] = h['occurred_at'].isoformat()
        for x in acts: x['day'] = x['day'].isoformat()
        return JsonResponse({'ok': True, 'data': {'attempt': attempts, 'hint': hints, 'activity': acts}})
    try:
        body = json.loads(request.body.decode('utf-8'))
    except (RequestDataTooBig, ValueError, UnicodeDecodeError):
        return _err('VALIDATION_FAILED', '请求体不是 JSON', 422)
    items = body.get('items') if isinstance(body, dict) else None
    if not isinstance(items, list):
        return _err('VALIDATION_FAILED', '缺少 items 数组', 422)
    if len(items) > 50:
        return _err('VALIDATION_FAILED', '一次最多 50 条', 422)
    results = []
    for it in items:
        if not isinstance(it, dict):
            results.append({'ok': False, 'message': '条目不是对象'}); continue
        kind = it.get('kind'); p = it.get('payload') or {}
        eid = str(p.get('clientEventId') or '')
        if kind != 'activity' and (not eid or len(eid) > 64):
            results.append({'ok': False, 'message': 'clientEventId 不合法'}); continue
        try:
            occ = p.get('occurredAt')
            from django.utils.dateparse import parse_datetime
            occ_dt = parse_datetime(occ) if occ else None
        except Exception:
            occ_dt = None
        if kind == 'attempt':
            if not isinstance(p.get('isCorrect'), bool) or not p.get('questionId'):
                results.append({'ok': False, 'message': 'attempt 缺少必填字段'}); continue
            from django.utils import timezone
            obj, created = AttemptEvent.objects.get_or_create(owner_sub=sub, client_event_id=eid, defaults=dict(
                question_id=str(p.get('questionId'))[:64], kp=str(p.get('kp') or '')[:128], subject=str(p.get('subject') or '')[:16],
                mode=str(p.get('mode') or 'bank')[:16], is_correct=p['isCorrect'],
                elapsed_ms=p.get('elapsedMs') if isinstance(p.get('elapsedMs'), int) else None,
                hint_level=int(p.get('hintLevel') or 0) if isinstance(p.get('hintLevel'), int) else 0,
                occurred_at=occ_dt or timezone.now()))
            results.append({'ok': True, 'deduplicated': not created})
        elif kind == 'hint':
            lv = p.get('level')
            if not (isinstance(lv, int) and 1 <= lv <= 3):
                results.append({'ok': False, 'message': 'hint.level 必须是 1–3'}); continue
            from django.utils import timezone
            _, created = HintEvent.objects.get_or_create(owner_sub=sub, client_event_id=eid, defaults=dict(
                question_id=str(p.get('questionId'))[:64], level=lv, occurred_at=occ_dt or timezone.now()))
            results.append({'ok': True, 'deduplicated': not created})
        elif kind == 'activity':
            sec = p.get('seconds')
            if not isinstance(sec, (int, float)) or sec < 0 or sec > 300:
                results.append({'ok': False, 'message': 'activity.seconds 超出范围'}); continue
            from datetime import date
            try:
                day = date.fromisoformat(str(p.get('day')))
            except ValueError:
                results.append({'ok': False, 'message': 'day 格式应为 YYYY-MM-DD'}); continue
            # 时长心跳天然可合并，同日重复只算一次即可（避免客户端重试重复计时）
            existing = ActivityLog.objects.filter(owner_sub=sub, day=day, seconds=int(sec)).exists()
            if not existing:
                ActivityLog.objects.create(owner_sub=sub, day=day, seconds=int(sec))
            results.append({'ok': True, 'deduplicated': existing})
        else:
            results.append({'ok': False, 'message': '未知事件类型'})
    return JsonResponse({'ok': True, 'data': {'results': results}})

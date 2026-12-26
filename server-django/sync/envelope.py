import json

ENVELOPE_FORMAT = 'mw-backup-envelope'
MAX_BYTES = 12 * 1024 * 1024


def unwrap_envelope(payload, max_bytes=MAX_BYTES):
    if not isinstance(payload, dict):
        raise ValueError('备份内容必须是 JSON 对象')
    inner = payload.get('data') if payload.get('format') == ENVELOPE_FORMAT else payload
    if not isinstance(inner, dict):
        raise ValueError('信封内缺少有效备份对象')
    if len(json.dumps(inner, ensure_ascii=False).encode('utf-8')) > max_bytes:
        raise ValueError('备份体积超过 12MB 上限')
    return inner

# V5.0 接口文档（REST / 项目既有风格）

统一响应：成功 `{"ok":true,"data":...,"meta":{...}}`；失败 `{"ok":false,"error":{"code":"...","message":"...","details":{...}}}`。
错误码：`AUTH_REQUIRED` `CSRF_INVALID` `VALIDATION_FAILED` `NOT_FOUND` `CONFLICT` `RATE_LIMITED` `PAYLOAD_TOO_LARGE` `INTERNAL`。
鉴权：Cookie 会话 `mw_sid`（HttpOnly, SameSite=Lax）；写操作带 `X-CSRFToken`（来自 `/auth/me`）。
URL 后缀：Django/反向代理无后缀；热铁盒云函数为 `.node.js`（前端构建时 `__OIDC_FILE_SUFFIX__` 注入）。

## 既有接口（未改）
| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/healthz` | 健康检查 |
| GET | `/auth/me` | 当前登录状态 + `csrfToken` |
| POST | `/auth/logout` | 退出 |
| GET | `/api/sync/status` | 云同步状态 |
| GET/PUT | `/api/sync/state` | 整包备份/恢复（保留兼容） |

## V5 新增：学习事件同步
| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/api/sync/events` | 需要 + CSRF | 批量上传 outbox（≤50 条/次）。`items: [{kind:'attempt'|'hint'|'activity', payload}]`。按 `clientEventId` 幂等去重；返回 `{results:[{ok,deduplicated?,message?}]}` |
| GET | `/api/sync/events?limit=200` | 需要 | 返回 `{data:{attempt:[],hint:[],activity:[]}}` |

### 事件字段
```jsonc
// attempt
{ "clientEventId":"uuid", "questionId":"la1-q01", "kp":"行列式", "kpIds":["linear.determinant"],
  "subject":"linear", "mode":"bank", "isCorrect":true, "elapsedMs":42000, "hintLevel":1,
  "occurredAt":"2026-12-27T07:10:03.000Z" }
// hint
{ "clientEventId":"uuid", "questionId":"la1-q01", "level":1, "occurredAt":"..." }
// activity（学习时长心跳，30 秒一次）
{ "day":"2026-12-27", "seconds":30, "ts":"..." }
```
校验：`hintLevel` 0–3；`hint.level` 1–3；`seconds` 0–300；单条事件 ≤2 KB；批量 ≤50 条；非法条目在 `results` 中返回 `ok:false`，不影响其它条目。
未登录：`401 {"ok":false,"error":{"code":"AUTH_REQUIRED","message":"请先登录"}}`；前端保留本地 outbox 并在登录后补传。

## 客户端降级
- 未登录/离线：所有作答、提示请求、时长心跳先写 IndexedDB（`mw_progress` 库：`attempts`/`outbox`/`dailyStats`），界面正常可用。
- 登录后自动 `POST /api/sync/events` 补传（退避重试 1.5s/3s/6s），设置页提供「立即同步学习记录」按钮。
- 服务端不可用：静默跳过，不影响答题。

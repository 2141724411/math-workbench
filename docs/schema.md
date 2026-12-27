# V5.0 数据表结构

## Django（`server-django/sync/models.py`，迁移 `0002_v5_events.py`）
### 新增表
- `AttemptEvent`：`owner_sub`、`client_event_id`（唯一约束 `uniq_attempt_client`）、`question_id`、`kp`、`subject`、`mode`、`is_correct`、`elapsed_ms`(BigInteger, null)、`hint_level`、`occurred_at`、`created_at`
- `HintEvent`：`owner_sub`、`client_event_id`（唯一）、`question_id`、`level`、`occurred_at`、`created_at`
- `ActivityLog`：`owner_sub`、`day`、`seconds`、`created_at`

### 保留
- `StudySnapshot(owner_sub, revision, payload, created_at)`：整包备份，未改。

## 热铁盒云函数（KV 库 `mw_study`，单值 ≤65535 字符）
| 数据 | 键 |
|---|---|
| attempt 事件日志 | `u:{sub}:ev:attempt`（JSON 数组，超 60KB 时截断为最近 50–200 条） |
| hint 事件日志 | `u:{sub}:ev:hint` |
| activity 事件日志 | `u:{sub}:ev:activity` |
| 幂等去重标记 | `u:{sub}:seen:{clientEventId}` |
| 既有整包备份 | 保持原样（`u:{sub}:...` 分片） |

## 客户端本地（IndexedDB `mw_progress` v1）
- `attempts`（keyPath `clientEventId`，索引 `byAt`/`byQid`）
- `outbox`（自增 `seq`，`kind`/`payload`/`createdAt`/`retries`）
- `dailyStats`（keyPath `day`：`seconds/attempts/correct/hints`）

旧库 `math-workbench-v4` 与 localStorage `v2_*`/`v4_state_backup` 结构未改。

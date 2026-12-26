// 原生 JavaScript（三件套）· 学习数据云备份信封格式与校验
export const ENVELOPE_FORMAT = 'mw-backup-envelope';
export const ENVELOPE_VERSION = 1;
export const DEFAULT_MAX_BYTES = 12 * 1024 * 1024;

export function buildEnvelope(backupData, appVersion = 'unknown') {
  if (!backupData || typeof backupData !== 'object' || Array.isArray(backupData)) {
    throw new Error('备份内容必须是对象');
  }
  return {
    format: ENVELOPE_FORMAT,
    envelopeVersion: ENVELOPE_VERSION,
    appVersion: String(appVersion),
    exportedAt: new Date().toISOString(),
    data: backupData,
  };
}

/**
 * 解开信封（兼容直接传裸备份对象），返回备份对象本身。
 * 校验：必须是普通对象（非数组/null），序列化后不超过 maxBytes。
 */
export function unwrapEnvelope(payload, maxBytes = DEFAULT_MAX_BYTES) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('备份数据格式无效（非对象）');
  }
  const inner = payload.format === ENVELOPE_FORMAT ? payload.data : payload;
  if (!inner || typeof inner !== 'object' || Array.isArray(inner)) {
    throw new Error('信封内缺少有效备份数据');
  }
  let bytes = 0;
  try { bytes = new TextEncoder().encode(JSON.stringify(inner)).length; }
  catch { throw new Error('备份数据不可序列化'); }
  if (bytes > maxBytes) throw new Error(`备份数据超过大小上限（${bytes} > ${maxBytes}）`);
  return inner;
}

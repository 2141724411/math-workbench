// 统一登录入口：区分「有 OIDC 后端」与「纯静态托管」，避免 GitHub Pages 上跳 /auth/login 404
import { store } from '../store';
import { OIDC_API_BASE } from './oidc';

export const RTH_HOME = 'https://math-developer.rth1.xyz/';

export function isStaticHost(): boolean {
  return store.oidcStatus === 'unavailable' && !OIDC_API_BASE;
}

export function handleLoginClick(): void {
  const status = store.oidcStatus;
  if (status === 'checking') { store.toast('正在确认登录服务…', 'info'); return; }
  if (status === 'authenticated') return;
  if (status === 'anonymous') { store.startOidcLogin(); return; }
  store.openModal({
    title: 'E时代通行证登录说明',
    render: (close) => (
      <div data-testid="static-login-notice">
        <p style="line-height:1.8;color:var(--tx-2);margin:0 0 18px">
          当前是纯静态网页版，未接入登录与云备份后端。离线刷题、本地记录和导出备份完全不受影响；
          需要使用 E时代通行证 登录与云端备份，请打开热铁盒版。
        </p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn primary" data-testid="open-rth-version" onClick={() => { close(); location.href = RTH_HOME; }}>打开热铁盒版（支持登录与云备份）</button>
          <button type="button" class="btn" onClick={close}>继续离线使用</button>
        </div>
        <button type="button" class="link-btn" style="margin-top:14px;font-size:12px" onClick={() => { close(); store.startOidcLogin(); }}>仍要尝试重新登录</button>
      </div>
    )
  });
}

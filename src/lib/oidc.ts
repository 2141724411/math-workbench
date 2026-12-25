// 因为热爱 · 所以数学 —— E时代通行证 OIDC 登录入口（可选功能）
//
// 设计原则：
//   - 纯前端，不持有 Client Secret；所有换取 Token / 验签都在后端 oidc-server 里完成；
//   - 后端完整实现见《E时代通行证 OIDC 接入文档》与独立的 oidc-server 部署包；
//   - 前端只做三件事：跳转 /auth/login、查询 /auth/me、调用 /auth/logout；
//   - 部署方式二选一：
//       1) 同源：Nginx 把 /auth/* 反向代理到 oidc-server，API_BASE 用默认值 '';
//       2) 跨域：后端开 CORS 后，把 API_BASE 改成 https://你的后端域名；
//   - 未配置登录服务时按钮不会报错，只是提示"未接入"。

export interface OidcUser {
  sub: string;
  name: string | null;
  email: string | null;
  picture: string | null;
}

export interface OidcState {
  status: 'idle' | 'checking' | 'authenticated' | 'anonymous' | 'unavailable';
  user: OidcUser | null;
  detail?: string;
}

// 同源部署时不填；跨域部署改成后端地址（末尾不要带 /）
export const OIDC_API_BASE = '';

const LOGIN_URL = `${OIDC_API_BASE}/auth/login`;
const ME_URL = `${OIDC_API_BASE}/auth/me`;
const LOGOUT_URL = `${OIDC_API_BASE}/auth/logout`;

export function loginUrl(): string {
  return LOGIN_URL;
}

export async function fetchMe(): Promise<OidcState> {
  try {
    const r = await fetch(ME_URL, { credentials: 'include', headers: { Accept: 'application/json' } });
    if (r.status === 401) return { status: 'anonymous', user: null };
    if (!r.ok) return { status: 'unavailable', user: null, detail: `HTTP ${r.status}` };
    const data = await r.json();
    if (data?.authenticated && data?.user) {
      return { status: 'authenticated', user: data.user as OidcUser };
    }
    return { status: 'anonymous', user: null };
  } catch (e: any) {
    // 后端没起 / 网络断了：静默降级，不影响本地学习功能
    return { status: 'unavailable', user: null, detail: String(e?.message || e) };
  }
}

export async function logout(): Promise<boolean> {
  try {
    const r = await fetch(LOGOUT_URL, { method: 'POST', credentials: 'include' });
    return r.ok || r.status === 204;
  } catch {
    return false;
  }
}

export function goLogin(): void {
  location.href = LOGIN_URL;
}

import createMathCore from './wasm/mathcore.js';
import { callWasmJson, type WasmFullModule } from './wasmBridge';
import type { Bundles } from '../types';

declare const __SINGLE_FILE__: boolean;

export class CoreError extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}

export interface CoreClient {
  readonly transport: string;
  call<T = any>(method: string, params?: Record<string, unknown>): Promise<T>;
  meta(): Promise<{ abiVersion: number; core: string; questionCount?: number; schemaVersion?: number }>;
}

function unwrapEnvelope<T>(raw: any): T {
  const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!obj || obj.ok !== true) throw new CoreError(obj?.error?.code || 'CORE_ERROR', obj?.error?.message || '内核调用失败');
  return obj.data as T;
}

class AndroidBridgeClient implements CoreClient {
  readonly transport = 'jni-libmathcore-so';
  constructor(private bridge: NonNullable<Window['MathCoreAndroid']>) {}
  async call<T = any>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const raw = this.bridge.dispatch(JSON.stringify({ method, params }));
    return unwrapEnvelope<T>(raw);
  }
  meta() { return this.call('meta'); }
}

class WasmRunner {
  private M: WasmFullModule | null = null;
  private handle = 0;
  async init() {
    const raw = await createMathCore();
    this.M = raw as WasmFullModule;
    this.handle = this.M._mc_create();
    if (!this.handle) throw new Error('WASM mc_create 返回空句柄');
    const abi = this.M._mc_abi_version();
    if (abi !== 40000) throw new Error(`WASM ABI 不匹配: ${abi}`);
  }
  call<T>(method: string, params: Record<string, unknown>): T {
    if (!this.M) throw new Error('WASM 尚未初始化');
    const raw = callWasmJson<string>(this.M, this.handle, { method, params });
    return unwrapEnvelope<T>(raw);
  }
}

class MainWasmClient implements CoreClient {
  constructor(private runner: WasmRunner, public transport: string) {}
  async call<T = any>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    return this.runner.call<T>(method, params);
  }
  meta() { return this.call('meta'); }
}

class WorkerWasmClient implements CoreClient {
  readonly transport = 'wasm-webworker';
  private seq = 1;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void; timer: any }>();
  constructor(private worker: Worker) {
    worker.onmessage = (ev: MessageEvent) => {
      const m = ev.data || {};
      const entry = this.pending.get(m.id);
      if (!entry) return;
      this.pending.delete(m.id);
      clearTimeout(entry.timer);
      if (!m.ok) entry.reject(new Error(m.error || 'Worker 调用失败'));
      else {
        try { entry.resolve(unwrapEnvelope(m.payload)); } catch (e: any) { entry.reject(e); }
      }
    };
  }
  call<T = any>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = this.seq++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('WASM Worker 调用超时')); }, 20000);
      this.pending.set(id, { resolve, reject, timer });
      this.worker.postMessage({ id, method, params });
    });
  }
  async meta() { return this.call('meta'); }
  terminate() { this.worker.terminate(); }
}

async function pingWorker(w: Worker, timeoutMs = 8000): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Worker 握手超时')), timeoutMs);
    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.abi === 40000) { clearTimeout(timer); w.removeEventListener('message', onMsg); resolve(); }
    };
    const onErr = (e: ErrorEvent) => { clearTimeout(timer); w.removeEventListener('message', onMsg); reject(new Error(e.message || 'Worker 加载失败')); };
    w.addEventListener('message', onMsg);
    w.addEventListener('error', onErr);
    w.postMessage({ type: 'ping', id: 0 });
  });
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label}超时（${ms / 1000} 秒）`)), ms))
  ]);
}

export async function createCoreClient(): Promise<CoreClient> {
  const native = typeof window !== 'undefined' ? window.MathCoreAndroid : undefined;
  if (native && typeof native.dispatch === 'function') {
    try {
      const c = new AndroidBridgeClient(native);
      const m = await c.meta();
      if (m.abiVersion === 40000) return c;
    } catch (e) { console.warn('原生 JNI 桥握手失败，回退 WASM', e); }
  }

  // 单文件离线 HTML 或 file:// 协议：直接使用内嵌 WASM factory，不依赖外部 Worker
  if (!__SINGLE_FILE__ && location.protocol !== 'file:') {
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      await pingWorker(worker);
      return new WorkerWasmClient(worker);
    } catch (e) {
      console.warn('WASM Worker 不可用，自动回退主线程 WASM', e);
      worker?.terminate();
    }
  }
  const runner = new WasmRunner();
  await withTimeout(runner.init(), 15000, 'C++20 数学内核初始化');
  return new MainWasmClient(runner, 'wasm-main-thread');
}

async function fetchJson<T>(path: string): Promise<T> {
  const res = await withTimeout(fetch(path, { cache: 'no-cache' }), 12000, `加载 ${path}`);
  if (!res.ok) throw new Error(`加载资源失败 ${path}: HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export async function loadBundles(): Promise<Bundles> {
  if (window.__V4_CONTENT_BUNDLES__) return window.__V4_CONTENT_BUNDLES__;
  const [core, qb, eb, mb, media, videos, derivations, kp] = await Promise.all([
    fetchJson<Bundles['core']>('./content/core.json'),
    fetchJson<Bundles['qb']>('./content/questions.json'),
    fetchJson<Bundles['eb']>('./content/exams.json'),
    fetchJson<Bundles['mb']>('./content/maps.json'),
    fetchJson<Bundles['media']>('./content/media.json'),
    fetchJson<any>('./content/videos.json').catch(() => ({ version: 1, items: [] })),
    fetchJson<any>('./content/derivations.json').catch(() => ({ version: 1, items: [] })),
    fetchJson<any>('./content/kp.json').catch(() => ({ version: 1, items: [] }))
  ]);
  return { core, qb, eb, mb, media, videos, derivations, kp };
}

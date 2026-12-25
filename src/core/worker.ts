import createMathCore from './wasm/mathcore.js';
import { callWasmJson, type WasmFullModule } from './wasmBridge';

let modPromise: Promise<WasmFullModule> | null = null;
let handle = 0;

function getModule(): Promise<WasmFullModule> {
  if (!modPromise) {
    modPromise = createMathCore().then((raw: any) => {
      const M = raw as WasmFullModule;
      handle = M._mc_create();
      if (!handle) throw new Error('mc_create 返回空句柄');
      return M;
    });
  }
  return modPromise;
}

self.onmessage = async (ev: MessageEvent) => {
  const msg = ev.data || {};
  try {
    const M = await getModule();
    if (msg.type === 'ping') {
      (self as unknown as Worker).postMessage({ id: msg.id, ok: true, abi: M._mc_abi_version() });
      return;
    }
    const raw = callWasmJson(M, handle, { method: msg.method, params: msg.params ?? {} });
    (self as unknown as Worker).postMessage({ id: msg.id, ok: true, payload: JSON.parse(raw) });
  } catch (err: any) {
    (self as unknown as Worker).postMessage({ id: msg.id, ok: false, error: String(err && err.message ? err.message : err) });
  }
};

import type { MathCoreModule } from './wasm/mathcore.js';

export interface WasmFullModule extends MathCoreModule {
  _mc_abi_version: () => number;
  _mc_create: () => number;
  _mc_destroy: (h: number) => number;
  _mc_dispatch: (h: number, reqPtr: number) => number;
  _malloc: (n: number) => number;
  _free: (ptr: number) => void;
  stringToUTF8: (str: string, outPtr: number, maxBytes: number) => void;
  UTF8ToString: (ptr: number) => string;
  lengthBytesUTF8: (str: string) => number;
}

export function callWasmJson<T>(M: WasmFullModule, handle: number, req: unknown): string {
  const reqStr = typeof req === 'string' ? req : JSON.stringify(req);
  const byteLen = M.lengthBytesUTF8(reqStr) + 1;
  const ptr = M._malloc(byteLen);
  if (!ptr) throw new Error('WASM _malloc 分配失败（内存不足）');
  try {
    M.stringToUTF8(reqStr, ptr, byteLen);
    const resPtr = M._mc_dispatch(handle, ptr);
    // 必须在释放前将返回字符串复制成 JS 字符串
    return M.UTF8ToString(resPtr);
  } finally {
    M._free(ptr);
  }
}

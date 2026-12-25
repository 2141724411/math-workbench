export interface MathCoreModule {
  ccall: (ident: string, returnType: string | null, argTypes: string[], args: unknown[]) => any;
}
export default function createMathCore(opts?: Record<string, unknown>): Promise<MathCoreModule>;

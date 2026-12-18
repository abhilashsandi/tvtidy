import type { Explanation } from './schema';

/** Explanations per TV, keyed by package. Kept in memory: they are cheap to redo and depend on the model. */
export function explanationCache() {
  const bySerial = new Map<string, Map<string, Explanation>>();
  return {
    get: (serial: string) => bySerial.get(serial) ?? new Map<string, Explanation>(),
    put(serial: string, add: Map<string, Explanation>) {
      const m = bySerial.get(serial) ?? new Map<string, Explanation>();
      for (const [k, v] of add) m.set(k, v);
      bySerial.set(serial, m);
    },
  };
}
export type ExplanationCache = ReturnType<typeof explanationCache>;

import type { DeviceSummary } from './types';

/** Parses `adb devices -l`. */
export function parseDevices(out: string): DeviceSummary[] {
  return out
    .split('\n')
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('*'))
    .map((l) => {
      const [serial = '', state = '', ...rest] = l.split(/\s+/);
      const model = rest.find((r) => r.startsWith('model:'))?.slice(6).replace(/_/g, ' ') ?? null;
      return { serial, state, model };
    });
}

/** Parses `pm list packages` output: one `package:<name>` per line. */
export function parsePackageList(out: string): string[] {
  return out
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('package:'))
    .map((l) => l.slice(8))
    .sort();
}

/** `adb connect` prints "connected to", "already connected to" or "failed to connect" and exits 0 either way. */
export function parseConnect(out: string): { ok: boolean; message: string } {
  const message = out.trim().split('\n')[0] ?? '';
  return { ok: /^(?:already )?connected to /.test(message), message };
}

import 'server-only';
import type { DeviceInfo, DeviceSummary } from './adb/types';
import type { RatedPackage } from './explain/explain';
import type { BatchResult } from './ops';
import type { Backup, LogEntry } from './store';

const API = process.env.API_URL ?? 'http://127.0.0.1:4000';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { ...init, cache: 'no-store', headers: { 'content-type': 'application/json', ...init?.headers } });
  } catch {
    throw new ApiError(`The TVTidy service isn't reachable at ${API}. Start it with npm run api.`, 503);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((body as { error?: string }).error ?? `The service returned ${res.status}`, res.status);
  return body as T;
}

const dev = (serial: string) => `/api/devices/${encodeURIComponent(serial)}`;
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export type Health = { ok: boolean; mode: 'mock' | 'adb'; explainer: string };
export type DevicePackages = { device: DeviceInfo; packages: RatedPackage[] };

export const api = {
  health: () => call<Health>('/health'),
  devices: () => call<DeviceSummary[]>('/api/devices'),
  connect: (host: string) => call<{ ok: boolean; message: string; serial: string }>('/api/devices/connect', post({ host })),
  packages: (serial: string) => call<DevicePackages>(`${dev(serial)}/packages`),
  explain: (serial: string) => call<DevicePackages & { explained: number }>(`${dev(serial)}/explain`, post({})),
  disable: (serial: string, packages: string[], confirmCaution: boolean) => call<BatchResult>(`${dev(serial)}/disable`, post({ packages, confirmCaution })),
  restore: (serial: string, packages: string[]) => call<BatchResult>(`${dev(serial)}/restore`, post({ packages })),
  log: () => call<LogEntry[]>('/api/log'),
  undo: (batch: string) => call<BatchResult>(`/api/log/${encodeURIComponent(batch)}/undo`, post({})),
  backups: () => call<Omit<Backup, 'packages'>[]>('/api/backups'),
  restoreBackup: (id: string) => call<BatchResult>(`/api/backups/${encodeURIComponent(id)}/restore`, post({})),
};

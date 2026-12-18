import { describe, expect, it } from 'vitest';
import { adb } from '../lib/adb/device';
import { mockAdb } from '../lib/adb/mock';
import { explanationCache } from '../lib/explain/cache';
import { offlineExplainer } from '../lib/explain/known';
import type { Explainer } from '../lib/explain/schema';
import { operations } from '../lib/ops';
import { memoryStore } from '../lib/store';
import { buildServer } from '../server/app';

const TV = encodeURIComponent('192.168.1.50:5555');

function server(explainer: Explainer = offlineExplainer) {
  const run = mockAdb();
  const a = adb(run);
  const store = memoryStore();
  const cache = explanationCache();
  const ops = operations({ adb: a, store, explanations: cache.get });
  return { run, app: buildServer({ adb: a, ops, store, cache, explainer, mode: 'mock' }) };
}

describe('API', () => {
  it('lists devices and connects a second TV', async () => {
    const { app } = server();
    expect((await app.inject('/health')).json()).toEqual({ ok: true, mode: 'mock', explainer: 'built-in' });
    expect((await app.inject('/api/devices')).json()).toHaveLength(1);
    expect((await app.inject({ method: 'POST', url: '/api/devices/connect', payload: { host: '192.168.1.51' } })).json()).toMatchObject({ ok: true, serial: '192.168.1.51:5555' });
    expect((await app.inject({ method: 'POST', url: '/api/devices/connect', payload: { host: '10.9.9.9' } })).statusCode).toBe(502);
    expect((await app.inject({ method: 'POST', url: '/api/devices/connect', payload: { host: 'x; reboot' } })).statusCode).toBe(400);
  });

  it('returns rated packages, then explains only what is new', async () => {
    let calls = 0;
    const { app } = server({ name: 'counting', explain: async (i) => (calls++, offlineExplainer.explain(i)) });
    const before = (await app.inject(`/api/devices/${TV}/packages`)).json();
    expect(before.device.model).toBe('Google TV Streamer');
    expect(before.packages.find((p: { name: string }) => p.name === 'com.netflix.ninja').ratedBy).toBeNull();
    const ex = (await app.inject({ method: 'POST', url: `/api/devices/${TV}/explain`, payload: {} })).json();
    expect(ex.explained).toBe(19);
    expect(ex.packages.find((p: { name: string }) => p.name === 'com.netflix.ninja')).toMatchObject({ label: 'Netflix', rating: 'safe', ratedBy: 'counting' });
    expect((await app.inject({ method: 'POST', url: `/api/devices/${TV}/explain`, payload: {} })).json().explained).toBe(0);
    expect(calls).toBe(1);
  });

  it('disables, refuses keep, asks to confirm caution, and undoes from the log', async () => {
    const { app, run } = server();
    const keep = await app.inject({ method: 'POST', url: `/api/devices/${TV}/disable`, payload: { packages: ['com.android.systemui'] } });
    expect(keep.statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: `/api/devices/${TV}/disable`, payload: { packages: ['com.google.android.backdrop'] } })).statusCode).toBe(409);
    const ok = (await app.inject({ method: 'POST', url: `/api/devices/${TV}/disable`, payload: { packages: ['com.google.android.backdrop'], confirmCaution: true } })).json();
    expect(ok.results[0].ok).toBe(true);
    expect((await app.inject('/api/backups')).json()).toHaveLength(1);
    const log = (await app.inject('/api/log')).json();
    expect(log[0]).toMatchObject({ package: 'com.google.android.backdrop', action: 'disable', ok: true });
    expect((await app.inject({ method: 'POST', url: `/api/log/${ok.batch}/undo` })).json().results[0].ok).toBe(true);
    expect(run.tvs['192.168.1.50:5555']!.packages.find((p) => p.name === 'com.google.android.backdrop')!.enabled).toBe(true);
  });

  it('validates input before anything reaches adb', async () => {
    const { app, run } = server();
    expect((await app.inject({ method: 'POST', url: `/api/devices/${TV}/disable`, payload: { packages: ['com.x; reboot'] } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: `/api/devices/${encodeURIComponent('a b')}/restore`, payload: { packages: ['com.x.y'] } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/log/nope/undo' })).statusCode).toBe(400);
    expect((await app.inject('/api/backups/bk_missing123')).statusCode).toBe(404);
    expect(run.calls.length).toBe(0);
  });

  it('says plainly when a TV is not connected', async () => {
    const { app } = server();
    const r = await app.inject(`/api/devices/${encodeURIComponent('192.168.1.51:5555')}/packages`);
    expect(r.statusCode).toBe(502);
    expect(r.json().error).toMatch(/not found/);
  });
});

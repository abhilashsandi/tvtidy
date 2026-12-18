import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { adb } from '../lib/adb/device';
import { mockAdb } from '../lib/adb/mock';
import { explanationCache } from '../lib/explain/cache';
import { explainAll } from '../lib/explain/explain';
import { offlineExplainer } from '../lib/explain/known';
import { operations } from '../lib/ops';
import { fileStore, memoryStore, type Store } from '../lib/store';

const TV = '192.168.1.50:5555';

async function setup(store: Store = memoryStore()) {
  const run = mockAdb();
  const a = adb(run);
  const cache = explanationCache();
  const pkgs = await a.packages(TV);
  cache.put(TV, await explainAll(offlineExplainer, { device: { manufacturer: 'Google', model: 'x', android: '14' }, packages: pkgs }));
  return { run, a, store, ops: operations({ adb: a, store, explanations: cache.get }) };
}
const enabled = (run: ReturnType<typeof mockAdb>, name: string) => run.tvs[TV]!.packages.find((p) => p.name === name)!.enabled;

describe('disabling', () => {
  it('backs up the full package list first, disables, verifies and logs', async () => {
    const { run, store, ops } = await setup();
    const r = await ops.disable(TV, ['com.google.android.feedback', 'com.google.android.play.games']);
    expect(r.results.every((x) => x.ok)).toBe(true);
    expect(enabled(run, 'com.google.android.feedback')).toBe(false);
    const backup = await store.getBackup(r.backup!);
    expect(backup!.packages.length).toBe(run.tvs[TV]!.packages.length);
    expect(backup!.packages.find((p) => p.name === 'com.google.android.feedback')!.enabled).toBe(true);
    const log = await store.log();
    expect(log.map((e) => [e.package, e.action, e.ok, e.batch === r.batch, e.backup === r.backup])).toEqual([
      ['com.google.android.play.games', 'disable', true, true, true],
      ['com.google.android.feedback', 'disable', true, true, true],
    ]);
  });

  it('never disables a package rated keep, and changes nothing when one is asked for', async () => {
    const { run, store, ops } = await setup();
    await expect(ops.disable(TV, ['com.google.android.feedback', 'com.google.android.gms'])).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/never disables.*gms/) });
    expect(enabled(run, 'com.google.android.feedback')).toBe(true);
    expect(await store.log()).toEqual([]);
    expect(await store.listBackups()).toEqual([]);
  });

  it('needs confirmation for caution packages', async () => {
    const { run, ops } = await setup();
    await expect(ops.disable(TV, ['com.google.android.katniss'])).rejects.toMatchObject({ status: 409 });
    expect(enabled(run, 'com.google.android.katniss')).toBe(true);
    expect((await ops.disable(TV, ['com.google.android.katniss'], { confirmCaution: true })).results[0]!.ok).toBe(true);
  });

  it('records a refusal from the TV as a failed change with its reason', async () => {
    const { store, ops } = await setup();
    const r = await ops.disable(TV, ['com.google.android.tvrecommendations', 'com.google.android.feedback'], { confirmCaution: true });
    expect(r.results[0]).toEqual({ package: 'com.google.android.tvrecommendations', ok: false, error: 'Cannot disable a protected package: com.google.android.tvrecommendations' });
    expect(r.results[1]!.ok).toBe(true);
    expect((await store.log()).find((e) => !e.ok)!.error).toMatch(/protected/);
  });

  it('rejects unknown, invalid, empty and oversized requests', async () => {
    const { ops } = await setup();
    await expect(ops.disable(TV, ['com.not.installed'])).rejects.toThrow(/Not installed/);
    await expect(ops.disable(TV, ['bad name'])).rejects.toThrow(/not a valid package/);
    await expect(ops.disable(TV, [])).rejects.toThrow(/at least one/);
    await expect(ops.disable(TV, Array.from({ length: 51 }, (_, i) => `com.a.p${i}`))).rejects.toThrow(/at most 50/);
  });
});

describe('restoring and undo', () => {
  it('restore enables packages again and logs it', async () => {
    const { run, store, ops } = await setup();
    await ops.disable(TV, ['com.google.android.feedback']);
    const r = await ops.restore(TV, ['com.google.android.feedback']);
    expect(r.results[0]!.ok).toBe(true);
    expect(enabled(run, 'com.google.android.feedback')).toBe(true);
    expect((await store.log())[0]!.action).toBe('enable');
  });

  it('undo reverses exactly the changes in a batch that worked', async () => {
    const { run, store, ops } = await setup();
    const d = await ops.disable(TV, ['com.google.android.feedback', 'com.google.android.tvrecommendations'], { confirmCaution: true });
    const u = await ops.undo(d.batch);
    expect(u.results.map((r) => r.package)).toEqual(['com.google.android.feedback']);
    expect(enabled(run, 'com.google.android.feedback')).toBe(true);
    expect((await store.log())[0]!.undoOf).toBe(d.batch);
    await expect(ops.undo('b_doesnotexist')).rejects.toMatchObject({ status: 404 });
  });

  it('restoring a backup turns back on everything that was on, and nothing else', async () => {
    const { run, ops } = await setup();
    run.tvs[TV]!.packages.find((p) => p.name === 'com.netflix.ninja')!.enabled = false; // off before TVTidy
    const d1 = await ops.disable(TV, ['com.google.android.feedback']);
    await ops.disable(TV, ['com.google.android.play.games']);
    const r = await ops.restoreBackup(d1.backup!);
    expect(r.results.map((x) => x.package)).toEqual(['com.google.android.feedback', 'com.google.android.play.games']);
    expect(enabled(run, 'com.netflix.ninja')).toBe(false);
    await expect(ops.restoreBackup(d1.backup!)).rejects.toThrow(/Nothing to restore/);
  });
});

describe('file store', () => {
  const dirs: string[] = [];
  afterAll(() => Promise.all(dirs.map((d) => rm(d, { recursive: true, force: true }))));

  it('writes readable backups and an append-only log that survives a restart', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tvtidy-'));
    dirs.push(dir);
    const { ops } = await setup(fileStore(dir));
    const d = await ops.disable(TV, ['com.google.android.feedback']);
    const again = fileStore(dir);
    expect((await again.log()).map((e) => e.batch)).toEqual([d.batch]);
    expect((await again.listBackups()).map((b) => b.id)).toEqual([d.backup]);
    expect(JSON.parse(await readFile(join(dir, 'backups', `${d.backup}.json`), 'utf8')).serial).toBe(TV);
    expect(await again.getBackup('../../etc/passwd')).toBeNull();
  });
});

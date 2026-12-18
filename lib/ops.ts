import type { Adb } from './adb/device';
import { AdbError, PACKAGE } from './adb/types';
import { rate, type RatedPackage } from './explain/explain';
import type { Explanation } from './explain/schema';
import { ruleFor } from './safety';
import { BATCH_ID, newId, type Action, type LogEntry, type Store } from './store';

export const MAX_BATCH = 50;

export type ChangeResult = { package: string; ok: boolean; error: string | null };
export type BatchResult = { batch: string; backup: string | null; results: ChangeResult[] };

export class OpsError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

type Deps = { adb: Adb; store: Store; explanations: (serial: string) => Map<string, Explanation> };

/** Short, readable reason from adb's output, without the Java stack noise. */
const tidy = (msg: string) => msg.replace(/^Error:\s*/, '').replace(/^java\.lang\.\w+:\s*/, '').split('\n')[0]!.slice(0, 200);

export function operations({ adb, store, explanations }: Deps) {
  async function rated(serial: string): Promise<RatedPackage[]> {
    const exp = explanations(serial);
    return (await adb.packages(serial)).map((p) => rate(p, exp.get(p.name)));
  }

  /** Runs one change and checks the TV actually took it, because `pm` can print an error and exit 0. */
  async function apply(serial: string, pkg: string, action: Action): Promise<ChangeResult> {
    try {
      const out = action === 'disable' ? await adb.disable(serial, pkg) : await adb.enable(serial, pkg);
      const enabled = await adb.isEnabled(serial, pkg);
      const ok = action === 'disable' ? !enabled : enabled;
      return { package: pkg, ok, error: ok ? null : tidy(out) || `The TV did not ${action} it.` };
    } catch (e) {
      return { package: pkg, ok: false, error: tidy((e as Error).message) };
    }
  }

  async function run(serial: string, packages: string[], action: Action, backup: string | null, undoOf: string | null): Promise<BatchResult> {
    const batch = newId('b');
    const results: ChangeResult[] = [];
    // One at a time: a TV can take a few hundred ms per pm call and parallel calls gain little.
    for (const p of packages) results.push(await apply(serial, p, action));
    await store.append(results.map((r) => ({ batch, serial, package: r.package, action, ok: r.ok, error: r.error, backup, undoOf })));
    return { batch, backup, results };
  }

  const checkList = (packages: string[]) => {
    const list = [...new Set(packages)];
    if (list.length === 0) throw new OpsError('Pick at least one package.');
    if (list.length > MAX_BATCH) throw new OpsError(`Pick at most ${MAX_BATCH} packages at a time.`);
    const bad = list.find((p) => !PACKAGE.test(p));
    if (bad) throw new OpsError(`"${bad}" is not a valid package name.`);
    return list;
  };

  return {
    rated,

    /**
     * Disables packages after the safety checks. A package rated keep is always refused, and
     * caution packages need `confirmCaution`. The full package list is backed up before the
     * first change, so the TV can be put back exactly as it was.
     */
    async disable(serial: string, packages: string[], opts: { confirmCaution?: boolean } = {}): Promise<BatchResult> {
      const list = checkList(packages);
      const current = new Map((await rated(serial)).map((p) => [p.name, p]));
      const missing = list.filter((p) => !current.has(p));
      if (missing.length) throw new OpsError(`Not installed on this TV: ${missing.join(', ')}.`);
      const keep = list.filter((p) => current.get(p)!.rating === 'keep');
      if (keep.length) throw new OpsError(`TVTidy never disables packages rated keep: ${keep.join(', ')}.`);
      const caution = list.filter((p) => current.get(p)!.rating === 'caution');
      if (caution.length && !opts.confirmCaution) throw new OpsError(`These turn off a feature, so confirm them first: ${caution.join(', ')}.`, 409);
      const todo = list.filter((p) => current.get(p)!.enabled);
      if (todo.length === 0) throw new OpsError('Those packages are already disabled.');

      const info = await adb.info(serial);
      const backup = await store.saveBackup({ serial, device: { manufacturer: info.manufacturer, model: info.model, android: info.android }, packages: [...current.values()].map(({ name, system, enabled }) => ({ name, system, enabled })) });
      return run(serial, todo, 'disable', backup.id, null);
    },

    /** Enables packages again. Always allowed: turning something back on is the safe direction. */
    async restore(serial: string, packages: string[]): Promise<BatchResult> {
      const list = checkList(packages);
      return run(serial, list, 'enable', null, null);
    },

    /** Reverses one earlier batch: enables what it disabled, or disables what it enabled (keep packages are never disabled). */
    async undo(batch: string): Promise<BatchResult> {
      if (!BATCH_ID.test(batch)) throw new OpsError('Not a batch id.');
      const entries = (await store.log({ limit: 100_000 })).filter((e: LogEntry) => e.batch === batch && e.ok);
      if (entries.length === 0) throw new OpsError('Nothing in that batch to undo.', 404);
      const serial = entries[0]!.serial;
      const action: Action = entries[0]!.action === 'disable' ? 'enable' : 'disable';
      const packages = entries.map((e) => e.package).filter((p) => action === 'enable' || ruleFor(p, true)?.rating !== 'keep');
      if (packages.length === 0) throw new OpsError('Undoing that would disable protected packages, so TVTidy will not.');
      return run(serial, packages, action, null, batch);
    },

    /** Puts a TV back to how a backup recorded it: enables everything that was enabled then. Never disables. */
    async restoreBackup(id: string): Promise<BatchResult> {
      const b = await store.getBackup(id);
      if (!b) throw new OpsError('Backup not found.', 404);
      const now = new Map((await adb.packages(b.serial)).map((p) => [p.name, p]));
      const toEnable = b.packages.filter((p) => p.enabled && now.get(p.name)?.enabled === false).map((p) => p.name);
      if (toEnable.length === 0) throw new OpsError('Nothing to restore: every package that was on in that backup is still on.');
      return run(b.serial, toEnable.slice(0, 500), 'enable', b.id, null);
    },
  };
}
export type Operations = ReturnType<typeof operations>;
export { AdbError };

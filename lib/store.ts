import { randomBytes } from 'node:crypto';
import { appendFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Pkg } from './adb/types';

export type Action = 'disable' | 'enable';

/** One line of the undo log. Every change TVTidy makes, or tries to make, gets one. */
export type LogEntry = {
  id: string;
  batch: string;
  at: string;
  serial: string;
  package: string;
  action: Action;
  ok: boolean;
  error: string | null;
  /** The backup taken before this batch, so a whole TV can be put back as it was. */
  backup: string | null;
  /** Set when this entry undid an earlier batch. */
  undoOf: string | null;
};

/** The package list of one TV, written before any package on it is disabled. */
export type Backup = { id: string; at: string; serial: string; device: { manufacturer: string; model: string; android: string }; packages: Pkg[] };

export type Store = {
  saveBackup(b: Omit<Backup, 'id' | 'at'>): Promise<Backup>;
  getBackup(id: string): Promise<Backup | null>;
  listBackups(serial?: string): Promise<Omit<Backup, 'packages'>[]>;
  append(entries: Omit<LogEntry, 'id' | 'at'>[]): Promise<LogEntry[]>;
  log(opts?: { serial?: string; limit?: number }): Promise<LogEntry[]>;
};

export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${randomBytes(4).toString('hex')}`;
export const BACKUP_ID = /^bk_[a-z0-9]{8,32}$/;
export const BATCH_ID = /^b_[a-z0-9]{8,32}$/;

const stamp = <T extends object>(e: T, prefix: string) => ({ id: newId(prefix), at: new Date().toISOString(), ...e });
const newestFirst = <T extends { at: string; id: string }>(a: T, b: T) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id);

export function memoryStore(): Store {
  const backups = new Map<string, Backup>();
  const entries: LogEntry[] = [];
  return {
    async saveBackup(b) {
      const full = stamp(structuredClone(b), 'bk') as Backup;
      backups.set(full.id, full);
      return full;
    },
    async getBackup(id) {
      return backups.get(id) ?? null;
    },
    async listBackups(serial) {
      return [...backups.values()].filter((b) => !serial || b.serial === serial).sort(newestFirst).map(({ packages: _p, ...rest }) => rest);
    },
    async append(list) {
      const out = list.map((e) => stamp(e, 'op') as LogEntry);
      entries.push(...out);
      return out;
    },
    async log({ serial, limit = 500 } = {}) {
      return entries.filter((e) => !serial || e.serial === serial).toReversed().slice(0, limit);
    },
  };
}

/**
 * Files on disk under DATA_DIR: backups/<id>.json and undo-log.jsonl (append-only). Plain files
 * on purpose: the user can read them, copy them off the machine, and restore by hand if needed.
 */
export function fileStore(dir: string): Store {
  const backupsDir = join(dir, 'backups');
  const logFile = join(dir, 'undo-log.jsonl');
  const ready = mkdir(backupsDir, { recursive: true });

  const readLog = async (): Promise<LogEntry[]> => {
    await ready;
    const text = await readFile(logFile, 'utf8').catch(() => '');
    return text
      .split('\n')
      .filter(Boolean)
      .flatMap((l) => {
        try {
          return [JSON.parse(l) as LogEntry];
        } catch {
          return []; // a half-written last line after a crash; skip it
        }
      });
  };

  return {
    async saveBackup(b) {
      await ready;
      const full = stamp(b, 'bk') as Backup;
      await writeFile(join(backupsDir, `${full.id}.json`), JSON.stringify(full, null, 2));
      return full;
    },
    async getBackup(id) {
      if (!BACKUP_ID.test(id)) return null;
      await ready;
      const text = await readFile(join(backupsDir, `${id}.json`), 'utf8').catch(() => null);
      return text ? (JSON.parse(text) as Backup) : null;
    },
    async listBackups(serial) {
      await ready;
      const files = (await readdir(backupsDir)).filter((f) => f.endsWith('.json'));
      const all = await Promise.all(files.map(async (f) => JSON.parse(await readFile(join(backupsDir, f), 'utf8')) as Backup));
      return all.filter((b) => !serial || b.serial === serial).sort(newestFirst).map(({ packages: _p, ...rest }) => rest);
    },
    async append(list) {
      await ready;
      const out = list.map((e) => stamp(e, 'op') as LogEntry);
      if (out.length) await appendFile(logFile, out.map((e) => JSON.stringify(e)).join('\n') + '\n');
      return out;
    },
    async log({ serial, limit = 500 } = {}) {
      return (await readLog()).filter((e) => !serial || e.serial === serial).toReversed().slice(0, limit);
    },
  };
}

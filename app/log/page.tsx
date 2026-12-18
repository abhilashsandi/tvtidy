import { connection } from 'next/server';
import { BackupList } from '@/components/BackupList';
import { UndoLog } from '@/components/UndoLog';
import { api, ApiError } from '@/lib/api';
import type { Backup, LogEntry } from '@/lib/store';

export default async function LogPage() {
  await connection();
  let log: LogEntry[] = [];
  let backups: Omit<Backup, 'packages'>[] = [];
  let error: string | null = null;
  try {
    [log, backups] = await Promise.all([api.log(), api.backups()]);
  } catch (e) {
    error = e instanceof ApiError ? e.message : 'Could not load the log.';
  }

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Undo log</h1>
        <p className="text-muted mt-1 max-w-2xl text-sm">Every change TVTidy made or tried, newest first. Undo a whole batch, or put a TV back the way a backup recorded it.</p>
      </header>
      {error && (
        <p role="alert" className="border-bad/40 bg-bad/10 rounded-md border p-3 text-sm">
          {error}
        </p>
      )}
      {!error && log.length === 0 && <p className="text-sm">Nothing changed yet.</p>}
      {log.length > 0 && <UndoLog entries={log} />}
      {backups.length > 0 && <BackupList backups={backups} />}
    </>
  );
}

'use client';

import { useState, useTransition } from 'react';
import { restoreBackupAction, type ActionResult } from '@/app/actions';
import type { Backup } from '@/lib/store';

export function BackupList({ backups }: { backups: Omit<Backup, 'packages'>[] }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  return (
    <section className="space-y-2">
      <h2 className="font-medium">Backups</h2>
      <p className="text-muted text-sm">Taken before each change. Restoring turns back on everything that was on at the time, and turns nothing off.</p>
      {result && <p role="status" className={`text-sm ${result.error ? 'text-bad' : 'text-muted'}`}>{result.error ?? result.note}</p>}
      <ul className="space-y-1 text-sm">
        {backups.map((b) => (
          <li key={b.id} className="border-line flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2">
            <span>
              {b.device.manufacturer} {b.device.model} <span className="text-muted">· {new Date(b.at).toLocaleString()}</span>
            </span>
            <button disabled={pending} onClick={() => start(async () => setResult(await restoreBackupAction(b.id)))} className="border-line rounded-md border px-3 py-1 disabled:opacity-40">
              Restore
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

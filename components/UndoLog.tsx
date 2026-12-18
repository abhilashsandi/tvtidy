'use client';

import { useState, useTransition } from 'react';
import { undoAction, type ActionResult } from '@/app/actions';
import type { LogEntry } from '@/lib/store';

type Batch = { id: string; at: string; serial: string; action: LogEntry['action']; undoOf: string | null; entries: LogEntry[] };

function group(entries: LogEntry[]): Batch[] {
  const map = new Map<string, Batch>();
  for (const e of entries) {
    const b = map.get(e.batch) ?? { id: e.batch, at: e.at, serial: e.serial, action: e.action, undoOf: e.undoOf, entries: [] };
    b.entries.push(e);
    map.set(e.batch, b);
  }
  return [...map.values()];
}

export function UndoLog({ entries }: { entries: LogEntry[] }) {
  const batches = group(entries);
  const undone = new Set(batches.map((b) => b.undoOf).filter(Boolean));
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);

  return (
    <section className="space-y-3">
      {result && <p role="status" className={`text-sm ${result.error ? 'text-bad' : 'text-muted'}`}>{result.error ?? result.note}</p>}
      <ol className="space-y-3">
        {batches.map((b) => {
          const ok = b.entries.filter((e) => e.ok).length;
          return (
            <li key={b.id} className="border-line rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  <span className="font-medium">{b.action === 'disable' ? 'Turned off' : 'Turned on'}</span> {ok} of {b.entries.length} on <span className="font-mono text-xs">{b.serial}</span>
                  <span className="text-muted"> · {new Date(b.at).toLocaleString()}</span>
                  {b.undoOf && <span className="text-muted"> · undo</span>}
                </span>
                {ok > 0 && !b.undoOf && (
                  <button
                    disabled={pending || undone.has(b.id)}
                    onClick={() =>
                      start(async () => {
                        setBusy(b.id);
                        setResult(await undoAction(b.id));
                        setBusy(null);
                      })
                    }
                    className="border-line rounded-md border px-3 py-1 disabled:opacity-40"
                  >
                    {undone.has(b.id) ? 'Undone' : busy === b.id ? 'Undoing…' : 'Undo'}
                  </button>
                )}
              </div>
              <ul className="mt-2 space-y-0.5 text-xs">
                {b.entries.map((e) => (
                  <li key={e.id} className={e.ok ? '' : 'text-bad'}>
                    <span className="font-mono">{e.package}</span>
                    {e.error && `: ${e.error}`}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

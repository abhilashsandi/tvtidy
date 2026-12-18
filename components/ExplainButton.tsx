'use client';

import { useState, useTransition } from 'react';
import { explainAction } from '@/app/actions';

export function ExplainButton({ serial, unexplained, explainer }: { serial: string; unexplained: number; explainer: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ error: string | null; note?: string } | null>(null);
  return (
    <div className="flex items-center gap-3">
      {msg && <span className={`text-sm ${msg.error ? 'text-bad' : 'text-muted'}`}>{msg.error ?? msg.note}</span>}
      <button
        disabled={pending || unexplained === 0}
        onClick={() => start(async () => setMsg(await explainAction(serial)))}
        title={`Uses ${explainer}`}
        className="bg-brand rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-50"
      >
        {pending ? 'Explaining…' : unexplained ? `Explain ${unexplained} packages` : 'All explained'}
      </button>
    </div>
  );
}

'use client';

import { useActionState } from 'react';
import { connectAction } from '@/app/actions';

export function ConnectForm() {
  const [state, action, pending] = useActionState(connectAction, { error: null });
  return (
    <form action={action} className="space-y-1">
      <label htmlFor="host" className="text-muted block text-xs">
        Add a TV by IP address
      </label>
      <div className="flex gap-2">
        <input id="host" name="host" placeholder="192.168.1.51" inputMode="decimal" autoComplete="off" className="border-line bg-panel w-44 rounded-md border px-2 py-1.5 text-sm" />
        <button disabled={pending} className="bg-brand rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
          {pending ? 'Connecting…' : 'Connect'}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-bad text-xs">
          {state.error}
        </p>
      )}
    </form>
  );
}

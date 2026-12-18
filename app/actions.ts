'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import type { BatchResult } from '@/lib/ops';

export type ActionResult = { error: string | null; result: BatchResult | null; note?: string };

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

function summary(r: BatchResult, verb: string): string {
  const ok = r.results.filter((x) => x.ok).length;
  const failed = r.results.length - ok;
  return `${verb} ${ok} of ${r.results.length}.${failed ? ` ${failed} refused by the TV; see below.` : ''}`;
}

export async function connectAction(_prev: { error: string | null }, form: FormData): Promise<{ error: string | null }> {
  const host = String(form.get('host') ?? '').trim();
  if (!host) return { error: 'Type the TV’s IP address.' };
  let serial: string;
  try {
    serial = (await api.connect(host)).serial;
  } catch (e) {
    return { error: message(e, 'Could not connect.') };
  }
  redirect(`/?tv=${encodeURIComponent(serial)}`);
}

export async function explainAction(serial: string): Promise<{ error: string | null; note?: string }> {
  try {
    const r = await api.explain(serial);
    revalidatePath('/');
    return { error: null, note: r.explained ? `Explained ${r.explained} packages.` : 'Everything here is already explained.' };
  } catch (e) {
    return { error: message(e, 'Could not explain the packages.') };
  }
}

export async function disableAction(serial: string, packages: string[], confirmCaution: boolean): Promise<ActionResult> {
  try {
    const result = await api.disable(serial, packages, confirmCaution);
    revalidatePath('/');
    revalidatePath('/log');
    return { error: null, result, note: summary(result, 'Disabled') };
  } catch (e) {
    return { error: message(e, 'Could not disable those packages.'), result: null };
  }
}

export async function restoreAction(serial: string, packages: string[]): Promise<ActionResult> {
  try {
    const result = await api.restore(serial, packages);
    revalidatePath('/');
    revalidatePath('/log');
    return { error: null, result, note: summary(result, 'Turned back on') };
  } catch (e) {
    return { error: message(e, 'Could not turn those packages back on.'), result: null };
  }
}

export async function undoAction(batch: string): Promise<ActionResult> {
  try {
    const result = await api.undo(batch);
    revalidatePath('/');
    revalidatePath('/log');
    return { error: null, result, note: summary(result, 'Undid') };
  } catch (e) {
    return { error: message(e, 'Could not undo that.'), result: null };
  }
}

export async function restoreBackupAction(id: string): Promise<ActionResult> {
  try {
    const result = await api.restoreBackup(id);
    revalidatePath('/');
    revalidatePath('/log');
    return { error: null, result, note: summary(result, 'Turned back on') };
  } catch (e) {
    return { error: message(e, 'Could not restore that backup.'), result: null };
  }
}

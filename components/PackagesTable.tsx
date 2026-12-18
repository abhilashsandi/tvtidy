'use client';

import { createColumnHelper, createSortedRowModel, rowSelectionFeature, rowSortingFeature, sortFns, tableFeatures, useTable, type RowSelectionState } from '@tanstack/react-table';
import { AlertDialog, ToggleGroup } from 'radix-ui';
import { useMemo, useState, useTransition } from 'react';
import { disableAction, restoreAction, type ActionResult } from '@/app/actions';
import type { RatedPackage } from '@/lib/explain/explain';
import { RANK, type Rating } from '@/lib/safety';
import { RatingBadge } from './RatingBadge';

const features = tableFeatures({ rowSortingFeature, rowSelectionFeature, sortedRowModel: createSortedRowModel(), sortFns });
const h = createColumnHelper<typeof features, RatedPackage>();
const columns = h.columns([
  h.display({
    id: 'select',
    header: ({ table }) => (
      <input type="checkbox" aria-label="Select all shown" checked={table.getIsAllRowsSelected()} onChange={table.getToggleAllRowsSelectedHandler()} className="size-4" />
    ),
    cell: ({ row }) => (
      <input type="checkbox" aria-label={`Select ${row.original.label}`} disabled={!row.getCanSelect()} checked={row.getIsSelected()} onChange={row.getToggleSelectedHandler()} className="size-4 disabled:opacity-30" />
    ),
  }),
  h.accessor('label', {
    header: 'App',
    cell: (c) => (
      <div>
        <div className="font-medium">{c.getValue()}</div>
        <div className="text-muted font-mono text-xs">{c.row.original.name}</div>
      </div>
    ),
  }),
  h.accessor('whatItDoes', { header: 'What it does', enableSorting: false, cell: (c) => <span className="text-sm">{c.getValue() ?? <span className="text-muted">Not explained yet</span>}</span> }),
  h.accessor((p) => RANK[p.rating], {
    id: 'rating',
    header: 'Rating',
    cell: (c) => (
      <div className="space-y-1">
        <RatingBadge rating={c.row.original.rating} />
        <div className="text-muted max-w-56 text-xs">{c.row.original.reason}</div>
      </div>
    ),
  }),
  h.accessor((p) => (p.enabled ? 1 : 0), { id: 'state', header: 'State', cell: (c) => (c.row.original.enabled ? 'On' : <span className="text-muted">Off</span>) }),
]);

type Filter = 'all' | Rating | 'off';

export function PackagesTable({ serial, packages }: { serial: string; packages: RatedPackage[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return packages.filter(
      (p) =>
        (filter === 'all' || (filter === 'off' ? !p.enabled : p.rating === filter)) &&
        (!q || p.name.toLowerCase().includes(q) || p.label.toLowerCase().includes(q) || (p.whatItDoes ?? '').toLowerCase().includes(q)),
    );
  }, [packages, filter, query]);

  const table = useTable(
    {
      features,
      columns,
      data: shown,
      getRowId: (p) => p.name,
      // Keep packages are never selectable: the service would refuse them anyway.
      enableRowSelection: (row) => row.original.rating !== 'keep',
      state: { rowSelection },
      onRowSelectionChange: setRowSelection,
      initialState: { sorting: [{ id: 'rating', desc: false }] },
    },
    (s) => s,
  );

  const byName = new Map(packages.map((p) => [p.name, p]));
  const selected = Object.keys(rowSelection).flatMap((n) => byName.get(n) ?? []);
  const toDisable = selected.filter((p) => p.enabled && p.rating !== 'keep');
  const toRestore = selected.filter((p) => !p.enabled);
  const caution = toDisable.filter((p) => p.rating === 'caution');

  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const r = await fn();
      setResult(r);
      if (!r.error) setRowSelection({});
      setConfirming(false);
    });

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup.Root type="single" value={filter} onValueChange={(v) => v && setFilter(v as Filter)} aria-label="Filter packages" className="flex gap-1 text-sm">
          {(['all', 'safe', 'caution', 'keep', 'off'] as const).map((f) => (
            <ToggleGroup.Item key={f} value={f} className="border-line data-[state=on]:bg-brand rounded-md border px-2 py-1 capitalize data-[state=on]:text-white">
              {f === 'off' ? 'Turned off' : f}
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search apps" aria-label="Search apps" className="border-line bg-panel w-56 rounded-md border px-2 py-1.5 text-sm" />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">{selected.length} selected</span>
        <button disabled={pending || toDisable.length === 0} onClick={() => setConfirming(true)} className="bg-bad rounded-md px-3 py-1.5 text-white disabled:opacity-40">
          Turn off {toDisable.length || ''}
        </button>
        <button disabled={pending || toRestore.length === 0} onClick={() => run(() => restoreAction(serial, toRestore.map((p) => p.name)))} className="border-line rounded-md border px-3 py-1.5 disabled:opacity-40">
          Turn back on {toRestore.length || ''}
        </button>
        {result && <span role="status" className={result.error ? 'text-bad' : 'text-muted'}>{result.error ?? result.note}</span>}
      </div>
      {result?.result?.results.some((r) => !r.ok) && (
        <ul className="border-bad/40 bg-bad/10 space-y-1 rounded-md border p-3 text-sm">
          {result.result.results
            .filter((r) => !r.ok)
            .map((r) => (
              <li key={r.package}>
                <span className="font-mono">{r.package}</span>: {r.error}
              </li>
            ))}
        </ul>
      )}

      <div className="border-line overflow-x-auto rounded-lg border">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Packages on this TV</caption>
          <thead className="border-line text-muted border-b">
            <tr>
              {table.getHeaderGroups()[0]!.headers.map((hd) => (
                <th key={hd.id} scope="col" className="px-3 py-2 font-normal">
                  {hd.column.getCanSort() ? (
                    <button type="button" onClick={hd.column.getToggleSortingHandler()} className="hover:text-ink">
                      <table.FlexRender header={hd} />
                      {{ asc: ' ↑', desc: ' ↓' }[hd.column.getIsSorted() as string] ?? ''}
                    </button>
                  ) : (
                    <table.FlexRender header={hd} />
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className={`border-line border-t align-top ${row.original.enabled ? '' : 'bg-panel'}`}>
                {row.getAllCells().map((c) => (
                  <td key={c.id} className="px-3 py-2">
                    <table.FlexRender cell={c} />
                  </td>
                ))}
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="text-muted px-3 py-6 text-center">
                  Nothing matches.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDisable open={confirming} onOpenChange={setConfirming} packages={toDisable} caution={caution} pending={pending} onConfirm={() => run(() => disableAction(serial, toDisable.map((p) => p.name), caution.length > 0))} />
    </section>
  );
}

function ConfirmDisable({ open, onOpenChange, packages, caution, pending, onConfirm }: { open: boolean; onOpenChange: (o: boolean) => void; packages: RatedPackage[]; caution: RatedPackage[]; pending: boolean; onConfirm: () => void }) {
  const [understood, setUnderstood] = useState(false);
  return (
    <AlertDialog.Root open={open} onOpenChange={(o) => (onOpenChange(o), setUnderstood(false))}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 bg-black/40" />
        <AlertDialog.Content className="border-line bg-panel fixed top-1/2 left-1/2 max-h-[85dvh] w-[min(36rem,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border p-5 shadow-xl">
          <AlertDialog.Title className="font-medium">Turn off {packages.length} {packages.length === 1 ? 'app' : 'apps'}?</AlertDialog.Title>
          <AlertDialog.Description className="text-muted mt-1 text-sm">TVTidy saves the full package list first. Every app can be turned back on from the table or the undo log.</AlertDialog.Description>
          <ul className="mt-3 space-y-1 text-sm">
            {packages.map((p) => (
              <li key={p.name} className="flex items-start gap-2">
                <RatingBadge rating={p.rating} />
                <span>
                  {p.label}
                  {p.rating === 'caution' && <span className="text-muted"> · {p.reason}</span>}
                </span>
              </li>
            ))}
          </ul>
          {caution.length > 0 && (
            <label className="border-warn/50 bg-warn/10 mt-4 flex items-start gap-2 rounded-md border p-3 text-sm">
              <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="mt-0.5 size-4" />
              <span>I understand {caution.length === 1 ? 'this one turns off a feature' : `${caution.length} of these turn off a feature`} on the TV.</span>
            </label>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel className="border-line rounded-md border px-3 py-1.5 text-sm">Cancel</AlertDialog.Cancel>
            <button disabled={pending || (caution.length > 0 && !understood)} onClick={onConfirm} className="bg-bad rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-40">
              {pending ? 'Turning off…' : 'Turn off'}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

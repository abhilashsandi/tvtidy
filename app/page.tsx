import Link from 'next/link';
import { connection } from 'next/server';
import { ConnectForm } from '@/components/ConnectForm';
import { ExplainButton } from '@/components/ExplainButton';
import { PackagesTable } from '@/components/PackagesTable';
import type { DeviceSummary } from '@/lib/adb/types';
import { api, ApiError, type DevicePackages, type Health } from '@/lib/api';

export default async function Home({ searchParams }: { searchParams: Promise<{ tv?: string }> }) {
  await connection();
  const { tv } = await searchParams;
  let health: Health | null = null;
  let devices: DeviceSummary[] = [];
  let data: DevicePackages | null = null;
  let error: string | null = null;
  try {
    [health, devices] = await Promise.all([api.health(), api.devices()]);
    const ready = devices.filter((d) => d.state === 'device');
    const serial = tv && ready.some((d) => d.serial === tv) ? tv : ready[0]?.serial;
    if (serial) data = await api.packages(serial);
  } catch (e) {
    error = e instanceof ApiError ? e.message : 'Could not reach the TV.';
  }
  const unexplained = data?.packages.filter((p) => !p.ratedBy).length ?? 0;

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Tidy up your TV</h1>
        <p className="text-muted mt-1 max-w-2xl text-sm">
          Every preloaded app, in plain words, rated safe, caution or keep. Pick the ones you don’t want and TVTidy turns them off over ADB. Nothing is uninstalled: each one can be turned back on from here or the undo log.
        </p>
      </header>
      {error && (
        <p role="alert" className="border-bad/40 bg-bad/10 rounded-md border p-3 text-sm">
          {error}
        </p>
      )}
      {health?.mode === 'mock' && <p className="border-warn/50 bg-warn/10 rounded-md border p-3 text-sm">Demo mode: these are two pretend TVs. Start the service with TVTIDY_ADB=real to use your own.</p>}

      {health && (
        <section className="flex flex-wrap items-end gap-4">
          {devices.length > 0 && (
            <div className="space-y-1">
              <h2 className="text-muted text-xs">TVs</h2>
              <ul className="flex flex-wrap gap-2 text-sm">
                {devices.map((d) => (
                  <li key={d.serial}>
                    {d.state === 'device' ? (
                      <Link href={`/?tv=${encodeURIComponent(d.serial)}`} aria-current={d.serial === data?.device.serial ? 'page' : undefined} className="border-line aria-[current=page]:bg-brand block rounded-md border px-3 py-1.5 aria-[current=page]:text-white">
                        {d.model ?? d.serial}
                      </Link>
                    ) : (
                      <span className="border-line text-muted block rounded-md border px-3 py-1.5" title={d.state === 'unauthorized' ? 'Accept the debugging prompt on the TV' : d.state}>
                        {d.serial} ({d.state})
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ConnectForm />
        </section>
      )}

      {health && devices.length === 0 && <p className="text-sm">No TV connected yet. Turn on network debugging on the TV (Settings › System › Developer options), then type its IP address above.</p>}

      {data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              <span className="font-medium">
                {data.device.manufacturer} {data.device.model}
              </span>
              <span className="text-muted">
                {' '}
                · Android {data.device.android} · {data.packages.length} packages · {data.packages.filter((p) => !p.enabled).length} turned off
              </span>
            </p>
            <ExplainButton serial={data.device.serial} unexplained={unexplained} explainer={health!.explainer} />
          </div>
          <PackagesTable key={data.device.serial} serial={data.device.serial} packages={data.packages} />
        </>
      )}
    </>
  );
}

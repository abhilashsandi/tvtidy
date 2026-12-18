/** Runs `adb <args>` and returns stdout. Never through a shell. */
export type AdbRunner = (args: string[]) => Promise<string>;

export type DeviceSummary = { serial: string; state: 'device' | 'unauthorized' | 'offline' | string; model: string | null };
export type DeviceInfo = { serial: string; manufacturer: string; model: string; android: string };
export type Pkg = { name: string; system: boolean; enabled: boolean };

/** Android package names: letters, digits and underscores in at least two dot-separated parts. */
export const PACKAGE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/;
/** adb serials: USB ids, or host:port for network devices. */
export const SERIAL = /^[A-Za-z0-9._:-]{1,64}$/;
/** host:port to connect to. Port defaults to 5555. */
export const HOST = /^(?:(?:\d{1,3}\.){3}\d{1,3}|[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)(?::\d{1,5})?$/;

export class AdbError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

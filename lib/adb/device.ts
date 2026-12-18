import { parseConnect, parseDevices, parsePackageList } from './parse';
import { AdbError, HOST, PACKAGE, SERIAL, type AdbRunner, type DeviceInfo, type DeviceSummary, type Pkg } from './types';

const checkSerial = (s: string) => {
  if (!SERIAL.test(s)) throw new AdbError(`"${s}" is not a valid device serial.`, 400);
};
const checkPackage = (p: string) => {
  if (!PACKAGE.test(p)) throw new AdbError(`"${p}" is not a valid package name.`, 400);
};

/**
 * Everything TVTidy does on a TV, as a handful of adb commands. Disabling uses
 * `pm disable-user --user 0`, which hides the app for the main user without root and is
 * undone by `pm enable`. Uninstalling is out of scope on purpose.
 */
export function adb(run: AdbRunner) {
  const shell = (serial: string, ...cmd: string[]) => (checkSerial(serial), run(['-s', serial, 'shell', ...cmd]));

  return {
    async devices(): Promise<DeviceSummary[]> {
      return parseDevices(await run(['devices', '-l']));
    },
    async connect(host: string): Promise<{ ok: boolean; message: string; serial: string }> {
      if (!HOST.test(host)) throw new AdbError(`"${host}" is not a host or host:port.`, 400);
      const serial = host.includes(':') ? host : `${host}:5555`;
      return { ...parseConnect(await run(['connect', serial])), serial };
    },
    async info(serial: string): Promise<DeviceInfo> {
      const prop = async (name: string) => (await shell(serial, 'getprop', name)).trim();
      const [manufacturer, model, android] = await Promise.all([prop('ro.product.manufacturer'), prop('ro.product.model'), prop('ro.build.version.release')]);
      return { serial, manufacturer, model, android };
    },
    async packages(serial: string): Promise<Pkg[]> {
      const [all, system, disabled] = await Promise.all([shell(serial, 'pm', 'list', 'packages'), shell(serial, 'pm', 'list', 'packages', '-s'), shell(serial, 'pm', 'list', 'packages', '-d')]);
      const sys = new Set(parsePackageList(system));
      const off = new Set(parsePackageList(disabled));
      return parsePackageList(all).map((name) => ({ name, system: sys.has(name), enabled: !off.has(name) }));
    },
    async isEnabled(serial: string, pkg: string): Promise<boolean> {
      checkPackage(pkg);
      return !parsePackageList(await shell(serial, 'pm', 'list', 'packages', '-d')).includes(pkg);
    },
    /** Returns the TV's own message; callers verify the result with isEnabled. */
    async disable(serial: string, pkg: string): Promise<string> {
      checkPackage(pkg);
      return (await shell(serial, 'pm', 'disable-user', '--user', '0', pkg)).trim();
    },
    async enable(serial: string, pkg: string): Promise<string> {
      checkPackage(pkg);
      return (await shell(serial, 'pm', 'enable', pkg)).trim();
    },
  };
}
export type Adb = ReturnType<typeof adb>;

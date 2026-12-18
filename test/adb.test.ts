import { describe, expect, it } from 'vitest';
import { adb } from '../lib/adb/device';
import { mockAdb } from '../lib/adb/mock';
import { parseConnect, parseDevices, parsePackageList } from '../lib/adb/parse';
import { cliRunner } from '../lib/adb/runner';

const TV = '192.168.1.50:5555';

describe('parsing adb output', () => {
  it('reads devices, package lists and connect results', () => {
    expect(parseDevices('List of devices attached\n192.168.1.50:5555\tdevice product:x model:Chromecast_HD device:y\nABC123\tunauthorized usb:1\n\n')).toEqual([
      { serial: '192.168.1.50:5555', state: 'device', model: 'Chromecast HD' },
      { serial: 'ABC123', state: 'unauthorized', model: null },
    ]);
    expect(parsePackageList('package:b.c\r\npackage:a.b\nnoise\n')).toEqual(['a.b', 'b.c']);
    expect(parseConnect('already connected to 10.0.0.2:5555\n').ok).toBe(true);
    expect(parseConnect("failed to connect to '10.0.0.9:5555': Connection refused\n")).toEqual({ ok: false, message: "failed to connect to '10.0.0.9:5555': Connection refused" });
  });
});

describe('adb commands (against the mock)', () => {
  it('lists devices, reads info and packages with system and disabled flags', async () => {
    const run = mockAdb();
    const a = adb(run);
    expect((await a.devices()).map((d) => d.serial)).toEqual([TV]);
    expect(await a.info(TV)).toEqual({ serial: TV, manufacturer: 'Google', model: 'Google TV Streamer', android: '14' });
    run.tvs[TV]!.packages.find((p) => p.name === 'com.netflix.ninja')!.enabled = false;
    const pkgs = await a.packages(TV);
    expect(pkgs.find((p) => p.name === 'com.netflix.ninja')).toEqual({ name: 'com.netflix.ninja', system: false, enabled: false });
    expect(pkgs.find((p) => p.name === 'android')).toEqual({ name: 'android', system: true, enabled: true });
  });

  it('connects with port 5555 by default', async () => {
    const a = adb(mockAdb());
    expect(await a.connect('192.168.1.51')).toMatchObject({ ok: true, serial: '192.168.1.51:5555' });
    expect((await a.devices()).length).toBe(2);
    expect((await a.connect('10.0.0.9')).ok).toBe(false);
  });

  it('disables with pm disable-user for user 0 and enables with pm enable', async () => {
    const run = mockAdb();
    const a = adb(run);
    await a.disable(TV, 'com.google.android.feedback');
    expect(run.calls.at(-1)).toEqual(['-s', TV, 'shell', 'pm', 'disable-user', '--user', '0', 'com.google.android.feedback']);
    expect(await a.isEnabled(TV, 'com.google.android.feedback')).toBe(false);
    await a.enable(TV, 'com.google.android.feedback');
    expect(await a.isEnabled(TV, 'com.google.android.feedback')).toBe(true);
  });

  it('refuses anything that could reach the TV shell as a command', async () => {
    const run = mockAdb();
    const a = adb(run);
    for (const bad of ['com.x; reboot', 'com.x && rm -rf /', '$(reboot)', 'nodots', '-d', 'com.x\nreboot']) await expect(a.disable(TV, bad)).rejects.toThrow(/not a valid package/);
    await expect(a.info('a b')).rejects.toThrow(/not a valid device serial/);
    await expect(a.connect('host; reboot')).rejects.toThrow(/not a host/);
    expect(run.calls.length).toBe(0);
  });

  it('reports a missing adb binary clearly', async () => {
    await expect(cliRunner('/nonexistent/adb-binary')(['devices'])).rejects.toMatchObject({ status: 503, message: expect.stringMatching(/not installed/) });
  });
});

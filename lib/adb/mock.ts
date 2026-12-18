import type { AdbRunner } from './types';

type MockTv = { manufacturer: string; model: string; android: string; packages: { name: string; system: boolean; enabled: boolean }[]; refuse?: string[] };

const GOOGLE_TV: MockTv = {
  manufacturer: 'Google',
  model: 'Google TV Streamer',
  android: '14',
  refuse: ['com.google.android.tvrecommendations'],
  packages: [
    ['android', true],
    ['com.android.systemui', true],
    ['com.android.tv.settings', true],
    ['com.android.vending', true],
    ['com.google.android.gms', true],
    ['com.google.android.apps.tv.launcherx', true],
    ['com.google.android.katniss', true],
    ['com.google.android.apps.mediashell', true],
    ['com.google.android.backdrop', true],
    ['com.google.android.tvrecommendations', true],
    ['com.google.android.feedback', true],
    ['com.google.android.play.games', true],
    ['com.google.android.youtube.tv', true],
    ['com.google.android.youtube.tvmusic', true],
    ['com.google.android.videos', true],
    ['com.netflix.ninja', false],
    ['com.amazon.amazonvideo.livingroom', false],
    ['com.disney.disneyplus', false],
    ['com.spotify.tv.android', false],
  ].map(([name, system]) => ({ name: name as string, system: system as boolean, enabled: true })),
};

const TCL_TV: MockTv = {
  manufacturer: 'TCL',
  model: '55S450G',
  android: '12',
  packages: [
    ['android', true],
    ['com.android.systemui', true],
    ['com.android.tv.settings', true],
    ['com.google.android.gms', true],
    ['com.google.android.apps.tv.launcherx', true],
    ['com.tcl.tvweishi', true],
    ['com.tcl.guard', true],
    ['com.tcl.ui_mediacenter', true],
    ['com.tcl.channelplus', true],
    ['com.tcl.esticker', true],
    ['com.google.android.youtube.tv', true],
    ['com.netflix.ninja', true],
    ['com.plexapp.android', false],
  ].map(([name, system]) => ({ name: name as string, system: system as boolean, enabled: true })),
};

/**
 * A fake adb with two TVs, for the demo and tests. It answers the same commands with the
 * same output format as real adb, so the parsing code is exercised too. One package refuses
 * to be disabled, the way some TVs protect their own services.
 */
export function mockAdb(): AdbRunner & { calls: string[][]; tvs: Record<string, MockTv> } {
  const tvs: Record<string, MockTv> = { '192.168.1.50:5555': structuredClone(GOOGLE_TV), '192.168.1.51:5555': structuredClone(TCL_TV) };
  const connected = new Set(['192.168.1.50:5555']);
  const calls: string[][] = [];
  const list = (tv: MockTv, f: (p: MockTv['packages'][number]) => boolean) => tv.packages.filter(f).map((p) => `package:${p.name}`).join('\n') + '\n';

  const run = (async (args: string[]) => {
    calls.push(args);
    if (args[0] === 'devices') return `List of devices attached\n${[...connected].map((s) => `${s}\tdevice product:x model:${tvs[s]!.model.replace(/ /g, '_')} device:x transport_id:1`).join('\n')}\n\n`;
    if (args[0] === 'connect') {
      const s = args[1]!;
      if (!tvs[s]) return `failed to connect to '${s}': Connection refused\n`;
      const was = connected.has(s);
      connected.add(s);
      return `${was ? 'already connected' : 'connected'} to ${s}\n`;
    }
    const [flag, serial, cmd, ...rest] = args;
    const tv = serial ? tvs[serial] : undefined;
    if (flag !== '-s' || cmd !== 'shell' || !tv || !connected.has(serial!)) throw new Error(`adb: device '${serial}' not found`);
    const line = rest.join(' ');
    if (line === 'getprop ro.product.manufacturer') return `${tv.manufacturer}\n`;
    if (line === 'getprop ro.product.model') return `${tv.model}\n`;
    if (line === 'getprop ro.build.version.release') return `${tv.android}\n`;
    if (line === 'pm list packages') return list(tv, () => true);
    if (line === 'pm list packages -s') return list(tv, (p) => p.system);
    if (line === 'pm list packages -d') return list(tv, (p) => !p.enabled);
    const pkg = tv.packages.find((p) => p.name === rest.at(-1));
    if (line.startsWith('pm disable-user --user 0 ')) {
      if (!pkg) return `Error: Unknown package: ${rest.at(-1)}\n`;
      if (tv.refuse?.includes(pkg.name)) return `Error: java.lang.SecurityException: Cannot disable a protected package: ${pkg.name}\n`;
      pkg.enabled = false;
      return `Package ${pkg.name} new state: disabled-user\n`;
    }
    if (line.startsWith('pm enable ')) {
      if (!pkg) return `Error: Unknown package: ${rest.at(-1)}\n`;
      pkg.enabled = true;
      return `Package ${pkg.name} new state: enabled\n`;
    }
    throw new Error(`mock adb: unsupported command ${args.join(' ')}`);
  }) as AdbRunner & { calls: string[][]; tvs: Record<string, MockTv> };
  run.calls = calls;
  run.tvs = tvs;
  return run;
}

import { execFile } from 'node:child_process';
import { AdbError, type AdbRunner } from './types';

/**
 * The real adb, called with execFile so nothing passes through a local shell. `adb shell`
 * still hands its arguments to the TV's shell, which is why every package name and serial
 * is checked against a strict pattern before it gets here.
 */
export function cliRunner(adbPath = process.env.ADB_PATH ?? 'adb', timeoutMs = 20_000): AdbRunner {
  return (args) =>
    new Promise((resolve, reject) => {
      execFile(adbPath, args, { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err && (err as NodeJS.ErrnoException).code === 'ENOENT') return reject(new AdbError('adb is not installed or not on PATH. Install Android platform-tools or set ADB_PATH.', 503));
        if (err) return reject(new AdbError(`adb ${args.slice(0, 3).join(' ')} failed: ${(stderr || err.message).trim().split('\n')[0]}`));
        resolve(stdout);
      });
    });
}

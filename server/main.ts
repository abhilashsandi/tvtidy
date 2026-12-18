import { resolve } from 'node:path';
import { adb } from '../lib/adb/device';
import { mockAdb } from '../lib/adb/mock';
import { cliRunner } from '../lib/adb/runner';
import { explanationCache } from '../lib/explain/cache';
import { offlineExplainer } from '../lib/explain/known';
import { claudeExplainer } from '../lib/server/claude';
import { operations } from '../lib/ops';
import { fileStore, memoryStore } from '../lib/store';
import { buildServer } from './app';

// Real adb only when asked for. The default is two pretend TVs, so nothing touches a real device by accident.
const real = process.env.TVTIDY_ADB === 'real';
const run = real ? cliRunner(process.env.ADB_PATH ?? 'adb') : mockAdb();
const device = adb(run);
const store = real || process.env.DATA_DIR ? fileStore(resolve(process.env.DATA_DIR ?? '.data')) : memoryStore();
const explainer = process.env.ANTHROPIC_API_KEY ? claudeExplainer() : offlineExplainer;
const cache = explanationCache();
const ops = operations({ adb: device, store, explanations: cache.get });
const app = buildServer({ adb: device, ops, store, cache, explainer, mode: real ? 'adb' : 'mock' });

const port = Number(process.env.API_PORT ?? 4000);
// Loopback only by default: this API can turn apps off on every TV it can reach.
const host = process.env.API_HOST ?? '127.0.0.1';
await app.listen({ port, host });
console.log(`TVTidy API on http://${host}:${port} (${real ? 'real adb' : 'mock TVs'}, explainer: ${explainer.name})`);

const stop = async () => {
  await app.close();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

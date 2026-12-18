import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Adb } from '../lib/adb/device';
import { AdbError, PACKAGE, SERIAL } from '../lib/adb/types';
import type { ExplanationCache } from '../lib/explain/cache';
import { explainAll } from '../lib/explain/explain';
import type { Explainer } from '../lib/explain/schema';
import { OpsError, type Operations } from '../lib/ops';
import { BACKUP_ID, BATCH_ID, type Store } from '../lib/store';

export type Deps = { adb: Adb; ops: Operations; store: Store; cache: ExplanationCache; explainer: Explainer; mode: 'mock' | 'adb' };

const Serial = z.object({ serial: z.string().regex(SERIAL) });
const Connect = z.object({ host: z.string().min(1).max(260) });
const Packages = z.object({ packages: z.array(z.string().regex(PACKAGE)).min(1).max(50), confirmCaution: z.boolean().optional() });
const Explain = z.object({ packages: z.array(z.string().regex(PACKAGE)).max(500).optional(), refresh: z.boolean().optional() });

export function buildServer(deps: Deps): FastifyInstance {
  const app = Fastify({ logger: false, bodyLimit: 64 * 1024 });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof OpsError || err instanceof AdbError) return reply.code(err.status).send({ error: err.message });
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ error: (err as Error).message });
    return reply.code(502).send({ error: (err as Error).message || 'Something went wrong talking to the TV.' });
  });

  const serialOf = (params: unknown) => {
    const p = Serial.safeParse(params);
    if (!p.success) throw new OpsError('Not a valid device serial.');
    return p.data.serial;
  };

  app.get('/health', async () => ({ ok: true, mode: deps.mode, explainer: deps.explainer.name }));

  app.get('/api/devices', async () => deps.adb.devices());

  app.post('/api/devices/connect', async (req, reply) => {
    const b = Connect.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Send {"host": "192.168.1.50"} or "host:port".' });
    const r = await deps.adb.connect(b.data.host.trim());
    return r.ok ? r : reply.code(502).send({ error: r.message });
  });

  app.get('/api/devices/:serial', async (req) => deps.adb.info(serialOf(req.params)));

  app.get('/api/devices/:serial/packages', async (req) => {
    const serial = serialOf(req.params);
    const [info, packages] = await Promise.all([deps.adb.info(serial), deps.ops.rated(serial)]);
    return { device: info, packages };
  });

  /** Explains packages not explained yet (or the ones named), in batches, and returns the rated list. */
  app.post('/api/devices/:serial/explain', async (req, reply) => {
    const serial = serialOf(req.params);
    const b = Explain.safeParse(req.body ?? {});
    if (!b.success) return reply.code(400).send({ error: 'Send {"packages": [...]} or an empty body.' });
    const [info, all] = await Promise.all([deps.adb.info(serial), deps.adb.packages(serial)]);
    const known = deps.cache.get(serial);
    const wanted = b.data.packages ? new Set(b.data.packages) : null;
    const todo = all.filter((p) => (wanted ? wanted.has(p.name) : true) && (b.data.refresh || !known.has(p.name)));
    if (todo.length) {
      const got = await explainAll(deps.explainer, { device: { manufacturer: info.manufacturer, model: info.model, android: info.android }, packages: todo.map(({ name, system }) => ({ name, system })) });
      deps.cache.put(serial, got);
    }
    return { device: info, explained: todo.length, packages: await deps.ops.rated(serial) };
  });

  app.post('/api/devices/:serial/disable', async (req, reply) => {
    const serial = serialOf(req.params);
    const b = Packages.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Send {"packages": ["com.example.app"], "confirmCaution": true}.' });
    return deps.ops.disable(serial, b.data.packages, { confirmCaution: b.data.confirmCaution });
  });

  app.post('/api/devices/:serial/restore', async (req, reply) => {
    const serial = serialOf(req.params);
    const b = Packages.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Send {"packages": ["com.example.app"]}.' });
    return deps.ops.restore(serial, b.data.packages);
  });

  app.get('/api/log', async (req) => {
    const q = z.object({ serial: z.string().regex(SERIAL).optional() }).safeParse(req.query);
    return deps.store.log({ serial: q.success ? q.data.serial : undefined, limit: 500 });
  });

  app.post<{ Params: { batch: string } }>('/api/log/:batch/undo', async (req, reply) => {
    if (!BATCH_ID.test(req.params.batch)) return reply.code(400).send({ error: 'Not a batch id.' });
    return deps.ops.undo(req.params.batch);
  });

  app.get('/api/backups', async () => deps.store.listBackups());

  app.get<{ Params: { id: string } }>('/api/backups/:id', async (req, reply) => {
    const b = BACKUP_ID.test(req.params.id) ? await deps.store.getBackup(req.params.id) : null;
    return b ?? reply.code(404).send({ error: 'Backup not found.' });
  });

  app.post<{ Params: { id: string } }>('/api/backups/:id/restore', async (req, reply) => {
    if (!BACKUP_ID.test(req.params.id)) return reply.code(400).send({ error: 'Not a backup id.' });
    return deps.ops.restoreBackup(req.params.id);
  });

  return app;
}

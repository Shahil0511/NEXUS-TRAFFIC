/**
 * The reference snippets (docs/snippets/express-cjs.js and express-esm.ts) RUN inside real Express 4
 * and Express 5 apps: nested routers whose errors are answered by an app-level error handler must keep
 * their full route template (the 2026-12-17 audit: ClickPOST errors filed as "GET /logistic-ops").
 *
 * WHY here and not in @nexus/node: this package already carries both Express majors as dev
 * dependencies. The snippets live outside rootDir, so they are loaded at runtime by path.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import express5 from 'express';
import express4 from 'express4';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SNIPPETS_DIR = path.resolve(__dirname, '../../../docs/snippets');

interface SnippetEvent {
  method: string;
  path: string;
  routeTemplate?: string;
  status: number;
  errorCode?: string;
}

interface Snippet {
  nexusMiddleware(options: { client: unknown; basePath?: string; trustProxyHops: number }): unknown;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ExpressFactory = (() => any) & { Router: () => any };
type Next = (err?: unknown) => void;
type Res = { locals: Record<string, unknown>; status: (n: number) => { json: (b: unknown) => void } };

const FLAVOURS: Array<[string, ExpressFactory]> = [
  ['express 5', express5 as unknown as ExpressFactory],
  ['express 4', express4 as unknown as ExpressFactory],
];

async function loadSnippets(): Promise<Array<[string, Snippet]>> {
  const cjs = createRequire(__filename)(path.join(SNIPPETS_DIR, 'express-cjs.js')) as Snippet;
  const esm = (await import(pathToFileURL(path.join(SNIPPETS_DIR, 'express-esm.ts')).href)) as Snippet;
  return [
    ['express-cjs.js', cjs],
    ['express-esm.ts', esm],
  ];
}

const fail = (status: number, code: string) => Object.assign(new Error('x'), { status, code });

/** /logistic-ops (level 1) → /shipments (level 2), answered by an app-level error handler. */
function nestedApp(express: ExpressFactory, snippet: Snippet) {
  const events: SnippetEvent[] = [];
  const client = { track: (event: SnippetEvent) => events.push(event) };
  const app = express();
  app.use(snippet.nexusMiddleware({ client, basePath: '/clickpost', trustProxyHops: 1 }));
  const shipments = express.Router();
  const validate = (_req: unknown, _res: unknown, next: Next) => next(fail(422, 'VALIDATION_ERROR'));
  shipments.get('/:shipmentId', (_req: unknown, _res: unknown, next: Next) => next(fail(500, 'DB_ERROR')));
  shipments.post('/:shipmentId/compare', validate, (_req: unknown, res: Res) => res.status(200).json({}));
  shipments.get('/:shipmentId/ok', (_req: unknown, res: Res) => res.status(200).json({}));
  const ops = express.Router();
  ops.use('/shipments', shipments);
  app.use('/logistic-ops', ops);
  app.use((err: { status: number; code: string }, _req: unknown, res: Res, _next: Next) => {
    res.locals['errorCode'] = err.code;
    res.status(err.status).json({ error: err.code });
  });
  return { app, events };
}

beforeEach(() => {
  vi.stubEnv('NEXUS_RELEASE', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each(FLAVOURS)('reference snippets on %s', (_flavour, express) => {
  it.each([
    ['a handler next(err)', 'get', '/logistic-ops/shipments/SH-98765', 500, '/clickpost/logistic-ops/shipments/:shipmentId'],
    ['a validator next(err)', 'post', '/logistic-ops/shipments/SH-1/compare', 422, '/clickpost/logistic-ops/shipments/:shipmentId/compare'],
    ['success (unchanged)', 'get', '/logistic-ops/shipments/SH-1/ok', 200, '/clickpost/logistic-ops/shipments/:shipmentId/ok'],
  ])('%s keeps the full template, params not values', async (_label, method, url, status, template) => {
    for (const [name, snippet] of await loadSnippets()) {
      const { app, events } = nestedApp(express, snippet);
      await (request(app) as unknown as Record<string, (p: string) => request.Test>)[method]!(url).expect(status);
      await vi.waitFor(() => expect(events, name).toHaveLength(1));
      expect(events[0], name).toMatchObject({ status, routeTemplate: template, path: `/clickpost${url}` });
      expect(events[0]!.routeTemplate, name).not.toMatch(/SH-/);
    }
  });

  it('a method outside the contract is not recorded and still reaches the app', async () => {
    for (const [name, snippet] of await loadSnippets()) {
      const { app, events } = nestedApp(express, snippet);
      app.propfind?.('/dav', (_req: unknown, res: Res) => res.status(207).json({}));
      await request(app).propfind('/dav').expect(207);
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(events, name).toEqual([]);
    }
  });
});

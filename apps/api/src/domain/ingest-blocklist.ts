/**
 * Server routes we do NOT store (ADR 0020): the event is validated, then dropped before any insert,
 * counter, rejection or live-feed entry — it leaves no trace in the database or the dashboard.
 * One entry = one app (slug) + HTTP method + route. Add an entry here to block another route.
 * @see ../services/ingest.service.ts IngestService.prepare (the only caller)
 */
import type { HttpMethod } from '@nexus/shared';

import type { ApiRequestInsert } from './inserts';

interface BlockedServerRoute {
  appSlug: string;
  method: HttpMethod;
  /** Matched against the stored route template AND the stored path (exact, no query string). */
  route: string;
}

export const BLOCKED_SERVER_ROUTES: readonly BlockedServerRoute[] = [
  { appSlug: 'nexus-portal', method: 'POST', route: '/api/assure' },
];

/** WHY: one yes/no for "is this enriched server event on the do-not-store list?". */
export function isBlockedServerRoute(appSlug: string, row: Pick<ApiRequestInsert, 'method' | 'routeTemplate' | 'path'>): boolean {
  return BLOCKED_SERVER_ROUTES.some(
    (blocked) =>
      blocked.appSlug === appSlug &&
      blocked.method === row.method &&
      (blocked.route === row.routeTemplate || blocked.route === row.path),
  );
}

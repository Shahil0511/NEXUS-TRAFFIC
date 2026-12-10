/**
 * Server events we do NOT store: the event is validated, then dropped before any insert, counter,
 * rejection or live-feed entry — it leaves no trace in the database or the dashboard.
 * Two lists, one question (isBlockedServerRoute):
 * - BLOCKED_SERVER_ROUTES (ADR 0020): one app + HTTP method + route, e.g. a machine-to-machine call.
 * - BOT_PROBE_APPS (ADR 0021): apps whose calls that hit NO route (404 / 405) without a verified person
 *   are bot / scanner probes (`/.env`, `/.git/config`, `/wp-admin/…`, spam URLs) — thousands of
 *   paths, so they are matched by outcome, not listed one by one.
 * And one count-only rule (isAnonymousHit, ADR 0022): in ANONYMOUS_HIT_APPS every OTHER call without a
 * verified person (sign-in pages, logout, background calls) is not stored either, but counted as a hit
 * (AnonymousHitRepository), so the dashboard can say it happened without adding it to any total.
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

/** Apps whose anonymous calls to a route that does not exist are dropped (ADR 0021). */
export const BOT_PROBE_APPS: readonly string[] = ['nexus-portal'];

/** Apps whose calls without a verified person are only counted, never stored (ADR 0022). */
export const ANONYMOUS_HIT_APPS: readonly string[] = ['nexus-portal'];

/** "No such route" (404) and "no such method on this route" (405): what a probe gets back. */
export const BOT_PROBE_STATUS_CODES: readonly number[] = [404, 405];

type BlockableRow = Pick<
  ApiRequestInsert,
  'method' | 'routeTemplate' | 'path' | 'statusCode' | 'userKey'
>;

/** WHY: one yes/no for "is this enriched server event on the do-not-store list?". */
export function isBlockedServerRoute(appSlug: string, row: BlockableRow): boolean {
  return isListedRoute(appSlug, row) || isBotProbe(appSlug, row);
}

/** The exact app + method + route entries (ADR 0020). */
function isListedRoute(appSlug: string, row: BlockableRow): boolean {
  return BLOCKED_SERVER_ROUTES.some(
    (blocked) =>
      blocked.appSlug === appSlug &&
      blocked.method === row.method &&
      (blocked.route === row.routeTemplate || blocked.route === row.path),
  );
}

/**
 * A probe (ADR 0021): an app on BOT_PROBE_APPS answered 404 / 405 and no verified person made the
 * call. A signed-in person's 404 is kept: a broken link in the app is worth seeing.
 */
function isBotProbe(appSlug: string, row: BlockableRow): boolean {
  return (
    BOT_PROBE_APPS.includes(appSlug) &&
    row.userKey === null &&
    BOT_PROBE_STATUS_CODES.includes(row.statusCode)
  );
}

/**
 * WHY: "count it, do not store it" (ADR 0022). Asked AFTER isBlockedServerRoute, so a bot probe is
 * dropped without becoming a hit. True for any call of an ANONYMOUS_HIT_APPS app that no verified
 * person made (`userKey` null: sign-in pages, logout, calls the app makes on its own).
 */
export function isAnonymousHit(appSlug: string, row: Pick<ApiRequestInsert, 'userKey'>): boolean {
  return ANONYMOUS_HIT_APPS.includes(appSlug) && row.userKey === null;
}

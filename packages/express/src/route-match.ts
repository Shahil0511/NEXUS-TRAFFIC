/**
 * The `req.baseUrl` of the moment Express matched a route.
 *
 * WHY: Express builds `req.baseUrl` while it walks into nested routers and RESTORES it while it walks
 * back out. When a handler or validator calls `next(err)` inside a nested router, the app-level error
 * middleware answers with `req.baseUrl` back at '' (or the parent mount) while `req.route` still points
 * at the matched route — so `baseUrl + route.path` read at `finish` files the error under the wrong
 * template (`GET /:id` instead of `GET /api/stores/:id`). Express 4's router and Express 5's `router`
 * package both ASSIGN `req.route = route` right before the route runs, while `req.baseUrl` is still
 * the matched router's mount: an accessor on `req.route` snapshots it at exactly that moment.
 */
import type { NexusRequestLike } from './types';

/** What the accessor saw when Express last assigned `req.route`. */
export interface RouteMatch {
  route: unknown;
  baseUrl: string | undefined;
}

/** Holds the latest RouteMatch of one request (undefined until a route matched). */
export interface RouteMatchRecorder {
  current: RouteMatch | undefined;
}

/**
 * Wraps `req.route` in an accessor that keeps its value and records `req.baseUrl` on every assignment.
 * Returns undefined (→ the caller falls back to `req.baseUrl` at finish) when `req.route` is already an
 * accessor or cannot be redefined. NEVER throws; reading and writing `req.route` behave as before.
 */
export function recordRouteMatches(req: NexusRequestLike): RouteMatchRecorder | undefined {
  try {
    const existing = Object.getOwnPropertyDescriptor(req, 'route');
    if (existing && (!existing.configurable || existing.get || existing.set)) return undefined;
    const recorder: RouteMatchRecorder = { current: undefined };
    let route: unknown = req.route;
    Object.defineProperty(req, 'route', {
      configurable: true,
      enumerable: true,
      get: () => route,
      set: (value: unknown) => {
        route = value;
        recorder.current = { route: value, baseUrl: req.baseUrl };
      },
    });
    return recorder;
  } catch {
    return undefined;
  }
}

/** The base URL that belongs to `req.route`: the snapshot when it matches the current route, else `req.baseUrl`. */
export function matchedBaseUrl(req: NexusRequestLike, match: RouteMatch | undefined): string | undefined {
  return match !== undefined && match.route === req.route ? match.baseUrl : req.baseUrl;
}

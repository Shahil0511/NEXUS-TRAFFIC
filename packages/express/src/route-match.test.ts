import { describe, expect, it } from 'vitest';

import { routeTemplateOf } from './build-event';
import { matchedBaseUrl, recordRouteMatches } from './route-match';
import type { NexusRequestLike } from './types';

const request = (overrides: Partial<NexusRequestLike> = {}): NexusRequestLike => ({
  method: 'GET',
  headers: {},
  ...overrides,
});

describe('recordRouteMatches', () => {
  it('snapshots baseUrl when route is assigned; reading route is unchanged', () => {
    const req = request({ baseUrl: '' });
    const recorder = recordRouteMatches(req)!;
    expect(recorder.current).toBeUndefined();
    req.baseUrl = '/api/stores';
    const route = { path: '/:id' };
    req.route = route;
    req.baseUrl = ''; // Express unwinds the nested router
    expect(req.route).toBe(route);
    expect(recorder.current).toEqual({ route, baseUrl: '/api/stores' });
    expect(routeTemplateOf(req, '', recorder.current)).toBe('/api/stores/:id');
    expect(routeTemplateOf(req, '')).toBe('/:id'); // the old reading, for contrast
  });

  it('keeps a route value that was already set', () => {
    const route = { path: '/x' };
    const req = request({ route });
    recordRouteMatches(req);
    expect(req.route).toBe(route);
  });

  it('gives up (undefined) on an accessor or a non-configurable route, and never throws', () => {
    const withAccessor = request();
    Object.defineProperty(withAccessor, 'route', { configurable: true, get: () => undefined, set: () => undefined });
    expect(recordRouteMatches(withAccessor)).toBeUndefined();
    const locked = request();
    Object.defineProperty(locked, 'route', { configurable: false, writable: true, value: undefined });
    expect(recordRouteMatches(locked)).toBeUndefined();
    expect(recordRouteMatches(Object.freeze(request()))).toBeUndefined();
  });
});

describe('matchedBaseUrl', () => {
  it('uses the snapshot only for the route it was taken for', () => {
    const route = { path: '/:id' };
    const req = request({ route, baseUrl: '' });
    expect(matchedBaseUrl(req, { route, baseUrl: '/api' })).toBe('/api');
    expect(matchedBaseUrl(req, { route: { path: '/other' }, baseUrl: '/api' })).toBe('');
    expect(matchedBaseUrl(req, undefined)).toBe('');
  });
});

import { describe, expect, it } from 'vitest';

import { isBlockedServerRoute } from './ingest-blocklist';

const row = (method: 'GET' | 'POST', routeTemplate: string, path = routeTemplate) => ({ method, routeTemplate, path });

describe('isBlockedServerRoute', () => {
  it('blocks POST /api/assure of nexus-portal', () => {
    expect(isBlockedServerRoute('nexus-portal', row('POST', '/api/assure'))).toBe(true);
  });

  it('matches by the stored path too', () => {
    expect(isBlockedServerRoute('nexus-portal', row('POST', '/api/:resource', '/api/assure'))).toBe(true);
  });

  it('does not block another app, another method or another route', () => {
    expect(isBlockedServerRoute('ebo-sales', row('POST', '/api/assure'))).toBe(false);
    expect(isBlockedServerRoute('nexus-portal', row('GET', '/api/assure'))).toBe(false);
    expect(isBlockedServerRoute('nexus-portal', row('POST', '/api/assure/:id', '/api/assure/42'))).toBe(false);
    expect(isBlockedServerRoute('nexus-portal', row('POST', '/api/login'))).toBe(false);
  });
});

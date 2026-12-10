import { describe, expect, it } from 'vitest';

import { isAnonymousHit, isBlockedServerRoute } from './ingest-blocklist';

const PERSON = Buffer.alloc(32, 1);

const row = (
  method: 'GET' | 'POST',
  routeTemplate: string,
  path = routeTemplate,
  statusCode = 200,
  userKey: Buffer | null = null,
) => ({ method, routeTemplate, path, statusCode, userKey });

describe('isBlockedServerRoute — listed routes (ADR 0020)', () => {
  it('blocks POST /api/assure of nexus-portal', () => {
    expect(isBlockedServerRoute('nexus-portal', row('POST', '/api/assure'))).toBe(true);
  });

  it('matches by the stored path too', () => {
    expect(isBlockedServerRoute('nexus-portal', row('POST', '/api/:resource', '/api/assure'))).toBe(
      true,
    );
  });

  it('does not block another app, another method or another route', () => {
    expect(isBlockedServerRoute('ebo-sales', row('POST', '/api/assure'))).toBe(false);
    expect(isBlockedServerRoute('nexus-portal', row('GET', '/api/assure'))).toBe(false);
    expect(
      isBlockedServerRoute('nexus-portal', row('POST', '/api/assure/:id', '/api/assure/42')),
    ).toBe(false);
    expect(isBlockedServerRoute('nexus-portal', row('POST', '/api/login'))).toBe(false);
  });
});

describe('isBlockedServerRoute — bot probes (ADR 0021)', () => {
  it.each([
    ['GET', '/.env', 404],
    ['GET', '/.git/config', 404],
    ['GET', '/wp-admin/admin-ajax.php', 404],
    ['GET', '/programa-de-afiliados', 404],
    ['POST', '/', 405],
  ] as const)('drops anonymous %s %s answered %i in nexus-portal', (method, path, status) => {
    expect(isBlockedServerRoute('nexus-portal', row(method, path, path, status))).toBe(true);
  });

  it("keeps a signed-in person's 404 (a broken link is worth seeing)", () => {
    expect(isBlockedServerRoute('nexus-portal', row('GET', '/.env', '/.env', 404, PERSON))).toBe(
      false,
    );
  });

  it('keeps real anonymous outcomes: sign-in pages, refused and failed calls', () => {
    for (const status of [200, 302, 400, 401, 403, 500, 503]) {
      expect(isBlockedServerRoute('nexus-portal', row('GET', '/login', '/login', status))).toBe(
        false,
      );
    }
  });

  it('applies to the listed apps only', () => {
    expect(isBlockedServerRoute('ebo-sales', row('GET', '/.env', '/.env', 404))).toBe(false);
  });
});

describe('isAnonymousHit (ADR 0022)', () => {
  it('counts every call of nexus-portal without a verified person', () => {
    expect(isAnonymousHit('nexus-portal', { userKey: null })).toBe(true);
  });

  it("keeps a verified person's call and every other app's call", () => {
    expect(isAnonymousHit('nexus-portal', { userKey: PERSON })).toBe(false);
    expect(isAnonymousHit('ebo-sales', { userKey: null })).toBe(false);
  });
});

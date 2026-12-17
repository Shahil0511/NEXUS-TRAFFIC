import { isVerhoeffValid, PII_IDENTIFIER_REDACTION, TOOL_NAME_PATTERN } from '@nexus/shared';
import { describe, expect, it } from 'vitest';

import { invalidAadhaar, verhoeffAadhaar } from '../../test/ingest-fixtures';
import { PiiScrubber } from './pii.scrubber';

const scrubber = new PiiScrubber();
const AADHAAR = verhoeffAadhaar();
const SPACED_AADHAAR = `${AADHAAR.slice(0, 4)} ${AADHAAR.slice(4, 8)} ${AADHAAR.slice(8)}`;

describe('PiiScrubber.scrubPathLike (strict)', () => {
  it.each([
    ['/users/amit@libas.in/orders', '/users/:email/orders', ['email']],
    ['/users/a%40b.com', '/users/:email', ['email']],
    ['/pan/ABCPE1234F', '/pan/:pan', ['pan']],
    ['/pan/abcpe1234f/x', '/pan/:pan/x', ['pan']],
    ['/gst/27AAPFU0939F1ZV', '/gst/:gstin', ['gstin']],
    ['/call/+91 9876543210', '/call/:phone', ['phone']],
    ['/call/%2B919876543210', '/call/:phone', ['phone']],
    ['/call/+91-98765-43210', '/call/:phone', ['phone']],
    [`/kyc/${SPACED_AADHAAR.replace(/ /g, '-')}`, '/kyc/:aadhaar', ['aadhaar']],
  ])('%s → %s', (input, value, kinds) => {
    expect(scrubber.scrubPathLike(input)).toEqual({ value, kinds });
  });

  it.each([
    // a bare 10-digit id is NOT PII in pass 1 (it is caught by the segment pass on the stored path)
    ['/orders/9876543210'],
    [`/orders/${AADHAAR}`],
    ['/orders/5f0c1e2a-9b8d-4c7e-8f6a-1b2c3d4e5f60'],
    ['/tools/audits.export-csv'],
    // GSTIN-shaped but the checksum fails; PAN-shaped segments embedded in longer tokens
    ['/gst/27AAPFU0939F1ZX'],
    ['/x/XABCPE1234F'],
  ])('%s is untouched', (input) => {
    expect(scrubber.scrubPathLike(input)).toEqual({ value: input, kinds: [] });
  });

  it('a token is never longer than the match it replaces', () => {
    const input = '/a/x@y.co/ABCPE1234F/+919876543210';
    expect(scrubber.scrubPathLike(input).value.length).toBeLessThanOrEqual(input.length);
  });
});

describe('strict Aadhaar vs UUIDs (path-like fields and opaque ids)', () => {
  // Middle groups all digits. Each 4-4-4 digit window marked below passes Verhoeff, so the strict
  // rule alone would redact it as an Aadhaar.
  const DIGIT_UUIDS = [
    '3f9c2b1e-2345-4002-8000-a1b2c3d4e5f6', // groups 2-3-4 (2345-4002-8000)
    'c0ffee11-abcd-4005-9123-6000ab12cd34', // groups 3-4 + head of 5 (4005-9123-6000)
    'abcd2008-5678-4321-89ab-0123456789ef', // tail of 1 + groups 2-3 (2008-5678-4321)
    '7d1e9a04-1234-4567-8901-234567890123', // every group after the first is digits (no window starts 2-9 here)
  ];
  const REAL_DASHED = `${AADHAAR.slice(0, 4)}-${AADHAAR.slice(4, 8)}-${AADHAAR.slice(8)}`;
  const REAL_ENCODED = `${AADHAAR.slice(0, 4)}%20${AADHAAR.slice(4, 8)}%20${AADHAAR.slice(8)}`;

  it('the fixtures really pass Verhoeff in a digit window (the bug they reproduce)', () => {
    expect(isVerhoeffValid('234540028000')).toBe(true);
    expect(isVerhoeffValid('400591236000')).toBe(true);
    expect(isVerhoeffValid('200856784321')).toBe(true);
  });

  it.each(DIGIT_UUIDS)('a uuid with digit groups is not an Aadhaar: %s', (uuid) => {
    for (const input of [`/orders/${uuid}`, `/orders/${uuid.toUpperCase()}/items`, `/a/${uuid}?x=1`]) {
      expect(scrubber.scrubPathLike(input), input).toEqual({ value: input, kinds: [] });
    }
    expect(scrubber.scrubOpaqueId(uuid)).toEqual({ value: uuid, kinds: [] });
    expect(scrubber.scrubOpaqueId(`req-${uuid}`)).toEqual({ value: `req-${uuid}`, kinds: [] });
  });

  it('random v4 uuids with all-digit middle groups are never flagged (seeded, so repeatable)', () => {
    let seed = 20261217; // mulberry32
    const next = (n: number) => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) % n;
    };
    const hex = '0123456789abcdef';
    const digits = (n: number) => Array.from({ length: n }, () => String(next(10))).join('');
    const hexes = (n: number) => Array.from({ length: n }, () => hex[next(16)]).join('');
    let wouldHaveBeenFlagged = 0;
    for (let i = 0; i < 500; i += 1) {
      const [g2, g3, g4] = [digits(4), `4${digits(3)}`, `${8 + (i % 2)}${digits(3)}`];
      const uuid = `${hexes(8)}-${g2}-${g3}-${g4}-${hexes(12)}`;
      if (/^[2-9]/.test(g2) && isVerhoeffValid(`${g2}${g3}${g4}`)) wouldHaveBeenFlagged += 1;
      expect(scrubber.scrubOpaqueId(uuid).kinds, uuid).toEqual([]);
      expect(scrubber.scrubPathLike(`/x/${uuid}`).kinds, uuid).toEqual([]);
    }
    expect(wouldHaveBeenFlagged).toBeGreaterThan(10); // the sample really contains Verhoeff-valid windows
  });

  it.each([
    [`/kyc/${REAL_DASHED}`, '/kyc/:aadhaar'],
    [`/kyc/${REAL_ENCODED}`, '/kyc/:aadhaar'],
    [`/kyc/name ${REAL_DASHED}`, '/kyc/name :aadhaar'],
    [`/kyc/a%2F${REAL_DASHED}/x`, '/kyc/a%2F:aadhaar/x'],
    [`/kyc/a%3A${REAL_DASHED}`, '/kyc/a%3A:aadhaar'],
    [`/kyc/${REAL_DASHED}/3f9c2b1e-2345-4002-8000-a1b2c3d4e5f6`, '/kyc/:aadhaar/3f9c2b1e-2345-4002-8000-a1b2c3d4e5f6'],
  ])('a real Aadhaar in a path is still found: %s', (input, value) => {
    expect(scrubber.scrubPathLike(input)).toEqual({ value, kinds: ['aadhaar'] });
  });

  it('a real Aadhaar in a request id is still found, also next to a uuid-like prefix', () => {
    expect(scrubber.scrubOpaqueId(`kyc-${REAL_DASHED}`).kinds).toEqual(['aadhaar']);
    expect(scrubber.scrubOpaqueId(REAL_DASHED).kinds).toEqual(['aadhaar']);
    // 8 hex + '-' + the number: not a uuid (no 12-hex tail), so it is still an Aadhaar
    expect(scrubber.scrubOpaqueId(`abcdef12-${REAL_DASHED}`).kinds).toEqual(['aadhaar']);
  });
});

describe('PiiScrubber.scrubText (free text)', () => {
  it.each([
    ['call 9876543210 now', 'call :phone now', ['phone']],
    ['call 09876543210', 'call :phone', ['phone']],
    ['+91-9876543210', ':phone', ['phone']],
    [`aadhaar ${AADHAAR}`, 'aadhaar :aadhaar', ['aadhaar']],
    [`aadhaar ${SPACED_AADHAAR}`, 'aadhaar :aadhaar', ['aadhaar']],
    ['mail me: a.b@libas.in', 'mail me: :email', ['email']],
    ['PAN ABCPE1234F and 9876543210', 'PAN :pan and :phone', ['pan', 'phone']],
    ['Call 98765 43210', 'Call :phone', ['phone']],
    ['+91 98765 43210', ':phone', ['phone']],
    ['+91-98765-43210', ':phone', ['phone']],
    ['wa.me/919876543210', 'wa.me/:phone', ['phone']],
  ])('%s → %s', (input, value, kinds) => {
    expect(scrubber.scrubText(input)).toEqual({ value, kinds });
  });

  it.each([['Save order'], ['order 12345'], [invalidAadhaar()], ['5f0c1e2a-9b8d-4c7e-8f6a-1b2c3d4e5f60'], ['2026.11.18-a1b2c3d']])(
    '%s is untouched',
    (input) => {
      expect(scrubber.scrubText(input)).toEqual({ value: input, kinds: [] });
    },
  );
});

describe('PiiScrubber.scrubOpaqueId (request_id, release)', () => {
  it.each([['a1b2c3d4e5f6a7b89876543210abcdef'], ['5f0c1e2a-9b8d-4c7e-8f6a-9876543210ab'], ['2026.11.18-a1b2c3d']])(
    '%s is kept (a digit run inside an opaque id is not a mobile)',
    (input) => {
      expect(scrubber.scrubOpaqueId(input)).toEqual({ value: input, kinds: [] });
    },
  );

  it('still finds a PAN or a +91 phone', () => {
    expect(scrubber.scrubOpaqueId('ABCPE1234F').kinds).toEqual(['pan']);
    expect(scrubber.scrubOpaqueId('req-+919876543210').kinds).toEqual(['phone']);
  });
});

describe('PiiScrubber.scrubIdentifier', () => {
  it('replaces with `redacted` and keeps TOOL_NAME_PATTERN', () => {
    const result = scrubber.scrubIdentifier('call-9876543210');
    expect(result).toEqual({ value: `call-${PII_IDENTIFIER_REDACTION}`, kinds: ['phone'] });
    expect(result.value).toMatch(TOOL_NAME_PATTERN);
  });

  it('leaves normal tool names alone', () => {
    expect(scrubber.scrubIdentifier('audits.export-csv')).toEqual({ value: 'audits.export-csv', kinds: [] });
  });
});

describe('PiiScrubber.scrubStoredPathSegments (pass 2)', () => {
  it('replaces a whole bare-mobile segment', () => {
    expect(scrubber.scrubStoredPathSegments('/customers/9876543210')).toEqual({
      value: '/customers/:phone',
      kinds: ['phone'],
    });
  });

  it('replaces a Verhoeff-valid 12-digit segment', () => {
    expect(scrubber.scrubStoredPathSegments(`/kyc/${AADHAAR}/x`)).toEqual({
      value: '/kyc/:aadhaar/x',
      kinds: ['aadhaar'],
    });
  });

  it.each([['/orders/1234567890'], [`/kyc/${invalidAadhaar()}`], ['/orders/98765432101'], ['/a/x9876543210']])(
    '%s is untouched',
    (input) => {
      expect(scrubber.scrubStoredPathSegments(input)).toEqual({ value: input, kinds: [] });
    },
  );
});

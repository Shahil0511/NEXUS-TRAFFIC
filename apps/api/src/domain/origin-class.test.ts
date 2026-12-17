import { ORIGIN_CLASS_VALUES, type OriginClass } from '@nexus/shared';
import { describe, expect, it } from 'vitest';

import { originClassOf } from './origin-class';

const PUBLIC = 'https://nexus.libas.in';

describe('originClassOf', () => {
  it.each([
    ['Origin: null', 'null', null, 'null'],
    ['no Origin, no Referer', undefined, null, 'absent'],
    ['exactly PUBLIC_ORIGIN', 'https://nexus.libas.in', 'https://nexus.libas.in', 'sameOrigin'],
    ['PUBLIC_ORIGIN host, upper case', 'HTTPS://NEXUS.LIBAS.IN', 'HTTPS://NEXUS.LIBAS.IN', 'sameOrigin'],
    ['PUBLIC_ORIGIN host over http', 'http://nexus.libas.in', 'http://nexus.libas.in', 'sameHostHttp'],
    ['PUBLIC_ORIGIN host over http on a port', 'http://nexus.libas.in:8080', 'http://nexus.libas.in:8080', 'sameHostHttp'],
    ['PUBLIC_ORIGIN host on another port', 'https://nexus.libas.in:8443', 'https://nexus.libas.in:8443', 'sameHostOtherPort'],
    ['localhost', 'http://localhost:3000', 'http://localhost:3000', 'loopback'],
    ['127.0.0.1', 'http://127.0.0.1:5173', 'http://127.0.0.1:5173', 'loopback'],
    ['[::1]', 'http://[::1]:3000', 'http://[::1]:3000', 'loopback'],
    ['a *.local name', 'http://laptop.local', 'http://laptop.local', 'loopback'],
    ['10.x', 'http://10.150.0.5:3001', 'http://10.150.0.5:3001', 'privateIp'],
    ['192.168.x', 'http://192.168.1.20', 'http://192.168.1.20', 'privateIp'],
    ['172.16.x', 'https://172.20.3.4', 'https://172.20.3.4', 'privateIp'],
    ['IPv6 unique-local', 'http://[fd00::1]', 'http://[fd00::1]', 'privateIp'],
    ['a public IP', 'http://8.8.8.8', 'http://8.8.8.8', 'other'],
    ['another site', 'https://evil.example', 'https://evil.example', 'other'],
    ['a subdomain of the public host', 'https://x.nexus.libas.in', 'https://x.nexus.libas.in', 'other'],
    ['an unparsable origin', 'not a url', 'not a url', 'other'],
  ] as [string, string | undefined, string | null, OriginClass][])(
    '%s → %s',
    (_label, header, compared, expected) => {
      expect(originClassOf(header, compared, PUBLIC)).toBe(expected);
    },
  );

  it('an absent Origin classifies the Referer origin the guard compared', () => {
    expect(originClassOf(undefined, 'http://localhost:3000', PUBLIC)).toBe('loopback');
    expect(originClassOf('', 'https://nexus.libas.in', PUBLIC)).toBe('sameOrigin');
  });

  it('always returns one of ORIGIN_CLASS_VALUES', () => {
    for (const compared of [null, '', 'x', 'https://a.b', 'ftp://nexus.libas.in']) {
      expect(ORIGIN_CLASS_VALUES).toContain(originClassOf(undefined, compared, PUBLIC));
    }
  });
});

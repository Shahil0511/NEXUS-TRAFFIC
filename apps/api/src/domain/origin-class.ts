/**
 * The CLASS of a refused browser page origin (ORIGIN_CLASS_VALUES), measured against the collector's
 * PUBLIC_ORIGIN. Pure, no I/O. Stored as the schema_path of an ORIGIN_NOT_ALLOWED rejection row
 * (ORIGIN_CLASS_SCHEMA_PATHS) — the origin text itself is NEVER stored or logged.
 * @see ../http/middleware/rejection-recorder.middleware.ts
 * @see ../http/middleware/origin-guard.middleware.ts requestOrigin (the origin the guard compared)
 */
import type { OriginClass } from '@nexus/shared';

import { classifyIp } from '../enrichment/ip.anonymizer';
import { isLoopbackHost } from './environment';

/** The `Origin` header value browsers send for an opaque origin (sandboxed iframe, file://). */
const OPAQUE_ORIGIN = 'null';
const IPV6_BRACKETS = /^\[|\]$/g;

function parsed(origin: string): URL | null {
  try {
    return new URL(origin);
  } catch {
    return null;
  }
}

/** Same hostname as PUBLIC_ORIGIN: plain http, another port, or exactly PUBLIC_ORIGIN. */
function sameHostClass(url: URL, publicUrl: URL): OriginClass {
  if (url.protocol === 'http:' && publicUrl.protocol !== 'http:') return 'sameHostHttp';
  return url.origin === publicUrl.origin ? 'sameOrigin' : 'sameHostOtherPort';
}

/**
 * WHY: "1,105 ORIGIN_NOT_ALLOWED" alone cannot say whether a dev page, an http:// link or a sandboxed
 * iframe is refused; the class can, without storing sender-chosen text.
 * `originHeader` is the raw Origin header (only to tell `Origin: null` from a missing one);
 * `comparedOrigin` is what originGuard compared (Origin, else the Referer's origin; null when none);
 * `publicOrigin` is `new URL(env.PUBLIC_ORIGIN).origin`.
 */
export function originClassOf(
  originHeader: string | undefined,
  comparedOrigin: string | null,
  publicOrigin: string,
): OriginClass {
  if (originHeader === OPAQUE_ORIGIN) return 'null';
  if (comparedOrigin === null) return 'absent';
  const url = parsed(comparedOrigin);
  if (url === null) return 'other';
  const publicUrl = parsed(publicOrigin);
  if (publicUrl !== null && url.hostname === publicUrl.hostname) return sameHostClass(url, publicUrl);
  if (isLoopbackHost(url.hostname)) return 'loopback';
  return classifyIp(url.hostname.replace(IPV6_BRACKETS, '')) === 'private' ? 'privateIp' : 'other';
}

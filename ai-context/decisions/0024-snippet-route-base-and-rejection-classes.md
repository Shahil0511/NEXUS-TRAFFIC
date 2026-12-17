# ADR 0024 — Snippet route base on errors, contract-only methods, UUID-safe Aadhaar, rejection classes

- **Status:** accepted (2026-12-17), implemented the same day (see [PROGRESS.md](../PROGRESS.md)). Part of the
  sanitization pass ([ADR 0023](0023-libas-apps-sanitization-pass.md), decision 7: snippet fixes land here first).
- **Context:** the 2026-12-17 production audit found four problems on our side:
  1. errors that a handler or validator passed with `next(err)` inside a nested Express router, answered by an
     app-level error handler, were filed under the wrong route template (ClickPOST errors as `GET /logistic-ops`,
     EBO Audit 422s as `POST /ebo-audit/compare`): Express restores `req.baseUrl` while it unwinds nested routers
     but leaves `req.route` set, and the template was read as `req.baseUrl + req.route.path` at `finish`;
  2. the Express and FastAPI snippets sent any HTTP method, so `PROPFIND` and other non-contract verbs came back
     as `INVALID_EVENT` on `method` (`@nexus/express` already skipped them);
  3. the STRICT Aadhaar rule (`dddd-dddd-dddd`, Verhoeff) matched the digit groups of UUIDs in request ids and
     paths (ebo-leaderboard 3, audit 1);
  4. the two biggest unexplained refusals — browser `ORIGIN_NOT_ALLOWED` (1,105 from nexus-portal) and
     `EVENT_TIME_OUT_OF_RANGE` — said nothing about why (schema_path `''` / `occurredAt`).
- **Decision:**
  1. **Route base snapshot.** The Express middleware (`@nexus/express` `route-match.ts`, and the same code in
     `docs/snippets/express-cjs.js` / `express-esm.ts`) wraps `req.route` in a transparent accessor when it starts
     watching a request; every assignment records `req.baseUrl` at that moment (`recordRouteMatches`).
     `routeTemplateOf` uses that snapshot when it belongs to the current `req.route`, else today's `req.baseUrl`.
     If `req.route` is already an accessor or not configurable, nothing is wrapped (old behaviour). Rebuilding the
     template by trimming `originalUrl` was rejected: wrong for optional params / wildcards and it could copy raw
     ids or emails into the template.
  2. **Contract methods only.** The snippets skip methods outside `HTTP_METHOD_VALUES` before the skip rule, like
     `@nexus/express`. Snippet and SDK versions stay `1.1.0` (`snippets-payload.contract.test.ts` pins them).
  3. **UUID-safe Aadhaar.** `PII_UUID_TOKEN_SOURCE` (shared, 8-4-4-4-12 hex, not inside a longer hex run). In the
     STRICT passes (`scrubPathLike`, `scrubOpaqueId`) an Aadhaar match lying wholly inside such a token is kept as
     is. The Aadhaar source itself is unchanged: boundary lookarounds there were measured to lose real numbers
     after a percent-encoded byte. The free-text pass is unchanged.
  4. **Rejection classes in schema_path, no migration.** `EVENT_TIME_SCHEMA_PATHS` (`occurredAt.future` /
     `occurredAt.past`, from `EventTimeGuard.outOfRangeSide`) and `ORIGIN_CLASS_SCHEMA_PATHS` (`origin.<class>`,
     `ORIGIN_CLASS_VALUES`: null, absent, sameOrigin, sameHostHttp, sameHostOtherPort, loopback, privateIp, other),
     measured against `PUBLIC_ORIGIN` by `domain/origin-class.ts` for the origin originGuard compared. All values
     fit `ingest_rejections_schema_path_check`. The origin text is never stored. `sameOrigin` was added to the
     seven classes of the audit brief so an exact PUBLIC_ORIGIN refusal (an allowed-origins gap) is not hidden in
     `other`. The Integration page shows a plain-English hint under these fields.
- **Consequences:**
  - Apps that vendor a snippet must re-copy it (docs/CHANGELOG.md 2026-12-17); until then their errors keep the
    wrong template and odd verbs keep being refused.
  - Rows written before 2026-12-17 keep `occurredAt` / `''`; the dashboard shows them as before (no hint).
  - Known gap, unchanged on purpose: an Aadhaar right after a `%20` byte (`name%202345-6789-0124`) is not found by
    the strict rule (the `0` of `%20` counts as a preceding digit); it was not found before either.

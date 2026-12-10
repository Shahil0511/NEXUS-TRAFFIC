# ADR 0021 — Bot probes of nexus-portal are not stored

- **Status:** accepted (2026-12-10).
- **Context:** `nexus-portal` is open to the internet, and bots and scanners probe it all the time: `/.env`,
  `/.git/config`, `/index.php`, `/wp-admin/admin-ajax.php`, `/robots.txt`, affiliate spam paths, injection strings.
  A live check on 2026-12-10 (30 days, read-only) found **1,944 different paths and about 5,700 calls**, every one
  answered 404 (or 405 for `POST /`) and none by a verified person. They bloated the Request types list, inflated the
  API call total and made the People list look wrong when people added it up (PROGRESS 2026-12-10). Real routes
  behave differently: their anonymous failures are 400 / 401 / 403 (sign-in, no access), and they have people.
  The owner asked for these probes to be blocked like `/api/assure` (ADR 0020) and for the stored ones to be deleted.
- **Decision:**
  1. The paths change every day, so they are matched by **outcome**, not listed: in an app on `BOT_PROBE_APPS`
     (`apps/api/src/domain/ingest-blocklist.ts`, today only `nexus-portal`), a server event answered with a status in
     `BOT_PROBE_STATUS_CODES` (404, 405) and with **no verified person** (`userKey` null) is a probe.
  2. `isBlockedServerRoute` answers both lists (ADR 0020 routes, these probes), so `IngestService.prepare` keeps one
     call: a probe is dropped silently exactly like a blocked route (no row, no counter, no rejection, no live feed).
  3. A **signed-in person's 404 is kept**: a broken link inside the app is worth seeing. Any other anonymous status
     (200, 302, 400, 401, 403, 5xx) is kept too.
  4. Stored probes are deleted once, by hand, by the owner, with the reviewed statement below (a one-off, not a
     migration — same reasoning as ADR 0020). Deploy this change FIRST, otherwise new probes keep arriving.
  5. The contract (`packages/shared`) is unchanged.
- **Consequences:** an anonymous visitor who mistypes a URL in nexus-portal is not recorded (acceptable: no person,
  no use). To filter probes of another app, add its slug to `BOT_PROBE_APPS` (and a test). An app that answers
  unknown paths with 200 (a single-page-app fallback) is not covered by this rule.

## One-off cleanup (as the table owner, on the production database)

Done on 2026-12-10 for every row before 07:19:58 UTC (6,375 rows, see PROGRESS). Rows stored between then and the
deploy of this change are removed with the same statement.

```sql
-- 1) Preview, read-only: what would be deleted.
SELECT r.status_code, count(*) AS calls, min(r.occurred_at) AS oldest, max(r.occurred_at) AS newest
  FROM traffic.api_requests r
  JOIN traffic.apps a ON a.id = r.app_id
 WHERE a.slug = 'nexus-portal'
   AND r.user_key IS NULL
   AND r.status_code IN (404, 405)
 GROUP BY r.status_code;

SELECT r.method, r.route_template, count(*) AS calls
  FROM traffic.api_requests r
  JOIN traffic.apps a ON a.id = r.app_id
 WHERE a.slug = 'nexus-portal'
   AND r.user_key IS NULL
   AND r.status_code IN (404, 405)
 GROUP BY r.method, r.route_template
 ORDER BY calls DESC
 LIMIT 40;

-- 2) Delete in a transaction; COMMIT only when the DELETE count equals the preview total.
BEGIN;
DELETE FROM traffic.api_requests r
 USING traffic.apps a
 WHERE a.id = r.app_id
   AND a.slug = 'nexus-portal'
   AND r.user_key IS NULL
   AND r.status_code IN (404, 405);
-- COMMIT;   or   ROLLBACK;
```

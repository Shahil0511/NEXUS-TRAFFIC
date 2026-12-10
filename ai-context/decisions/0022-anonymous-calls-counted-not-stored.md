# ADR 0022 — Calls without a verified person in nexus-portal are counted, not stored

- **Status:** accepted (2026-12-10).
- **Context:** after the bot probes were removed (ADR 0021), nexus-portal still sent about 2,200 calls a week with no
  verified person: the sign-in page (`GET /login`, `GET /`), the Microsoft sign-in redirect, logout, and calls the
  portal makes on its own. They were part of every total (Overview, Apps, Request types), so the People list never
  added up to the total. The owner decided (answer "1a, 2a"): do not count them — only show that the hits happened
  — and only for nexus-portal.
- **Decision:**
  1. `ANONYMOUS_HIT_APPS` (`apps/api/src/domain/ingest-blocklist.ts`, today only `nexus-portal`) and `isAnonymousHit`:
     a server event of such an app with no verified person (`userKey` null) is **not stored**. It is asked AFTER
     `isBlockedServerRoute`, so a listed route (ADR 0020) or a bot probe (ADR 0021) is dropped without becoming a
     hit.
  2. Instead, `IngestService` remembers it as a hit (deduped by `eventId` in the batch) and, after the batch is
     committed, adds it to `traffic.anonymous_hits` (migration 0015: app × environment × IST hour → `hits`) with ONE
     statement (`AnonymousHitRepository.increment`). A failure there is logged and never fails the request; a dry run
     counts nothing. Like a blocked route, a hit is not in the response's `accepted` and not in `ingest_counters`.
  3. The table keeps no route, path, person or IP — only how many.
  4. `users.totals` returns `anonymousHits` (`AnonymousHitRepository.countHits`: the hours starting in the window, same
     app and environment filter). The People page closes its sentence with "Not counted: 2,224 calls without a
     signed-in person (i)". It is never added to any total.
  5. Stored rows from before the deploy are moved once, by hand: their hourly counts are added to `anonymous_hits` and
     the rows deleted, in ONE transaction (statement below), so the old hits stay visible.
  6. The contract change is additive (`UserTotalsDto.anonymousHits`).
- **Consequences:**
  - nexus-portal's Overview, Apps and Request types numbers are verified people's calls only.
  - Sign-in failures without a person (an anonymous 400 / 401 / 403) are no longer stored either: the Errors page no
    longer shows them for nexus-portal.
  - Counts are hourly, so a window's edges are matched to the hour.
  - A batch the SDK re-sends after a failure can count its hits twice: they are not deduplicated across batches.
  - To apply this to another app, add its slug to `ANONYMOUS_HIT_APPS` (and a test); to stop, remove it.

## One-off move of the stored rows (as the table owner, AFTER the deploy)

```sql
-- 1) Preview, read-only.
SELECT count(*) AS calls, min(r.occurred_at), max(r.occurred_at)
  FROM traffic.api_requests r JOIN traffic.apps a ON a.id = r.app_id
 WHERE a.slug = 'nexus-portal' AND r.user_key IS NULL;

-- 2) Move: add the hourly counts (bot probes 404 / 405 are not hits), then delete; one transaction.
BEGIN;
INSERT INTO traffic.anonymous_hits (app_id, environment, bucket_hour, hits)
SELECT r.app_id, r.environment,
       date_bin('1 hour', r.occurred_at, TIMESTAMPTZ '2000-01-01T00:00:00+05:30'), count(*)::int
  FROM traffic.api_requests r JOIN traffic.apps a ON a.id = r.app_id
 WHERE a.slug = 'nexus-portal' AND r.user_key IS NULL AND r.status_code NOT IN (404, 405)
 GROUP BY 1, 2, 3
ON CONFLICT (app_id, environment, bucket_hour) DO UPDATE
   SET hits = traffic.anonymous_hits.hits + EXCLUDED.hits;
DELETE FROM traffic.api_requests r USING traffic.apps a
 WHERE a.id = r.app_id AND a.slug = 'nexus-portal' AND r.user_key IS NULL;
-- COMMIT only when the DELETE count equals the preview;   otherwise ROLLBACK;
```

# ADR 0020 — Blocked server routes (do-not-store list)

- **Status:** accepted (2026-11-30).
- **Context:** `POST /api/assure` of `nexus-portal` is a machine-to-machine call (about 9 000 calls a day, no verified
  person). It only added noise to the Request types, Apps and Data health views. The owner asked for it to be removed
  completely: not stored from now on, and the stored rows deleted.
- **Decision:**
  1. A small list in `apps/api/src/domain/ingest-blocklist.ts` (`BLOCKED_SERVER_ROUTES`: app slug + method + route)
     names the server routes we do not store. `isBlockedServerRoute` matches the **enriched** row's `routeTemplate` or
     `path` exactly, for that app and method only.
  2. `IngestService.prepare` calls it after enrichment. A blocked event is **dropped silently**: it is not inserted,
     not counted as accepted or rejected (so `ingest_counters` and the live feed never see it), and the response
     simply omits it. The SDK needs no change and nobody has to redeploy.
  3. Past rows are deleted once, by hand, with a reviewed `DELETE` on `traffic.api_requests` (a one-off, not a
     migration: a migration would run on every database, including other environments' copies).
  4. The contract (`packages/shared`) is unchanged: this is a collector-side policy, not a field or a code.
- **Consequences:** a response's `accepted + duplicates + rejected` can be lower than the number of events sent when a
  blocked route is in the batch. To block another route, add one entry to the list (and a test). To un-block, remove
  it; the route is stored again from then on, but deleted rows do not come back.

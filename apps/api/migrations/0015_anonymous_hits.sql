-- intent: hourly counts of API calls that are NOT stored because no verified person made them, in
--         apps whose anonymous calls are only counted (ADR 0022, ANONYMOUS_HIT_APPS in
--         apps/api/src/domain/ingest-blocklist.ts). Upserted additively by
--         AnonymousHitRepository.increment, per app, environment and IST hour; read by the People
--         page. Not pruned: one row per app, environment and hour stays tiny.

CREATE TABLE traffic.anonymous_hits (
  app_id uuid NOT NULL REFERENCES traffic.apps (id),
  environment text NOT NULL,
  bucket_hour timestamptz NOT NULL,
  hits integer NOT NULL,
  CONSTRAINT anonymous_hits_pkey PRIMARY KEY (app_id, environment, bucket_hour),
  -- ENVIRONMENT_VALUES (packages/shared/src/constants/traffic.ts)
  CONSTRAINT anonymous_hits_environment_check CHECK (environment IN ('prod', 'staging', 'dev')),
  CONSTRAINT anonymous_hits_hits_check CHECK (hits >= 0)
);

CREATE INDEX idx_anonymous_hits_bucket_hour ON traffic.anonymous_hits (bucket_hour);

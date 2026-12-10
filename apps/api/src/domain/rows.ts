/**
 * Row types exactly as SELECTed from PostgreSQL (snake_case). Mappers in ./mappers.ts turn them
 * into camelCase DTOs from @nexus/shared. Keep in sync with apps/api/migrations/*.sql.
 */
import type {
  AuditAction,
  BeaconOrigin,
  Environment,
  IdentitySource,
  IngestRejectionCode,
  IngestSource,
  IpClass,
  KeyKind,
  PersonAccessSurface,
  PiiField,
  PiiKind,
  SdkCaptureModule,
  ServerEventKind,
  SsoCookieOutcome,
  TimelineItemKind,
} from '@nexus/shared';

/**
 * @see ../../migrations/0002_apps_and_api_keys.sql
 * @see ../../migrations/0009_app_sdk_config.sql (sdk_config_*, sdk_disabled_modules)
 */
export interface AppRow {
  id: string;
  slug: string;
  display_name: string;
  base_path: string | null;
  allowed_origins: string[];
  is_active: boolean;
  browser_ingest_enabled: boolean;
  created_by: string;
  created_at: Date;
  updated_at: Date;
  /** Remote SDK config version (>= 1), bumped on every change (optimistic concurrency). */
  sdk_config_version: number;
  /** Browser SDK modules switched OFF (CHECK ⊆ SDK_CAPTURE_MODULE_VALUES). */
  sdk_disabled_modules: SdkCaptureModule[];
  /** null until the first change. */
  sdk_config_updated_at: Date | null;
}

/** @see ../../migrations/0002_apps_and_api_keys.sql */
export interface ApiKeyRow {
  id: string;
  app_id: string;
  kind: KeyKind;
  key_prefix: string;
  key_hash: Buffer;
  public_key: string | null;
  label: string;
  created_by: string;
  created_at: Date;
  expires_at: Date | null;
  last_used_at: Date | null;
  last_sdk: string | null;
  exposed_at: Date | null;
  revoked_at: Date | null;
  revoked_by: string | null;
}

/** @see ../../migrations/0003_admin_audit_log.sql */
export interface AdminAuditRow {
  id: number;
  created_at: Date;
  actor_email: string;
  action: AuditAction;
  target_type: string;
  target_id: string;
  details: Record<string, unknown> | null;
}

/** @see ../../migrations/0004_api_requests.sql — the columns list endpoints SELECT. */
export interface ApiRequestRow {
  occurred_at: Date;
  /** occurred_at as µs-precision ISO text (`keysetTimeExpr`), the keyset cursor position. */
  occurred_at_key: string;
  event_id: string;
  app_slug: string;
  endpoint_id: string;
  kind: ServerEventKind;
  method: string;
  route_template: string;
  path: string;
  status_code: number;
  duration_ms: number;
  error_code: string | null;
  request_id: string | null;
  session_id: string | null;
  user_email: string | null;
  user_key: Buffer | null;
  claimed_email: string | null;
  identity_source: IdentitySource;
  ip: string | null;
  ip_class: IpClass;
  geo_country: string | null;
  geo_region: string | null;
  geo_city: string | null;
}

/** @see ../../migrations/0006_ingest_counters.sql */
export interface IngestCounterRow {
  app_id: string;
  source: IngestSource;
  bucket_hour: Date;
  accepted: number;
  duplicates: number;
  rejected: number;
  rate_limited: number;
}

// ─── Analytics query rows (read side, aggregates) ───────────────────────────
// int8 counts and float8/numeric aggregates arrive as JS numbers (type parsers in src/db/pool.ts).

/** @see ../repositories/api-request-query.repository.ts ApiRequestQueryRepository.summarizeTraffic */
export interface TrafficSummaryRow {
  requests: number;
  /** Requests with status_code >= 400. */
  errors: number;
  /** p95 of duration_ms over kind = 'http' only; null when there is no http row. */
  p95_ms: number | null;
}

/**
 * The API-call half of one app's row on the Applications page.
 * @see ../repositories/api-request-query.repository.ts ApiRequestQueryRepository.summarizeTrafficByApp
 */
/**
 * API calls of the window split by who made them (ApiRequestQueryRepository.summarizeRequestIdentity).
 * The three parts are disjoint and always add up to `requests`.
 */
export interface RequestIdentityRow {
  requests: number;
  /** Calls with a verified user (user_key IS NOT NULL ⇔ sso_cookie / app_attested). */
  by_people: number;
  /** Calls without user_key whose identity is `anonymous`. */
  not_signed_in: number;
  /** Calls without user_key whose email only the browser claimed (`client_claimed`). */
  claimed_only: number;
}

export interface AppTrafficRow extends TrafficSummaryRow {
  app_id: string;
  last_event_at: Date | null;
  /** API calls with a verified user. */
  identified: number;
  /** Linkable API calls (LINKABLE_SQL: http calls from browser-capable devices). */
  linkable: number;
  /** Linkable API calls with a browser session id (LINKED_SQL). */
  linked: number;
}

/**
 * One value of a breakdown dimension (NULL = the column was empty) and `total` = events in the
 * window over ALL values (window function, so it ignores the LIMIT).
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.countByDimension
 * @see ../repositories/api-request-query.repository.ts ApiRequestQueryRepository.countByDimension
 */
export interface BreakdownRow {
  value: string | null;
  events: number;
  total: number;
}

/**
 * Devices (distinct anonymous_id on page views) in the window, and how many of them were also
 * seen in the bounded lookback before it.
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.countDeviceReturn
 */
export interface DeviceReturnRow {
  devices: number;
  returning_devices: number;
}

/**
 * One verified user's count of something (calls of a route, failures, views of a page, uses of a tool).
 * @see ../repositories/api-request-query.repository.ts ApiRequestQueryRepository.listTopUsers
 */
export interface UserUsageRow {
  user_key: Buffer;
  user_email: string;
  count: number;
  last_seen_at: Date;
}

/** @see ../repositories/api-request-query.repository.ts ApiRequestQueryRepository.listUserTopEndpoints */
export interface UserEndpointRow {
  endpoint_id: string;
  app_slug: string;
  method: string;
  route_template: string;
  calls: number;
  failed: number;
}

/** @see ../repositories/api-request-query.repository.ts ApiRequestQueryRepository.listPageApiCalls */
export interface PageApiCallRow {
  endpoint_id: string;
  method: string;
  route_template: string;
  calls: number;
  failed: number;
  p95_ms: number | null;
}

/**
 * The browser + people half of one app's row on the Applications page.
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.summarizeActivityByApp
 */
export interface AppActivityRow {
  app_id: string;
  /** Distinct verified users over api_requests ∪ web_events. */
  users: number;
  page_views: number;
  /** Distinct browser sessions. */
  sessions: number;
  tool_uses: number;
  last_event_at: Date | null;
  /** All events of the app (API calls + browser events) and those with a verified user. */
  events: number;
  identified: number;
}

/** @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listUserApps */
export interface UserAppRow {
  app_slug: string;
  requests: number;
  page_views: number;
  tool_uses: number;
  sessions: number;
  last_seen_at: Date;
}

/** One IST day and its distinct verified users. */
export interface DailyUsersRow {
  day: Date;
  users: number;
}

/** A count per bucket (page views of a page). */
export interface BucketCountRow {
  bucket: Date;
  count: number;
}

/** @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.getPageDetail */
export interface PageToolRow {
  tool: string;
  uses: number;
  users: number;
}

/** A neighbour page: `direction` 'from' = the page before, 'to' = the page after. */
export interface PageLinkRow {
  direction: 'from' | 'to';
  path_template: string;
  sessions: number;
}

/** Everything the page detail needs (null from the repository when the page has no views). */
export interface PageDetailRows {
  stats: PageStatsRow;
  trend: BucketCountRow[];
  topUsers: UserUsageRow[];
  tools: PageToolRow[];
  links: PageLinkRow[];
}

/** Everything the tool detail needs (null from the repository when the tool was not used). */
export interface ToolDetailRows {
  stats: ToolUsageRow;
  trend: ToolTrendRow[];
  topUsers: UserUsageRow[];
  pages: Array<{ path_template: string; uses: number }>;
  actions: Array<{ action: string | null; uses: number }>;
}

/**
 * One chart bucket.
 * @see ../repositories/api-request-query.repository.ts ApiRequestQueryRepository.timeseries
 */
export interface TrafficBucketRow {
  bucket: Date;
  requests: number;
  errors_4xx: number;
  errors_5xx: number;
  p95_ms: number | null;
}

/**
 * One (endpoint, app, method, route template).
 * @see ../repositories/api-request-query.repository.ts ApiRequestQueryRepository.listEndpointStats
 */
export interface EndpointStatsRow {
  endpoint_id: string;
  app_slug: string;
  method: string;
  route_template: string;
  calls: number;
  errors_4xx: number;
  errors_5xx: number;
  p50_ms: number | null;
  p95_ms: number | null;
  p99_ms: number | null;
  avg_ms: number | null;
  last_seen_at: Date;
}

/** @see ../repositories/api-request-query.repository.ts */
export interface StatusCountRow {
  status_code: number;
  count: number;
}

/** @see ../repositories/api-request-query.repository.ts ApiRequestQueryRepository.summarizeErrors */
export interface ErrorTotalsRow {
  total: number;
  errors_4xx: number;
  errors_5xx: number;
}

/** Everything the endpoint detail page needs (null from the repository when there are no rows). */
export interface EndpointDetailRows {
  stats: EndpointStatsRow;
  timeseries: TrafficBucketRow[];
  statusBreakdown: StatusCountRow[];
  slowest: ApiRequestRow[];
  uniqueUsers: number;
  topUsers: UserUsageRow[];
}

/**
 * Failures grouped by app error code (NULL = sent without a code).
 * @see ../repositories/api-request-query.repository.ts ApiRequestQueryRepository.summarizeErrors
 */
export interface ErrorCodeCountRow {
  error_code: string | null;
  count: number;
  /** count(DISTINCT endpoint_id) */
  routes: number;
}

/** Everything the Errors page summary needs. */
export interface ErrorSummaryRows {
  totals: ErrorTotalsRow;
  byStatus: StatusCountRow[];
  timeseries: TrafficBucketRow[];
  topEndpoints: EndpointStatsRow[];
  usersAffected: number;
  topAffectedUsers: UserUsageRow[];
  byErrorCode: ErrorCodeCountRow[];
}

/** @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.pageViewTimeseries */
export interface PageViewBucketRow {
  bucket: Date;
  page_views: number;
}

// ─── Browser analytics rows (S3: Users, Journeys, Pages & Tools, Geography) ──

/**
 * One verified user (user_key IS NOT NULL ⇔ sso_cookie / app_attested) over BOTH tables.
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listUsers
 */
export interface UserSummaryRow {
  user_key: Buffer;
  user_email: string;
  first_seen_at: Date;
  last_seen_at: Date;
  requests: number;
  failed_requests: number;
  page_views: number;
  sessions: number;
  /** App slugs, sorted. */
  apps: string[];
}

/** @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.getUserProfile */
export interface UserToolCountRow {
  app_slug: string;
  tool: string;
  uses: number;
}

/** @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.getUserProfile */
export interface UserPageCountRow {
  app_slug: string;
  path_template: string;
  views: number;
}

/** Everything the user profile needs (null from the repository when the user has no rows). */
export interface UserProfileRows {
  summary: UserSummaryRow;
  topTools: UserToolCountRow[];
  topPages: UserPageCountRow[];
  perApp: UserAppRow[];
  /** ISO-3166 alpha-2 codes, most frequent first. */
  countries: string[];
}

/**
 * One (device type, browser, OS) group of a user's API calls + browser events.
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listUserDevices
 */
export interface UserDeviceRow {
  device: string | null;
  browser: string | null;
  os: string | null;
  first_seen_at: Date;
  last_seen_at: Date;
  page_views: number;
  requests: number;
  visits: number;
  /** App slugs, sorted. */
  apps: string[];
}

/**
 * The user's most recent browser event in the window (its context columns only).
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.getUserLatestContext
 */
export interface UserLatestContextRow {
  seen_at: Date;
  app_slug: string;
  ua_device: string | null;
  ua_browser: string | null;
  ua_os: string | null;
  client_tz: string | null;
  client_lang: string | null;
  release: string | null;
}

/**
 * One app on one IST day of a user's activity over both tables (rows come newest day first, then
 * by the app's first activity, then slug; foldUserDays folds them into days).
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listUserDailyActivity
 */
export interface UserDayAppActivityRow {
  day: Date;
  app: string;
  first_activity_at: Date;
  last_activity_at: Date;
  active_ms: number;
  page_views: number;
  requests: number;
  failed_requests: number;
  tool_uses: number;
  visits: number;
}

/**
 * One activity block of one person-day, plus the day totals over ALL blocks (window functions,
 * computed before the LIMIT, so they cover the whole day even when the blocks are cut).
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listUserDayBlocks
 */
export interface UserActivityBlockRow {
  start_at: Date;
  end_at: Date;
  /** Σ credited page_time deltas of the block (tab visible time). */
  active_ms: number;
  /** Length of the union of the block's page-visible intervals. */
  time_in_app_ms: number;
  /** App slugs, sorted. */
  apps: string[];
  page_views: number;
  tool_uses: number;
  requests: number;
  /** Σ time_in_app_ms of every block of the day. */
  day_time_in_app_ms: number;
  /** Σ requests of every block of the day. */
  requests_in_blocks: number;
  /** How many blocks the day has (more than the rows returned = truncated). */
  block_count: number;
}

/**
 * One page (app, path template) of one person-day; `total` = the pages of the day before the LIMIT.
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listUserDayPages
 */
export interface UserDayPageRow {
  app_slug: string;
  path_template: string;
  first_view_at: Date | null;
  views: number;
  active_ms: number;
  total: number;
}

/**
 * One tool of one person-day; `total` = the tools of the day before the LIMIT.
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listUserDayTools
 */
export interface UserDayToolRow {
  app_slug: string;
  tool: string;
  first_use_at: Date;
  uses: number;
  total: number;
}

/**
 * One weekday-hour (IST) of one person's usual activity hours, or — with `weekday` and `hour`
 * NULL — the total row of the window (GROUPING SETS: `active_days` = the distinct active days).
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listUserActivityPattern
 */
export interface UserActivityPatternRow {
  /** ISO weekday in IST (1 = Monday); NULL on the total row. */
  weekday: number | null;
  /** IST hour 0-23; NULL on the total row. */
  hour: number | null;
  active_days: number;
  /** Σ credited page_time deltas (tab visible time). */
  active_ms: number;
}

/** Everything the one-day view reads (UserService.day), before mapping. */
export interface UserDayRows {
  /** The day's (day, app) rows (listUserDailyActivity over the one-day window). */
  days: UserDayAppActivityRow[];
  blocks: UserActivityBlockRow[];
  pages: UserDayPageRow[];
  tools: UserDayToolRow[];
  /** The person's visits of the day (listSessions narrowed to the user_key). */
  visits: SessionSummaryRow[];
}

/**
 * One API call or browser event of a user, merged by time (`page_time` folded into `visible_ms`).
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listUserTimeline
 */
export interface TimelineEventRow {
  occurred_at: Date;
  /** occurred_at as µs-precision ISO text (`keysetTimeExpr`), the keyset cursor position. */
  occurred_at_key: string;
  event_id: string;
  kind: TimelineItemKind;
  app_slug: string;
  path: string;
  session_id: string | null;
  identity_source: IdentitySource;
  method: string | null;
  status_code: number | null;
  duration_ms: number | null;
  tool: string | null;
  visible_ms: number | null;
  name: string | null;
  /** `api` rows only. */
  endpoint_id: string | null;
  ip: string | null;
}

/**
 * One (app, session_id) of browser events.
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listSessions
 */
export interface SessionSummaryRow {
  app_slug: string;
  session_id: string;
  started_at: Date;
  last_seen_at: Date;
  duration_ms: number;
  page_views: number;
  tool_uses: number;
  visible_ms: number;
  user_key: Buffer | null;
  user_email: string | null;
  claimed_email: string | null;
  /** The STRONGEST identity source seen in the session (IDENTITY_SOURCE_VALUES order). */
  identity_source: IdentitySource;
  entry_path: string | null;
  exit_path: string | null;
  country: string | null;
  ip: string | null;
}

/**
 * One step of a session replay: a browser event (`seq` set) or a correlated API call (`seq` null).
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.getSession
 */
export interface SessionEventRow {
  event_id: string;
  occurred_at: Date;
  seq: number | null;
  kind: TimelineItemKind;
  path: string;
  tool: string | null;
  visible_ms: number | null;
  name: string | null;
  method: string | null;
  status_code: number | null;
  duration_ms: number | null;
  /** `api` rows only. */
  endpoint_id: string | null;
}

/** Everything the session replay needs (null from the repository when the session has no rows). */
export interface SessionRows {
  summary: SessionSummaryRow;
  /** Ordered by (seq, occurred_at, event_id). */
  browserEvents: SessionEventRow[];
  /** Ordered by (occurred_at, event_id). */
  apiCalls: SessionEventRow[];
}

/** @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listTopPaths */
export interface TopPathRow {
  app_slug: string;
  step1: string;
  step2: string;
  step3: string;
  sessions: number;
}

/** @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listPageStats */
export interface PageStatsRow {
  app_slug: string;
  path_template: string;
  views: number;
  unique_sessions: number;
  distinct_users: number;
  avg_visible_ms: number | null;
  p50_visible_ms: number | null;
  exits: number;
}

/** @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listToolUsage */
export interface ToolUsageRow {
  /** Internal id — only used to match trend rows, never mapped into a DTO. */
  app_id: string;
  app_slug: string;
  tool: string;
  uses: number;
  distinct_users: number;
  distinct_sessions: number;
  last_used_at: Date;
}

/** Uses of one tool per IST-aligned bucket (only buckets with rows; gaps filled later). */
export interface ToolTrendRow {
  app_id: string;
  tool: string;
  bucket: Date;
  uses: number;
}

/** The top tools and the per-bucket trend of exactly those tools. */
export interface ToolUsageRows {
  tools: ToolUsageRow[];
  trend: ToolTrendRow[];
}

/** @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listCountries */
export interface GeoCountryRow {
  country: string | null;
  requests: number;
  page_views: number;
  users: number;
}

/** @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listCities */
export interface GeoCityRow {
  country: string | null;
  region: string | null;
  city: string | null;
  lat: number | null;
  lon: number | null;
  requests: number;
  page_views: number;
  users: number;
}

// ─── Live (S4) ──────────────────────────────────────────────────────────────

/** @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.activityTimeseries */
export interface ActivityBucketRow {
  bucket: Date;
  page_views: number;
  tool_uses: number;
}

/**
 * One API call or browser event (page_time excluded) of the Live backfill, newest first.
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listRecentEvents
 */
export interface LiveEventRow {
  occurred_at: Date;
  event_id: string;
  kind: TimelineItemKind;
  app_slug: string;
  path: string;
  method: string | null;
  status_code: number | null;
  duration_ms: number | null;
  tool: string | null;
  user_email: string | null;
  user_key: Buffer | null;
  /** `api` rows only. */
  endpoint_id: string | null;
  session_id: string | null;
  ip: string | null;
  geo_country: string | null;
  geo_city: string | null;
}

/**
 * One VERIFIED user active in ONE app in the "online now" window: their newest meaningful event
 * (a page_time delta only when they sent nothing else), when they were last seen, how many
 * non-page_time events they sent and the template of their newest page view. NO IP column.
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.listOnlineUsers
 */
export interface OnlineUserRow {
  app_slug: string;
  user_key: Buffer;
  user_email: string;
  /** Browser session of the newest event; null for a server call without one. */
  session_id: string | null;
  kind: TimelineItemKind;
  /** Route template (`api`) or page template (browser events) — NEVER the raw path. */
  path: string;
  tool: string | null;
  method: string | null;
  status_code: number | null;
  /** `api` rows only. */
  endpoint_id: string | null;
  /** Newest event of ANY kind (page_time included). */
  last_seen_at: Date;
  /** Events in the window, page_time deltas excluded (0 when they are all this person sent). */
  events: number;
  /** path_template of the newest page view of this user in this app in the window. */
  current_page: string | null;
}

/**
 * Active people of one app in the "online now" window (apps with nobody active are absent).
 * @see ../repositories/web-event-query.repository.ts WebEventQueryRepository.countOnlineByApp
 */
export interface OnlineAppRow {
  app_slug: string;
  users: number;
  anonymous: number;
}

// ─── Integration Health (S5) ────────────────────────────────────────────────

/**
 * Every registered app with the newest stored event of each source (all retained partitions).
 * @see ../repositories/ingest-health.repository.ts IngestHealthRepository.perApp
 */
export interface AppHealthRow {
  app_id: string;
  slug: string;
  display_name: string;
  is_active: boolean;
  last_server_at: Date | null;
  last_browser_at: Date | null;
}

/** Σ of `traffic.ingest_counters` per app and source over the health window. */
export interface IngestCounterSumRow {
  app_id: string;
  source: IngestSource;
  accepted: number;
  duplicates: number;
  rejected: number;
  rate_limited: number;
}

/**
 * Events of one (app, source, sdk) in the health window, with clock skew and — server only — how
 * many carried a private/loopback IP out of those with a classified IP (browser rows: 0 / 0).
 */
export interface SdkHealthRow {
  app_id: string;
  source: IngestSource;
  sdk: string | null;
  events: number;
  last_seen_at: Date;
  median_skew_ms: number | null;
  max_abs_skew_ms: number | null;
  private_ip_events: number;
  classified_ip_events: number;
  /** Events with a VERIFIED user (IDENTIFIED_SQL). */
  identified: number;
  /** Linkable API calls (LINKABLE_SQL) — always 0 for browser rows. */
  linkable: number;
  /** Linkable calls with a session id (LINKED_SQL) — always 0 for browser rows. */
  linked: number;
  /** Linkable calls with a page-view id (PAGE_VIEW_LINKED_SQL) — always 0 for browser rows. */
  page_view_linked: number;
  /** Events carrying `release`. */
  with_release: number;
  /** The release of the newest event that had one (null: none had). */
  latest_release: string | null;
  /** occurred_at of that event (picks the newest across SDK rows of one source). */
  latest_release_at: Date | null;
}

/** Events per (app, source, environment) in the health window. */
export interface EnvironmentMixRow {
  app_id: string;
  source: IngestSource;
  environment: Environment;
  events: number;
}

/**
 * Σ of `traffic.ingest_rejections` per reason over the health window, busiest first per app.
 * `sdk` / `schema_path` are '' when unknown (part of the primary key, so never NULL).
 * @see ../../migrations/0010_ingest_rejections.sql
 */
export interface RejectionReasonRow {
  app_id: string;
  source: IngestSource;
  sdk: string;
  code: IngestRejectionCode;
  schema_path: string;
  rejected: number;
}

/** @see ../../migrations/0011_pii_detections.sql */
export interface PiiDetectionRow {
  app_id: string;
  source: IngestSource;
  field: PiiField;
  kind: PiiKind;
  detections: number;
}

/** @see ../../migrations/0012_sso_cookie_outcomes.sql */
export interface SsoCookieOutcomeRow {
  app_id: string;
  outcome: SsoCookieOutcome;
  beacon_origin: BeaconOrigin;
  beacons: number;
}

/** A secret key flagged by the browser endpoint that still authenticates (not revoked/expired). */
export interface ExposedKeyRow {
  app_id: string;
  id: string;
  key_prefix: string;
  label: string;
  exposed_at: Date;
}

/** @see ../repositories/ingest-health.repository.ts IngestHealthRepository.perApp */
export interface IngestHealthRows {
  apps: AppHealthRow[];
  counters: IngestCounterSumRow[];
  sdks: SdkHealthRow[];
  exposedKeys: ExposedKeyRow[];
  environmentMix: EnvironmentMixRow[];
  rejections: RejectionReasonRow[];
  piiDetections: PiiDetectionRow[];
  ssoOutcomes: SsoCookieOutcomeRow[];
}

/**
 * One row of the person access log. `viewed_at_key` is the µs-precision text of keysetTimeExpr
 * (the keyset cursor; a Date would truncate it to ms).
 * @see ../../migrations/0013_person_access_log.sql
 * @see ../../migrations/0014_person_access_surfaces_day_pattern_visit_steps.sql (surface CHECK widened)
 */
export interface PersonAccessLogRow {
  id: number;
  viewed_at: Date;
  viewed_at_key: string;
  viewer_email: string;
  subject_user_key: Buffer;
  subject_email_masked: string;
  surface: PersonAccessSurface;
}

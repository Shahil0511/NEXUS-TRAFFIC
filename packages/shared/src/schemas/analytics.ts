/**
 * Query/param schemas of the analytics endpoints, one per ROUTES leaf (named <leaf><Group>…Schema).
 * The API validates with them (validateQuery/validateParams) and the web client types its calls with
 * the inferred types — one definition for both sides of the HTTP boundary.
 */
import { z } from 'zod';

import { ERROR_CODE_PATTERN } from '../constants/ingest';
import {
  BREAKDOWN_DIMENSION_VALUES,
  INGEST_SOURCE_VALUES,
  SERVER_BREAKDOWN_DIMENSION_VALUES,
} from '../constants/traffic';
import {
  appSlugSchema,
  pageQueryShape,
  reportingDaySchema,
  SORT_DIRECTION_VALUES,
  timeWindowQuerySchema,
  timeWindowShape,
} from './common';

// ─── overview ───────────────────────────────────────────────────────────────
export const overviewSummaryQuerySchema = timeWindowQuerySchema;
export type OverviewSummaryQuery = z.infer<typeof overviewSummaryQuerySchema>;

export const overviewTimeseriesQuerySchema = timeWindowQuerySchema;
export type OverviewTimeseriesQuery = z.infer<typeof overviewTimeseriesQuerySchema>;

/** The `app` value narrows the list to one row (the application detail page). */
export const overviewAppsQuerySchema = timeWindowQuerySchema;
export type OverviewAppsQuery = z.infer<typeof overviewAppsQuerySchema>;

export const BREAKDOWN_LIMIT_DEFAULT = 10;
export const BREAKDOWN_LIMIT_MAX = 50;

/**
 * Top values of ONE whitelisted dimension over the window. Server events (api_requests) only have
 * the SERVER_BREAKDOWN_DIMENSION_VALUES columns, so other dimensions are refused for source=server.
 */
export const breakdownOverviewQuerySchema = timeWindowQuerySchema
  .safeExtend({
    source: z.enum(INGEST_SOURCE_VALUES).default('browser'),
    dimension: z.enum(BREAKDOWN_DIMENSION_VALUES),
    limit: z.coerce.number().int().min(1).max(BREAKDOWN_LIMIT_MAX).default(BREAKDOWN_LIMIT_DEFAULT),
  })
  .refine(
    (q) =>
      q.source === 'browser' ||
      (SERVER_BREAKDOWN_DIMENSION_VALUES as readonly string[]).includes(q.dimension),
    { message: 'dimension not available for source=server', path: ['dimension'] },
  );
export type BreakdownOverviewQuery = z.infer<typeof breakdownOverviewQuerySchema>;

/** New vs returning devices over the window (lookback RETURNING_DEVICE_LOOKBACK_MS). */
export const devicesOverviewQuerySchema = timeWindowQuerySchema;
export type DevicesOverviewQuery = z.infer<typeof devicesOverviewQuerySchema>;

// ─── endpoints ──────────────────────────────────────────────────────────────
export const ENDPOINT_SORT_VALUES = ['calls', 'errorRate', 'p50', 'p95', 'p99', 'avg'] as const;
export type EndpointSort = (typeof ENDPOINT_SORT_VALUES)[number];

export const endpointListQuerySchema = timeWindowQuerySchema.safeExtend({
  sort: z.enum(ENDPOINT_SORT_VALUES).default('calls'),
  dir: z.enum(SORT_DIRECTION_VALUES).default('desc'),
  search: z.string().trim().max(100).optional(),
  ...pageQueryShape,
});
export type EndpointListQuery = z.infer<typeof endpointListQuerySchema>;

export const endpointDetailParamsSchema = z.object({ endpointId: z.uuid() });
export type EndpointDetailParams = z.infer<typeof endpointDetailParamsSchema>;
export const endpointDetailQuerySchema = timeWindowQuerySchema;
export type EndpointDetailQuery = z.infer<typeof endpointDetailQuerySchema>;

// ─── errors ─────────────────────────────────────────────────────────────────
export const STATUS_CLASS_VALUES = ['all', '4xx', '5xx'] as const;
export type StatusClass = (typeof STATUS_CLASS_VALUES)[number];

/** userKey = hex HMAC-SHA256 of the email (64 chars). */
export const userKeySchema = z.string().regex(/^[0-9a-f]{64}$/, 'invalid user key');

/**
 * One app error code (`error_code` as ingested: ERROR_CODE_PATTERN, the DB CHECK of 0004) — the
 * same rule as the ingest, so a code shown on the dashboard is always a valid filter value.
 */
export const errorCodeSchema = z.string().regex(ERROR_CODE_PATTERN, 'invalid error code');

/**
 * `endpointId` / `userKey` / `errorCode` scope the totals, chart and status codes to one route /
 * one user / one app error code (Errors opened from a route or from a user's "View failures", or
 * a click on an error code).
 */
export const errorSummaryQuerySchema = timeWindowQuerySchema.safeExtend({
  endpointId: z.uuid().optional(),
  userKey: userKeySchema.optional(),
  errorCode: errorCodeSchema.optional(),
});
export type ErrorSummaryQuery = z.infer<typeof errorSummaryQuerySchema>;

export const errorListQuerySchema = timeWindowQuerySchema.safeExtend({
  statusClass: z.enum(STATUS_CLASS_VALUES).default('all'),
  endpointId: z.uuid().optional(),
  userKey: userKeySchema.optional(),
  errorCode: errorCodeSchema.optional(),
  ...pageQueryShape,
});
export type ErrorListQuery = z.infer<typeof errorListQuerySchema>;

// ─── users ──────────────────────────────────────────────────────────────────
/**
 * Sort keys of the People list (whitelisted ORDER BY in the repository): last / first activity and
 * the count columns (API calls, page views, visits, failed). The count keys were retired by ADR 0017
 * point 10 and restored by ADR 0018 (owner's veto). @see ADR 0018
 */
export const USER_SORT_VALUES = [
  'lastSeen',
  'firstSeen',
  'requests',
  'pageViews',
  'sessions',
  'failed',
] as const;
export type UserSort = (typeof USER_SORT_VALUES)[number];
/** Most recently active first. */
export const DEFAULT_USER_SORT: UserSort = 'lastSeen';

const userListShape = {
  /**
   * WHY `.catch`: an old bookmarked link or a hand-edited URL may send a key that is not (or no longer)
   * in the whitelist; it falls back to the default instead of a 400. Any value that reaches the
   * repository is still one of USER_SORT_VALUES.
   */
  sort: z.enum(USER_SORT_VALUES).default(DEFAULT_USER_SORT).catch(DEFAULT_USER_SORT),
  dir: z.enum(SORT_DIRECTION_VALUES).default('desc'),
  ...pageQueryShape,
};

/** No `search` here: an email must never be in a URL — searching is ROUTES.users.search (POST). */
export const userListQuerySchema = timeWindowQuerySchema.safeExtend(userListShape);
export type UserListQuery = z.infer<typeof userListQuerySchema>;

/** BODY of ROUTES.users.search: the list query plus the email substring (ADR 0006). */
export const userSearchBodySchema = timeWindowQuerySchema.safeExtend({
  search: z.string().trim().min(1).max(100),
  ...userListShape,
});
export type UserSearchBody = z.infer<typeof userSearchBodySchema>;

/** DAU over the window; WAU/MAU end at the window's end. */
export const userActivityQuerySchema = timeWindowQuerySchema;
export type UserActivityQuery = z.infer<typeof userActivityQuerySchema>;

/** The People page's totals line: same window, app and env as the list. */
export const userTotalsQuerySchema = timeWindowQuerySchema;
export type UserTotalsQuery = z.infer<typeof userTotalsQuerySchema>;

export const userKeyParamsSchema = z.object({ userKey: userKeySchema });
export type UserKeyParams = z.infer<typeof userKeyParamsSchema>;

export const userProfileQuerySchema = timeWindowQuerySchema;
export type UserProfileQuery = z.infer<typeof userProfileQuerySchema>;

export const userTimelineQuerySchema = timeWindowQuerySchema.safeExtend({ ...pageQueryShape });
export type UserTimelineQuery = z.infer<typeof userTimelineQuerySchema>;

/** Safety cap on the device rows of ROUTES.users.devices (most recently used first). */
export const USER_DEVICES_LIMIT = 50;

/** ROUTES.users.devices: the window + app + env, like the profile. */
export const userDevicesQuerySchema = timeWindowQuerySchema;
export type UserDevicesQuery = z.infer<typeof userDevicesQuerySchema>;

/** ROUTES.users.daily: the window + app + env, like the profile (days bucketed in IST). */
export const userDailyQuerySchema = timeWindowQuerySchema;
export type UserDailyQuery = z.infer<typeof userDailyQuerySchema>;

/**
 * ROUTES.users.day: ONE IST calendar day + app + env. The global range does not apply (the day is
 * the window), so there is no `range` / `from` / `to`: built from the plain shape (a refined schema
 * cannot be picked), and not strict, so a stray `range` from a shared link is stripped, not refused.
 */
export const userDayQuerySchema = z.object({
  app: timeWindowShape.app,
  env: timeWindowShape.env,
  day: reportingDaySchema,
});
export type UserDayQuery = z.infer<typeof userDayQuerySchema>;

/** The ranges of the usual-activity-hours grid (ROUTES.users.pattern): a week or a month. */
export const USER_PATTERN_RANGE_VALUES = ['7d', '30d'] as const;
export type UserPatternRange = (typeof USER_PATTERN_RANGE_VALUES)[number];

/**
 * ROUTES.users.pattern: app + env + its OWN range (last 7 or 30 days, default 30), never the global
 * range: a weekday grid needs whole weeks, and a longer range would make the read heavy.
 * Built from the plain shape like userDayQuerySchema (no `.pick()` on a refined schema); not
 * strict, so a stray `from` / `to` is stripped. The API widens the range to whole IST days.
 */
export const userPatternQuerySchema = z.object({
  app: timeWindowShape.app,
  env: timeWindowShape.env,
  range: z.enum(USER_PATTERN_RANGE_VALUES).default('30d'),
});
export type UserPatternQuery = z.infer<typeof userPatternQuerySchema>;

// ─── journeys ───────────────────────────────────────────────────────────────
export const sessionListQuerySchema = timeWindowQuerySchema.safeExtend({
  userKey: userKeySchema.optional(),
  ...pageQueryShape,
});
export type SessionListQuery = z.infer<typeof sessionListQuerySchema>;

export const sessionParamsSchema = z.object({ app: appSlugSchema, sessionId: z.uuid() });
export type SessionParams = z.infer<typeof sessionParamsSchema>;
/**
 * The window the replay reads (partition pruning). The session's app comes from the PATH; an `app`
 * query value is accepted (the global filter sends it) but ignored.
 */
export const sessionQuerySchema = timeWindowQuerySchema;
export type SessionQuery = z.infer<typeof sessionQuerySchema>;

export const topPathsQuerySchema = timeWindowQuerySchema.safeExtend({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type TopPathsQuery = z.infer<typeof topPathsQuerySchema>;

// ─── pages / tools / geo ────────────────────────────────────────────────────
export const pageListQuerySchema = timeWindowQuerySchema.safeExtend({
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type PageListQuery = z.infer<typeof pageListQuerySchema>;

export const toolUsageQuerySchema = timeWindowQuerySchema.safeExtend({
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type ToolUsageQuery = z.infer<typeof toolUsageQuerySchema>;

/** A page is addressed by its registered app slug + opaque pageId (never the template). */
export const pageDetailParamsSchema = z.object({ app: appSlugSchema, pageId: z.uuid() });
export type PageDetailParams = z.infer<typeof pageDetailParamsSchema>;
/** The window; the PATH app wins over an `app` query value (accepted, ignored). */
export const pageDetailQuerySchema = timeWindowQuerySchema;
export type PageDetailQuery = z.infer<typeof pageDetailQuerySchema>;

/** A tool is addressed by its registered app slug + opaque toolId (never the tool name). */
export const toolDetailParamsSchema = z.object({ app: appSlugSchema, toolId: z.uuid() });
export type ToolDetailParams = z.infer<typeof toolDetailParamsSchema>;
export const toolDetailQuerySchema = timeWindowQuerySchema;
export type ToolDetailQuery = z.infer<typeof toolDetailQuerySchema>;

export const geoQuerySchema = timeWindowQuerySchema.safeExtend({
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
export type GeoQuery = z.infer<typeof geoQuerySchema>;

// ─── live ───────────────────────────────────────────────────────────────────
export const liveFilterSchema = z.object({ app: appSlugSchema.optional() });
export type LiveFilterQuery = z.infer<typeof liveFilterSchema>;

export const liveSnapshotQuerySchema = liveFilterSchema;
export type LiveSnapshotQuery = z.infer<typeof liveSnapshotQuerySchema>;

/**
 * Who is online: always the last ACTIVE_USER_WINDOW_MS (no range). `app` narrows to one app,
 * `userKey` to one person (the "Online now" badge on a user's page).
 */
export const liveOnlineQuerySchema = liveFilterSchema.safeExtend({
  userKey: userKeySchema.optional(),
});
export type LiveOnlineQuery = z.infer<typeof liveOnlineQuerySchema>;

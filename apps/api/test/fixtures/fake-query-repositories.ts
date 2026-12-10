/**
 * Hand-written fakes of the analytics read side (implements Pick<Repo, 'method'>), recording every
 * call so service tests can assert the filters a service derived from the query.
 */
import type { BreakdownDimension, Grain, ServerBreakdownDimension } from '@nexus/shared';

import type {
  EndpointListOptions,
  FailureFilter,
  FailureListOptions,
  SessionListOptions,
  TimelineOptions,
  TrafficFilter,
  UserListOptions,
} from '../../src/domain/filters';
import type { PersonAccess, PersonAccessRecorder } from '../../src/services/person-access.recorder';
import type {
  ApiRequestRow,
  AppActivityRow,
  AppTrafficRow,
  BreakdownRow,
  DailyUsersRow,
  DeviceReturnRow,
  EndpointDetailRows,
  EndpointStatsRow,
  ErrorSummaryRows,
  GeoCityRow,
  GeoCountryRow,
  PageApiCallRow,
  PageDetailRows,
  PageStatsRow,
  PageViewBucketRow,
  RequestIdentityRow,
  SessionRows,
  SessionSummaryRow,
  TimelineEventRow,
  ToolDetailRows,
  ToolUsageRows,
  TopPathRow,
  TrafficBucketRow,
  TrafficSummaryRow,
  UserActivityBlockRow,
  UserActivityPatternRow,
  UserDayAppActivityRow,
  UserDayPageRow,
  UserDayToolRow,
  UserDeviceRow,
  UserEndpointRow,
  UserLatestContextRow,
  UserProfileRows,
  UserSummaryRow,
} from '../../src/domain/rows';
import type { AnonymousHitRepository } from '../../src/repositories/anonymous-hit.repository';
import type { ApiRequestQueryRepository } from '../../src/repositories/api-request-query.repository';
import type { WebEventQueryRepository } from '../../src/repositories/web-event-query.repository';
import type { AppSlugResolver } from '../../src/services/app-slug.resolver';
import { NotFoundError } from '../../src/errors/app-error';
import { trafficSummaryRow } from './analytics-rows';

export const KNOWN_APP_SLUG = 'ebo-sales';
export const KNOWN_APP_ID = '11111111-1111-4111-8111-111111111111';

/** The read side of traffic.anonymous_hits (ADR 0022): answers `hits`, records each filter. */
export class FakeAnonymousHitQueries implements Pick<AnonymousHitRepository, 'countHits'> {
  readonly filters: TrafficFilter[] = [];
  hits = 0;

  async countHits(filter: TrafficFilter): Promise<number> {
    this.filters.push(filter);
    return this.hits;
  }
}

/** Resolves KNOWN_APP_SLUG only; anything else → 404 like the real resolver. */
export class FakeAppSlugs implements Pick<AppSlugResolver, 'resolve'> {
  async resolve(slug: string | undefined): Promise<string | undefined> {
    if (slug === undefined) return undefined;
    if (slug === KNOWN_APP_SLUG) return KNOWN_APP_ID;
    throw new NotFoundError(`Unknown app "${slug}"`);
  }
}

type RequestQueryMethods =
  | 'summarizeTraffic'
  | 'summarizeRequestIdentity'
  | 'timeseries'
  | 'listEndpointStats'
  | 'getEndpointDetail'
  | 'summarizeErrors'
  | 'listFailures'
  | 'summarizeTrafficByApp'
  | 'listUserTopEndpoints'
  | 'listPageApiCalls'
  | 'countByDimension';

export class FakeApiRequestQueries implements Pick<ApiRequestQueryRepository, RequestQueryMethods> {
  readonly calls: Array<{ method: RequestQueryMethods; args: unknown[] }> = [];
  summaries: TrafficSummaryRow[] = [trafficSummaryRow(), trafficSummaryRow()];
  buckets: TrafficBucketRow[] = [];
  endpointStats: EndpointStatsRow[] = [];
  detail: EndpointDetailRows | null = null;
  errorSummary: ErrorSummaryRows = {
    totals: { total: 0, errors_4xx: 0, errors_5xx: 0 },
    byStatus: [],
    timeseries: [],
    topEndpoints: [],
    usersAffected: 0,
    topAffectedUsers: [],
    byErrorCode: [],
  };
  failures: ApiRequestRow[] = [];
  /** Returned in call order (current window first, then previous). */
  trafficByApp: AppTrafficRow[][] = [];
  userTopEndpoints: UserEndpointRow[] = [];
  pageApiCalls: PageApiCallRow[] = [];
  breakdown: BreakdownRow[] = [];
  requestIdentity: RequestIdentityRow = {
    requests: 0,
    by_people: 0,
    not_signed_in: 0,
    claimed_only: 0,
  };

  async summarizeRequestIdentity(filter: TrafficFilter): Promise<RequestIdentityRow> {
    this.calls.push({ method: 'summarizeRequestIdentity', args: [filter] });
    return this.requestIdentity;
  }

  /** Returns `summaries` in call order (current window first, then previous). */
  async summarizeTraffic(filter: TrafficFilter): Promise<TrafficSummaryRow> {
    const index = this.calls.filter((c) => c.method === 'summarizeTraffic').length;
    this.calls.push({ method: 'summarizeTraffic', args: [filter] });
    return this.summaries[index] ?? trafficSummaryRow();
  }

  async timeseries(filter: TrafficFilter, grain: Grain): Promise<TrafficBucketRow[]> {
    this.calls.push({ method: 'timeseries', args: [filter, grain] });
    return this.buckets;
  }

  async listEndpointStats(
    filter: TrafficFilter,
    options: EndpointListOptions,
  ): Promise<EndpointStatsRow[]> {
    this.calls.push({ method: 'listEndpointStats', args: [filter, options] });
    return this.endpointStats;
  }

  async getEndpointDetail(
    endpointId: string,
    filter: TrafficFilter,
    grain: Grain,
  ): Promise<EndpointDetailRows | null> {
    this.calls.push({ method: 'getEndpointDetail', args: [endpointId, filter, grain] });
    return this.detail;
  }

  async summarizeErrors(filter: FailureFilter, grain: Grain): Promise<ErrorSummaryRows> {
    this.calls.push({ method: 'summarizeErrors', args: [filter, grain] });
    return this.errorSummary;
  }

  async listFailures(filter: FailureFilter, options: FailureListOptions): Promise<ApiRequestRow[]> {
    this.calls.push({ method: 'listFailures', args: [filter, options] });
    return this.failures;
  }

  async summarizeTrafficByApp(filter: TrafficFilter): Promise<AppTrafficRow[]> {
    const index = this.calls.filter((c) => c.method === 'summarizeTrafficByApp').length;
    this.calls.push({ method: 'summarizeTrafficByApp', args: [filter] });
    return this.trafficByApp[index] ?? [];
  }

  async listUserTopEndpoints(
    userKey: Buffer,
    filter: TrafficFilter,
    limit: number,
  ): Promise<UserEndpointRow[]> {
    this.calls.push({ method: 'listUserTopEndpoints', args: [userKey, filter, limit] });
    return this.userTopEndpoints;
  }

  async listPageApiCalls(
    pathTemplate: string,
    filter: TrafficFilter,
    limit: number,
  ): Promise<PageApiCallRow[]> {
    this.calls.push({ method: 'listPageApiCalls', args: [pathTemplate, filter, limit] });
    return this.pageApiCalls;
  }

  async countByDimension(
    dimension: ServerBreakdownDimension,
    filter: TrafficFilter,
    limit: number,
  ): Promise<BreakdownRow[]> {
    this.calls.push({ method: 'countByDimension', args: [dimension, filter, limit] });
    return this.breakdown;
  }

  argsOf(method: RequestQueryMethods): unknown[][] {
    return this.calls.filter((c) => c.method === method).map((c) => c.args);
  }
}

type WebQueryMethods =
  | 'summarizePageViews'
  | 'pageViewTimeseries'
  | 'countActiveUsers'
  | 'countIdentifiedUsers'
  | 'summarizeActivityByApp'
  | 'listDailyUsers'
  | 'listPageTemplates'
  | 'getPageDetail'
  | 'listToolNames'
  | 'getToolDetail'
  | 'listUsers'
  | 'getUserProfile'
  | 'listUserTimeline'
  | 'listUserDevices'
  | 'getUserLatestContext'
  | 'listUserDailyActivity'
  | 'listUserDayBlocks'
  | 'listUserDayPages'
  | 'listUserDayTools'
  | 'listUserActivityPattern'
  | 'listSessions'
  | 'getSession'
  | 'findSessionUserKey'
  | 'listTopPaths'
  | 'listPageStats'
  | 'listToolUsage'
  | 'listCountries'
  | 'listCities'
  | 'countByDimension'
  | 'countDeviceReturn';

export class FakeWebEventQueries implements Pick<WebEventQueryRepository, WebQueryMethods> {
  readonly calls: Array<{ method: WebQueryMethods; args: unknown[] }> = [];
  pageViews: number[] = [0, 0];
  pageViewBuckets: PageViewBucketRow[] = [];
  activeUsers = 0;
  /** Returned in call order (current window first, then previous). */
  identifiedUsers: number[] = [0, 0];
  activityByApp: AppActivityRow[][] = [];
  dailyUsers: DailyUsersRow[] = [];
  pageTemplates: string[] = [];
  pageDetail: PageDetailRows | null = null;
  toolNames: string[] = [];
  toolDetail: ToolDetailRows | null = null;
  users: UserSummaryRow[] = [];
  profile: UserProfileRows | null = null;
  timeline: TimelineEventRow[] = [];
  userDevices: UserDeviceRow[] = [];
  latestContext: UserLatestContextRow | null = null;
  /** Per-app day rows (newest day first, then first activity), as the SQL answers them. */
  userDays: UserDayAppActivityRow[] = [];
  /** The one-day view's reads (ROUTES.users.day). */
  dayBlocks: UserActivityBlockRow[] = [];
  dayPages: UserDayPageRow[] = [];
  dayTools: UserDayToolRow[] = [];
  /** The usual-activity-hours rows (ROUTES.users.pattern), total row included when set. */
  patternRows: UserActivityPatternRow[] = [];
  /** Calls still running right now, and the most that ran at once (concurrency checks). */
  private running = 0;
  maxConcurrent = 0;
  sessions: SessionSummaryRow[] = [];
  session: SessionRows | null = null;
  /** The session's verified user_key over the WIDENED window (findSessionUserKey). */
  sessionUserKey: Buffer | null = null;
  topPaths: TopPathRow[] = [];
  pageStats: PageStatsRow[] = [];
  toolUsage: ToolUsageRows = { tools: [], trend: [] };
  countries: GeoCountryRow[] = [];
  cities: GeoCityRow[] = [];
  breakdown: BreakdownRow[] = [];
  deviceReturn: DeviceReturnRow = { devices: 0, returning_devices: 0 };

  async countByDimension(
    dimension: BreakdownDimension,
    filter: TrafficFilter,
    limit: number,
  ): Promise<BreakdownRow[]> {
    this.calls.push({ method: 'countByDimension', args: [dimension, filter, limit] });
    return this.breakdown;
  }

  async countDeviceReturn(filter: TrafficFilter, lookbackFrom: Date): Promise<DeviceReturnRow> {
    this.calls.push({ method: 'countDeviceReturn', args: [filter, lookbackFrom] });
    return this.deviceReturn;
  }

  async summarizePageViews(filter: TrafficFilter): Promise<number> {
    const index = this.calls.filter((c) => c.method === 'summarizePageViews').length;
    this.calls.push({ method: 'summarizePageViews', args: [filter] });
    return this.pageViews[index] ?? 0;
  }

  async pageViewTimeseries(filter: TrafficFilter, grain: Grain): Promise<PageViewBucketRow[]> {
    this.calls.push({ method: 'pageViewTimeseries', args: [filter, grain] });
    return this.pageViewBuckets;
  }

  async countActiveUsers(filter: TrafficFilter): Promise<number> {
    this.calls.push({ method: 'countActiveUsers', args: [filter] });
    return this.activeUsers;
  }

  async countIdentifiedUsers(filter: TrafficFilter): Promise<number> {
    const index = this.calls.filter((c) => c.method === 'countIdentifiedUsers').length;
    this.calls.push({ method: 'countIdentifiedUsers', args: [filter] });
    return this.identifiedUsers[index] ?? 0;
  }

  async summarizeActivityByApp(filter: TrafficFilter): Promise<AppActivityRow[]> {
    const index = this.calls.filter((c) => c.method === 'summarizeActivityByApp').length;
    this.calls.push({ method: 'summarizeActivityByApp', args: [filter] });
    return this.activityByApp[index] ?? [];
  }

  async listDailyUsers(filter: TrafficFilter): Promise<DailyUsersRow[]> {
    this.calls.push({ method: 'listDailyUsers', args: [filter] });
    return this.dailyUsers;
  }

  async listPageTemplates(filter: TrafficFilter): Promise<string[]> {
    this.calls.push({ method: 'listPageTemplates', args: [filter] });
    return this.pageTemplates;
  }

  async getPageDetail(
    pathTemplate: string,
    filter: TrafficFilter,
    grain: Grain,
  ): Promise<PageDetailRows | null> {
    this.calls.push({ method: 'getPageDetail', args: [pathTemplate, filter, grain] });
    return this.pageDetail;
  }

  async listToolNames(filter: TrafficFilter): Promise<string[]> {
    this.calls.push({ method: 'listToolNames', args: [filter] });
    return this.toolNames;
  }

  async getToolDetail(
    tool: string,
    filter: TrafficFilter,
    grain: Grain,
  ): Promise<ToolDetailRows | null> {
    this.calls.push({ method: 'getToolDetail', args: [tool, filter, grain] });
    return this.toolDetail;
  }

  async listUsers(filter: TrafficFilter, options: UserListOptions): Promise<UserSummaryRow[]> {
    this.calls.push({ method: 'listUsers', args: [filter, options] });
    return this.users;
  }

  async getUserProfile(userKey: Buffer, filter: TrafficFilter): Promise<UserProfileRows | null> {
    this.calls.push({ method: 'getUserProfile', args: [userKey, filter] });
    return this.profile;
  }

  async listUserTimeline(
    userKey: Buffer,
    filter: TrafficFilter,
    options: TimelineOptions,
  ): Promise<TimelineEventRow[]> {
    this.calls.push({ method: 'listUserTimeline', args: [userKey, filter, options] });
    return this.timeline;
  }

  async listUserDevices(
    userKey: Buffer,
    filter: TrafficFilter,
    limit: number,
  ): Promise<UserDeviceRow[]> {
    this.calls.push({ method: 'listUserDevices', args: [userKey, filter, limit] });
    return this.userDevices;
  }

  async getUserLatestContext(
    userKey: Buffer,
    filter: TrafficFilter,
  ): Promise<UserLatestContextRow | null> {
    this.calls.push({ method: 'getUserLatestContext', args: [userKey, filter] });
    return this.latestContext;
  }

  async listUserDailyActivity(
    userKey: Buffer,
    filter: TrafficFilter,
  ): Promise<UserDayAppActivityRow[]> {
    this.calls.push({ method: 'listUserDailyActivity', args: [userKey, filter] });
    return this.counted(this.userDays);
  }

  async listUserDayBlocks(
    userKey: Buffer,
    filter: TrafficFilter,
    limit: number,
  ): Promise<UserActivityBlockRow[]> {
    this.calls.push({ method: 'listUserDayBlocks', args: [userKey, filter, limit] });
    return this.counted(this.dayBlocks);
  }

  async listUserDayPages(
    userKey: Buffer,
    filter: TrafficFilter,
    limit: number,
  ): Promise<UserDayPageRow[]> {
    this.calls.push({ method: 'listUserDayPages', args: [userKey, filter, limit] });
    return this.counted(this.dayPages);
  }

  async listUserDayTools(
    userKey: Buffer,
    filter: TrafficFilter,
    limit: number,
  ): Promise<UserDayToolRow[]> {
    this.calls.push({ method: 'listUserDayTools', args: [userKey, filter, limit] });
    return this.counted(this.dayTools);
  }

  async listUserActivityPattern(
    userKey: Buffer,
    filter: TrafficFilter,
  ): Promise<UserActivityPatternRow[]> {
    this.calls.push({ method: 'listUserActivityPattern', args: [userKey, filter] });
    return this.counted(this.patternRows);
  }

  async listSessions(
    filter: TrafficFilter,
    options: SessionListOptions,
  ): Promise<SessionSummaryRow[]> {
    this.calls.push({ method: 'listSessions', args: [filter, options] });
    return this.counted(this.sessions);
  }

  async getSession(
    appId: string,
    sessionId: string,
    filter: TrafficFilter,
  ): Promise<SessionRows | null> {
    this.calls.push({ method: 'getSession', args: [appId, sessionId, filter] });
    return this.session;
  }

  async findSessionUserKey(
    appId: string,
    sessionId: string,
    filter: TrafficFilter,
  ): Promise<Buffer | null> {
    this.calls.push({ method: 'findSessionUserKey', args: [appId, sessionId, filter] });
    return this.sessionUserKey;
  }

  async listTopPaths(filter: TrafficFilter, limit: number): Promise<TopPathRow[]> {
    this.calls.push({ method: 'listTopPaths', args: [filter, limit] });
    return this.topPaths;
  }

  async listPageStats(filter: TrafficFilter, limit: number): Promise<PageStatsRow[]> {
    this.calls.push({ method: 'listPageStats', args: [filter, limit] });
    return this.pageStats;
  }

  async listToolUsage(filter: TrafficFilter, grain: Grain, limit: number): Promise<ToolUsageRows> {
    this.calls.push({ method: 'listToolUsage', args: [filter, grain, limit] });
    return this.toolUsage;
  }

  async listCountries(filter: TrafficFilter, limit: number): Promise<GeoCountryRow[]> {
    this.calls.push({ method: 'listCountries', args: [filter, limit] });
    return this.countries;
  }

  async listCities(filter: TrafficFilter, limit: number): Promise<GeoCityRow[]> {
    this.calls.push({ method: 'listCities', args: [filter, limit] });
    return this.cities;
  }

  argsOf(method: WebQueryMethods): unknown[][] {
    return this.calls.filter((c) => c.method === method).map((c) => c.args);
  }

  /** Answers `rows` one macrotask later, tracking how many calls are in flight at once. */
  private async counted<T>(rows: T): Promise<T> {
    this.running += 1;
    this.maxConcurrent = Math.max(this.maxConcurrent, this.running);
    await new Promise((resolve) => setTimeout(resolve, 0));
    this.running -= 1;
    return rows;
  }
}

/** Records every access a service reports (the real PersonAccessRecorder is tested on its own). */
export class FakePersonAccess implements Pick<PersonAccessRecorder, 'record'> {
  readonly accesses: PersonAccess[] = [];

  async record(access: PersonAccess): Promise<void> {
    this.accesses.push(access);
  }
}

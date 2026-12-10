/**
 * THE route table — every endpoint of the API in one file, each path taken from ROUTES.
 * Read top to bottom: path → middleware chain → controller method (same name as the ROUTES leaf).
 */
import {
  appKeyParamsSchema,
  appSlugParamsSchema,
  breakdownOverviewQuerySchema,
  browserIngestEnvelopeSchema,
  createAppBodySchema,
  createKeyBodySchema,
  devicesOverviewQuerySchema,
  endpointDetailParamsSchema,
  endpointDetailQuerySchema,
  endpointListQuerySchema,
  ERROR_CODES,
  errorListQuerySchema,
  errorSummaryQuerySchema,
  expireKeyBodySchema,
  geoQuerySchema,
  liveOnlineQuerySchema,
  liveSnapshotQuerySchema,
  overviewAppsQuerySchema,
  overviewSummaryQuerySchema,
  overviewTimeseriesQuerySchema,
  pageDetailParamsSchema,
  pageDetailQuerySchema,
  pageListQuerySchema,
  privacyAccessLogQuerySchema,
  ROUTES,
  sdkConfigRequestSchema,
  serverIngestEnvelopeSchema,
  sessionListQuerySchema,
  sessionParamsSchema,
  sessionQuerySchema,
  toolDetailParamsSchema,
  toolDetailQuerySchema,
  toolUsageQuerySchema,
  topPathsQuerySchema,
  updateAppBodySchema,
  updateSdkConfigBodySchema,
  userActivityQuerySchema,
  userTotalsQuerySchema,
  userDailyQuerySchema,
  userDayQuerySchema,
  userDevicesQuerySchema,
  userKeyParamsSchema,
  userListQuerySchema,
  userPatternQuerySchema,
  userProfileQuerySchema,
  userSearchBodySchema,
  userTimelineQuerySchema,
} from '@nexus/shared';
import { Router } from 'express';

import type { Container } from '../../container';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware';

export function buildRouter(c: Container): Router {
  const r = Router();
  const ctl = c.controllers;
  const mw = c.middleware;
  const dashboard = [mw.ssoAuth, mw.dashboardCsrf];
  const admin = [...dashboard, mw.requireAdmin];

  // ─── Health (Docker healthchecks) ─────────────────────────────────────────
  r.get(ROUTES.health.live.path, ctl.health.live);
  r.get(ROUTES.health.ready.path, ctl.health.ready);

  // ─── Public docs (the link sent to other teams) ───────────────────────────
  r.get(ROUTES.docs.home.path, ctl.docs.home);
  r.get(ROUTES.docs.openapi.path, ctl.docs.openapi);
  r.get(ROUTES.docs.files.path, ctl.docs.files);

  // ─── Ingest (public contract v1) ──────────────────────────────────────────
  r.post(
    ROUTES.ingest.server.path,
    mw.ipFailureLimit,
    mw.serverIngestJsonBody,
    mw.serverKeyAuth,
    mw.serverRejectionRecorder,
    mw.serverKeyRateLimit,
    validateBody(serverIngestEnvelopeSchema, ERROR_CODES.INVALID_ENVELOPE),
    ctl.ingest.server,
  );
  // Browser: key in the BODY (sendBeacon, text/plain), so auth runs after parsing + envelope validation.
  // router.use (not r.options) keeps the route table to ROUTES leaves; it answers ONLY OPTIONS.
  // browserIngestEarlyCors FIRST: pre-auth errors (kill codes) are readable by registered origins.
  r.use(ROUTES.ingest.browser.path, mw.browserIngestPreflight);
  r.post(
    ROUTES.ingest.browser.path,
    mw.browserIngestEarlyCors,
    mw.browserIpFailureLimit,
    mw.beaconBody,
    mw.parseBeaconJson,
    validateBody(browserIngestEnvelopeSchema, ERROR_CODES.INVALID_ENVELOPE),
    mw.publishableKeyAuth,
    mw.browserRejectionRecorder,
    mw.browserIngestCors,
    mw.originGuard,
    mw.browserKeyRateLimit,
    mw.browserSessionRateLimit,
    ctl.ingest.browser,
  );
  r.get(ROUTES.ingest.verify.path, mw.ipFailureLimit, mw.anyKeyAuth, ctl.ingest.verify);
  // SDK remote config (ADR 0009): the browser chain with its OWN rate limiter (no ingest counters),
  // no session limiter and NO rejection recorder. text/plain body {key, client?} — no preflight.
  r.use(ROUTES.ingest.config.path, mw.browserIngestPreflight);
  r.post(
    ROUTES.ingest.config.path,
    mw.browserIngestEarlyCors,
    mw.browserIpFailureLimit,
    mw.beaconBody,
    mw.parseBeaconJson,
    validateBody(sdkConfigRequestSchema, ERROR_CODES.INVALID_ENVELOPE),
    mw.publishableKeyAuth,
    mw.browserIngestCors,
    mw.originGuard,
    mw.browserConfigRateLimit,
    ctl.ingest.config,
  );

  // ─── Dashboard: me ────────────────────────────────────────────────────────
  r.get(ROUTES.me.get.path, ...dashboard, ctl.me.get);

  // ─── Dashboard: apps & keys ───────────────────────────────────────────────
  r.get(ROUTES.apps.list.path, ...dashboard, ctl.apps.list);
  r.post(
    ROUTES.apps.create.path,
    ...admin,
    mw.dashboardJsonBody,
    validateBody(createAppBodySchema),
    ctl.apps.create,
  );
  r.patch(
    ROUTES.apps.update.path,
    ...admin,
    mw.dashboardJsonBody,
    validateParams(appSlugParamsSchema),
    validateBody(updateAppBodySchema),
    ctl.apps.update,
  );
  r.post(
    ROUTES.apps.createKey.path,
    ...admin,
    mw.dashboardJsonBody,
    validateParams(appSlugParamsSchema),
    validateBody(createKeyBodySchema),
    ctl.apps.createKey,
  );
  r.patch(
    ROUTES.apps.expireKey.path,
    ...admin,
    mw.dashboardJsonBody,
    validateParams(appKeyParamsSchema),
    validateBody(expireKeyBodySchema),
    ctl.apps.expireKey,
  );
  r.delete(
    ROUTES.apps.revokeKey.path,
    ...admin,
    validateParams(appKeyParamsSchema),
    ctl.apps.revokeKey,
  );
  r.patch(
    ROUTES.apps.updateSdkConfig.path,
    ...admin,
    mw.dashboardJsonBody,
    validateParams(appSlugParamsSchema),
    validateBody(updateSdkConfigBodySchema),
    ctl.apps.updateSdkConfig,
  );

  // ─── Dashboard: overview ──────────────────────────────────────────────────
  r.get(
    ROUTES.overview.summary.path,
    ...dashboard,
    validateQuery(overviewSummaryQuerySchema),
    ctl.overview.summary,
  );
  r.get(
    ROUTES.overview.timeseries.path,
    ...dashboard,
    validateQuery(overviewTimeseriesQuerySchema),
    ctl.overview.timeseries,
  );
  r.get(
    ROUTES.overview.apps.path,
    ...dashboard,
    validateQuery(overviewAppsQuerySchema),
    ctl.overview.apps,
  );
  r.get(
    ROUTES.overview.breakdown.path,
    ...dashboard,
    validateQuery(breakdownOverviewQuerySchema),
    ctl.overview.breakdown,
  );
  r.get(
    ROUTES.overview.devices.path,
    ...dashboard,
    validateQuery(devicesOverviewQuerySchema),
    ctl.overview.devices,
  );

  // ─── Dashboard: API routes ────────────────────────────────────────────────
  r.get(
    ROUTES.endpoints.list.path,
    ...dashboard,
    validateQuery(endpointListQuerySchema),
    ctl.endpoints.list,
  );
  r.get(
    ROUTES.endpoints.detail.path,
    ...dashboard,
    validateParams(endpointDetailParamsSchema),
    validateQuery(endpointDetailQuerySchema),
    ctl.endpoints.detail,
  );

  // ─── Dashboard: errors ────────────────────────────────────────────────────
  // ?userKey= narrows them to one person (PERSON_FILTERED_ROUTE_LEAVES): then admins only.
  r.get(
    ROUTES.errors.summary.path,
    ...dashboard,
    validateQuery(errorSummaryQuerySchema),
    mw.requireAdminForUserKey,
    ctl.errors.summary,
  );
  r.get(
    ROUTES.errors.list.path,
    ...dashboard,
    validateQuery(errorListQuerySchema),
    mw.requireAdminForUserKey,
    ctl.errors.list,
  );

  // ─── Dashboard: users ─────────────────────────────────────────────────────
  r.get(ROUTES.users.list.path, ...dashboard, validateQuery(userListQuerySchema), ctl.users.list);
  // Before `/:userKey`, which would otherwise answer it with a 400 (not a user key).
  r.get(
    ROUTES.users.activity.path,
    ...dashboard,
    validateQuery(userActivityQuerySchema),
    ctl.users.activity,
  );
  // Before `/:userKey` too. A count of calls, not of one person: open to viewers like the list.
  r.get(
    ROUTES.users.totals.path,
    ...dashboard,
    validateQuery(userTotalsQuerySchema),
    ctl.users.totals,
  );
  // POST so the typed email stays out of the URL (ADR 0006); registered before `/:userKey`.
  r.post(
    ROUTES.users.search.path,
    ...dashboard,
    mw.dashboardJsonBody,
    validateBody(userSearchBodySchema),
    ctl.users.search,
  );
  // Person-level leaves (PERSON_ROUTE_LEAVES): admins only; each answer is access-logged.
  r.get(
    ROUTES.users.profile.path,
    ...admin,
    validateParams(userKeyParamsSchema),
    validateQuery(userProfileQuerySchema),
    ctl.users.profile,
  );
  r.get(
    ROUTES.users.timeline.path,
    ...admin,
    validateParams(userKeyParamsSchema),
    validateQuery(userTimelineQuerySchema),
    ctl.users.timeline,
  );
  r.get(
    ROUTES.users.devices.path,
    ...admin,
    validateParams(userKeyParamsSchema),
    validateQuery(userDevicesQuerySchema),
    ctl.users.devices,
  );
  r.get(
    ROUTES.users.daily.path,
    ...admin,
    validateParams(userKeyParamsSchema),
    validateQuery(userDailyQuerySchema),
    ctl.users.daily,
  );
  r.get(
    ROUTES.users.day.path,
    ...admin,
    validateParams(userKeyParamsSchema),
    validateQuery(userDayQuerySchema),
    ctl.users.day,
  );
  r.get(
    ROUTES.users.pattern.path,
    ...admin,
    validateParams(userKeyParamsSchema),
    validateQuery(userPatternQuerySchema),
    ctl.users.pattern,
  );

  // ─── Dashboard: journeys ──────────────────────────────────────────────────
  // ?userKey= narrows the list to one person (PERSON_FILTERED_ROUTE_LEAVES): then admins only.
  r.get(
    ROUTES.journeys.sessions.path,
    ...dashboard,
    validateQuery(sessionListQuerySchema),
    mw.requireAdminForUserKey,
    ctl.journeys.sessions,
  );
  // Open route; a visit of a VERIFIED person is admin-only and access-logged in the service
  // (it depends on the data). @see ../../services/journey.service.ts JourneyService.session
  r.get(
    ROUTES.journeys.session.path,
    ...dashboard,
    validateParams(sessionParamsSchema),
    validateQuery(sessionQuerySchema),
    ctl.journeys.session,
  );
  r.get(
    ROUTES.journeys.topPaths.path,
    ...dashboard,
    validateQuery(topPathsQuerySchema),
    ctl.journeys.topPaths,
  );

  // ─── Dashboard: pages & tools ─────────────────────────────────────────────
  r.get(ROUTES.pages.list.path, ...dashboard, validateQuery(pageListQuerySchema), ctl.pages.list);
  r.get(
    ROUTES.pages.detail.path,
    ...dashboard,
    validateParams(pageDetailParamsSchema),
    validateQuery(pageDetailQuerySchema),
    ctl.pages.detail,
  );
  r.get(
    ROUTES.tools.usage.path,
    ...dashboard,
    validateQuery(toolUsageQuerySchema),
    ctl.tools.usage,
  );
  r.get(
    ROUTES.tools.detail.path,
    ...dashboard,
    validateParams(toolDetailParamsSchema),
    validateQuery(toolDetailQuerySchema),
    ctl.tools.detail,
  );

  // ─── Dashboard: geography ─────────────────────────────────────────────────
  r.get(ROUTES.geo.countries.path, ...dashboard, validateQuery(geoQuerySchema), ctl.geo.countries);
  r.get(ROUTES.geo.cities.path, ...dashboard, validateQuery(geoQuerySchema), ctl.geo.cities);

  // ─── Dashboard: live (REST backfill; the stream is Socket.io — src/socket.ts) ─
  r.get(
    ROUTES.live.snapshot.path,
    ...dashboard,
    validateQuery(liveSnapshotQuerySchema),
    ctl.live.snapshot,
  );
  // ?userKey= = the person page's "online now" badge (PERSON_FILTERED_ROUTE_LEAVES): admins only.
  r.get(
    ROUTES.live.online.path,
    ...dashboard,
    validateQuery(liveOnlineQuerySchema),
    mw.requireAdminForUserKey,
    ctl.live.online,
  );

  // ─── Dashboard: integration health ────────────────────────────────────────
  r.get(ROUTES.integration.health.path, ...dashboard, ctl.integration.health);

  // ─── Dashboard: privacy & access (admins only) ────────────────────────────
  r.get(
    ROUTES.privacy.accessLog.path,
    ...admin,
    validateQuery(privacyAccessLogQuerySchema),
    ctl.privacy.accessLog,
  );

  return r;
}

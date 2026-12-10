/**
 * `traffic.anonymous_hits`: hourly counts of API calls that were NOT stored because no verified
 * person made them, in the apps of ANONYMOUS_HIT_APPS (ADR 0022). Written by the ingest (WRITE pool),
 * read by the People page (QUERY pool) — the container builds one instance per pool.
 *
 * INVARIANTS
 * - Additive upsert per (app, environment, IST hour of occurred_at): ONE statement per batch.
 * - Reads are bounded by the window (to the hour), the app and the environment filter, like every
 *   dashboard read (environmentConditions).
 * - Holds no route, path, person or IP: only how many calls there were.
 * @see ../../migrations/0015_anonymous_hits.sql
 */
import type { Environment } from '@nexus/shared';
import type { Pool } from 'pg';

import type { Executor } from '../db/executor';
import { bucketExpr, ParamList } from '../db/sql';
import type { TrafficFilter } from '../domain/filters';
import { environmentConditions } from './api-request-query.repository';

/** One call that was counted instead of stored. */
export interface AnonymousHit {
  environment: Environment;
  occurredAt: Date;
}

export class AnonymousHitRepository {
  constructor(private readonly db: Pool) {}

  /** Adds `hits` to their (environment, IST hour) rows of `appId`; no-op for an empty list. */
  async increment(
    appId: string,
    hits: readonly AnonymousHit[],
    exec: Executor = this.db,
  ): Promise<void> {
    if (hits.length === 0) return;
    await exec.query(
      `INSERT INTO traffic.anonymous_hits (app_id, environment, bucket_hour, hits)
       SELECT $1::uuid, h.environment, ${bucketExpr('hour', 'h.occurred_at')}, count(*)::int
         FROM unnest($2::text[], $3::timestamptz[]) AS h(environment, occurred_at)
        GROUP BY 2, 3
       ON CONFLICT (app_id, environment, bucket_hour) DO UPDATE
          SET hits = traffic.anonymous_hits.hits + EXCLUDED.hits`,
      [appId, hits.map((hit) => hit.environment), hits.map((hit) => hit.occurredAt)],
    );
  }

  /**
   * Σ hits of the hours that START inside [from, to) — the window matched to the hour (the counts
   * are hourly), same app and environment filter as the totals they sit beside.
   */
  async countHits(filter: TrafficFilter, exec: Executor = this.db): Promise<number> {
    const params = new ParamList();
    const where = [
      `h.bucket_hour >= ${bucketExpr('hour', `${params.add(filter.from)}::timestamptz`)}`,
      `h.bucket_hour < ${params.add(filter.to)}`,
    ];
    if (filter.appId !== undefined) where.push(`h.app_id = ${params.add(filter.appId)}`);
    where.push(...environmentConditions('h', filter, params));
    const { rows } = await exec.query<{ hits: number }>(
      `SELECT coalesce(sum(h.hits), 0)::int AS hits
         FROM traffic.anonymous_hits h
        WHERE ${where.join(' AND ')}`,
      params.values,
    );
    return rows[0]?.hits ?? 0;
  }
}

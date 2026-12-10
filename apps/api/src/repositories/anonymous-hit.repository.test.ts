/**
 * SQL-shape tests (no database) of AnonymousHitRepository (ADR 0022). Results are covered by
 * test/db/analytics-queries.integration.test.ts (UserService.totals) and the privileges suite.
 */
import type { Pool } from 'pg';
import { describe, expect, it } from 'vitest';

import type { TrafficFilter } from '../domain/filters';
import { AnonymousHitRepository } from './anonymous-hit.repository';

class RecordingExecutor {
  readonly statements: Array<{ text: string; values: unknown[] }> = [];
  rows: unknown[] = [];
  async query(text: string, values: unknown[] = []) {
    this.statements.push({ text, values });
    return { rows: this.rows };
  }
}

function build() {
  const exec = new RecordingExecutor();
  return { exec, repo: new AnonymousHitRepository(exec as unknown as Pool) };
}

const APP_ID = '11111111-1111-4111-8111-111111111111';
const FILTER: TrafficFilter = {
  from: new Date('2026-10-01T00:00:00Z'),
  to: new Date('2026-10-02T00:00:00Z'),
  appId: APP_ID,
  environments: ['prod'],
};

describe('AnonymousHitRepository.increment', () => {
  it('upserts a whole batch in ONE additive statement grouped by environment and IST hour', async () => {
    const { exec, repo } = build();
    const at = new Date('2026-10-01T05:10:00Z');
    await repo.increment(APP_ID, [
      { environment: 'prod', occurredAt: at },
      { environment: 'staging', occurredAt: at },
    ]);
    expect(exec.statements).toHaveLength(1);
    const [statement] = exec.statements;
    expect(statement?.text).toContain('FROM unnest($2::text[], $3::timestamptz[])');
    expect(statement?.text).toContain('GROUP BY 2, 3');
    expect(statement?.text).toContain('ON CONFLICT (app_id, environment, bucket_hour) DO UPDATE');
    expect(statement?.text).toContain('hits = traffic.anonymous_hits.hits + EXCLUDED.hits');
    expect(statement?.values).toEqual([APP_ID, ['prod', 'staging'], [at, at]]);
  });

  it('does nothing for an empty list', async () => {
    const { exec, repo } = build();
    await repo.increment(APP_ID, []);
    expect(exec.statements).toEqual([]);
  });
});

describe('AnonymousHitRepository.countHits', () => {
  it('sums the hours of the window with the app and environment bound as values', async () => {
    const { exec, repo } = build();
    exec.rows = [{ hits: 7 }];
    expect(await repo.countHits(FILTER)).toBe(7);
    const [statement] = exec.statements;
    expect(statement?.text).toContain('h.bucket_hour >= date_bin(');
    expect(statement?.text).toContain('h.bucket_hour < $2');
    expect(statement?.text).toContain('h.app_id = $3');
    expect(statement?.text).toContain('h.environment = ANY($4::text[])');
    expect(statement?.values).toEqual([FILTER.from, FILTER.to, APP_ID, ['prod']]);
  });

  it('reads every app and environment when the filter keeps them all, and 0 without a row', async () => {
    const { exec, repo } = build();
    expect(await repo.countHits({ ...FILTER, appId: undefined, environments: null })).toBe(0);
    expect(exec.statements[0]?.text).not.toContain('app_id =');
    expect(exec.statements[0]?.text).not.toContain('environment');
  });
});

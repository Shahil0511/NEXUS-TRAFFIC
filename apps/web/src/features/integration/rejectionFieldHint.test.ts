import { EVENT_TIME_SCHEMA_PATHS, ORIGIN_CLASS_SCHEMA_PATHS } from '@nexus/shared';
import { describe, expect, it } from 'vitest';

import { rejectionFieldHint } from './integrationCopy';

describe('rejectionFieldHint', () => {
  it('explains the time-window side', () => {
    expect(rejectionFieldHint(EVENT_TIME_SCHEMA_PATHS.future)).toMatch(/minutes ahead/);
    expect(rejectionFieldHint(EVENT_TIME_SCHEMA_PATHS.past)).toMatch(/older than 7 days/);
  });

  it('has a plain hint for every origin class', () => {
    for (const path of Object.values(ORIGIN_CLASS_SCHEMA_PATHS)) {
      expect(rejectionFieldHint(path), path).toBeTruthy();
    }
    expect(rejectionFieldHint(ORIGIN_CLASS_SCHEMA_PATHS.loopback)).toMatch(/localhost/);
  });

  it('gives no hint for a zod path, a constraint name, the old bare occurredAt or none', () => {
    for (const path of ['status', 'events.*.path', 'api_requests_path_check', 'occurredAt', '', null]) {
      expect(rejectionFieldHint(path)).toBeNull();
    }
  });
});

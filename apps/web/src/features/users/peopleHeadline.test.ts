import type { UserTotalsDto } from '@nexus/shared';
import { describe, expect, it } from 'vitest';

import type { SentencePart } from '@/components/HeadlineSentence';
import { findBannedWords } from '@/lib/neutralCopy';
import { PAGES, withQuery } from '@/lib/pages';
import { USER_KEY, USER_TOTALS, userSummary } from '@/test/fixtures';

import { peopleHeadline, requestsWithoutPerson, uniquePeople } from './peopleHeadline';

const LINK_QUERY = { app: 'nexus-portal', range: '7d' };
const ROUTES_HREF = withQuery(PAGES.endpoints(), LINK_QUERY);

/** The sentence as one string (what a reader reads). */
function textOf(parts: readonly SentencePart[]): string {
  return parts.map((part) => (typeof part === 'string' ? part : part.text)).join('');
}

function totals(
  requests: Partial<UserTotalsDto['requests']>,
  people = USER_TOTALS.people,
): UserTotalsDto {
  const parts = { byPeople: 0, notSignedIn: 0, claimedOnly: 0, ...requests };
  return {
    ...USER_TOTALS,
    people,
    requests: { ...parts, total: parts.byPeople + parts.notSignedIn + parts.claimedOnly },
  };
}

describe('peopleHeadline', () => {
  it('splits the total into verified people and no verified person, the total opening API Routes', () => {
    const parts = peopleHeadline(USER_TOTALS, LINK_QUERY);
    expect(textOf(parts)).toBe(
      '29,507 API calls in this range: 23,450 by 68 verified people and 6,057 with no verified person. 57 of them carry an email only the browser claimed.',
    );
    const links = parts.flatMap((part) =>
      typeof part !== 'string' && part.href ? [[part.text, part.href]] : [],
    );
    expect(links).toEqual([['29,507 API calls', ROUTES_HREF]]);
    expect(findBannedWords(textOf(parts))).toEqual([]);
  });

  it('explains the gap with an (i) on its number', () => {
    const gap = peopleHeadline(USER_TOTALS, LINK_QUERY).find(
      (part) => typeof part !== 'string' && part.text === '6,057',
    );
    expect(gap).toMatchObject({ info: { label: 'API calls with no verified person' } });
  });

  it('adds up: the parts of the sentence equal the total (the numbers people check)', () => {
    const { total, byPeople } = USER_TOTALS.requests;
    expect(byPeople + requestsWithoutPerson(USER_TOTALS)).toBe(total);
  });

  it('leaves the claimed part out when no call carries a claimed email', () => {
    expect(textOf(peopleHeadline(totals({ byPeople: 90, notSignedIn: 10 }), LINK_QUERY))).toBe(
      '100 API calls in this range: 90 by 68 verified people and 10 with no verified person.',
    );
  });

  it('says "all by" when every call has a verified person', () => {
    expect(textOf(peopleHeadline(totals({ byPeople: 2_594 }, 11), LINK_QUERY))).toBe(
      '2,594 API calls in this range, all by 11 verified people.',
    );
    expect(textOf(peopleHeadline(totals({ byPeople: 1 }, 1), LINK_QUERY))).toBe(
      '1 API call in this range, all by 1 verified person.',
    );
  });

  it('handles a range without API calls', () => {
    expect(textOf(peopleHeadline(totals({}, 3), LINK_QUERY))).toBe(
      '3 verified people active in this range, with no API call.',
    );
    expect(textOf(peopleHeadline(totals({}, 0), LINK_QUERY))).toBe(
      'No verified person and no API call in this range.',
    );
  });
});

describe('uniquePeople', () => {
  it('keeps the first copy of a person and the order', () => {
    const other = userSummary({ userKey: 'b'.repeat(64), email: 'planner@libas.in' });
    const rows = [userSummary(), other, userSummary({ requests: 1 })];
    expect(uniquePeople(rows).map((row) => [row.userKey, row.requests])).toEqual([
      [USER_KEY, 1_234],
      [other.userKey, 1_234],
    ]);
  });
});

describe('peopleHeadline — calls not counted (ADR 0022)', () => {
  it('names them after the counted numbers, with an (i), and never adds them to the total', () => {
    const parts = peopleHeadline(
      { ...totals({ byPeople: 23_244 }, 69), anonymousHits: 2_224 },
      LINK_QUERY,
    );
    expect(textOf(parts)).toBe(
      '23,244 API calls in this range, all by 69 verified people. Not counted: 2,224 calls without a signed-in person.',
    );
    const hits = parts.find((part) => typeof part !== 'string' && part.text === '2,224 calls');
    expect(hits).toMatchObject({ info: { label: 'Calls not counted' } });
    expect(findBannedWords(textOf(parts))).toEqual([]);
  });

  it('handles one call and a range with nothing counted', () => {
    expect(textOf(peopleHeadline({ ...totals({}, 0), anonymousHits: 1 }, LINK_QUERY))).toBe(
      'No verified person and no API call in this range. Not counted: 1 call without a signed-in person.',
    );
  });
});

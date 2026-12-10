import type { UserSummaryDto, UserTotalsDto } from '@nexus/shared';

import type { SentencePart } from '@/components/HeadlineSentence';
import { countPhrase, verifiedPeople } from '@/lib/countPhrase';
import { formatInteger } from '@/lib/format';
import { METRIC_COPY, metricInfo } from '@/lib/metricCopy';
import { PAGES, withQuery } from '@/lib/pages';

type LinkQuery = Readonly<Record<string, string | undefined>>;

/** API calls with no verified person: anonymous ones plus browser-claimed ones. */
export function requestsWithoutPerson(totals: UserTotalsDto): number {
  return totals.requests.notSignedIn + totals.requests.claimedOnly;
}

/**
 * WHY: the People list shows verified people only, so its "API calls" column never adds up to the
 * Overview total; this sentence opens the page with the reconciliation instead of leaving the
 * reader to find the gap: "29,507 API calls in this range: 23,450 by 68 verified people and
 * 6,057 with no verified person (i)." The total opens API Routes (where the calls are listed by
 * route) with the same filters; " 120 of them carry an email only the browser claimed." is added
 * when there are any. Calls counted instead of stored (ADR 0022) close the sentence — "Not counted:
 * 2,224 calls without a signed-in person (i)." — and are never added to a number before it.
 * Singulars handled. Pure.
 */
export function peopleHeadline(totals: UserTotalsDto, linkQuery: LinkQuery): SentencePart[] {
  return [...countedParts(totals, linkQuery), ...notCountedParts(totals.anonymousHits)];
}

/** " Not counted: 2,224 calls without a signed-in person (i)." — empty when there is none. */
function notCountedParts(hits: number): SentencePart[] {
  if (hits === 0) return [];
  return [
    ' Not counted: ',
    {
      text: countPhrase(hits, 'call', 'calls'),
      info: { label: METRIC_COPY.anonymousHits.label, text: metricInfo('anonymousHits') },
    },
    ' without a signed-in person.',
  ];
}

/** The stored API calls: total, by verified people, with no verified person. */
function countedParts(totals: UserTotalsDto, linkQuery: LinkQuery): SentencePart[] {
  const { total, byPeople, claimedOnly } = totals.requests;
  const people = { text: verifiedPeople(totals.people) };
  if (total === 0) {
    return totals.people === 0
      ? ['No verified person and no API call in this range.']
      : [people, ' active in this range, with no API call.'];
  }
  const calls = {
    text: countPhrase(total, 'API call', 'API calls'),
    href: withQuery(PAGES.endpoints(), linkQuery),
  };
  const without = requestsWithoutPerson(totals);
  if (without === 0) return [calls, ' in this range, all by ', people, '.'];
  return [
    calls,
    ' in this range: ',
    { text: formatInteger(byPeople) },
    ' by ',
    people,
    ' and ',
    {
      text: formatInteger(without),
      info: {
        label: METRIC_COPY.requestsWithoutPerson.label,
        text: metricInfo('requestsWithoutPerson'),
      },
    },
    ' with no verified person.',
    ...(claimedOnly > 0
      ? [
          ' ',
          { text: formatInteger(claimedOnly) },
          ' of them carry an email only the browser claimed.',
        ]
      : []),
  ];
}

/**
 * WHY: "Load more" pages the list by OFFSET while new activity reorders it (most recently active
 * first), so a person can come back on a later page. Keeping the first copy means a person is
 * never shown — or added up — twice. Pure; keeps the order.
 */
export function uniquePeople(rows: readonly UserSummaryDto[]): UserSummaryDto[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (seen.has(row.userKey)) return false;
    seen.add(row.userKey);
    return true;
  });
}

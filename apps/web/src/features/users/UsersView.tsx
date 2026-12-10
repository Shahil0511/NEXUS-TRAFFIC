'use client';

import type { TimeWindowQuery, UserSort, UserSummaryDto } from '@nexus/shared';
import { Search, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { AppChipList } from '@/components/AppChip';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { HeadlineSentence } from '@/components/HeadlineSentence';
import { ErrorState } from '@/components/ErrorState';
import { LoadMoreButton } from '@/components/LoadMoreButton';
import { PageHeader } from '@/components/PageHeader';
import { RelativeTime } from '@/components/RelativeTime';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { WidenRangeButton } from '@/components/WidenRangeButton';
import { filterLinkQuery, useGlobalFilters } from '@/features/filters/useGlobalFilters';
import { useCanOpenPersonPages } from '@/features/me/useCanOpenPersonPages';
import { formatInteger } from '@/lib/format';
import { METRIC_COPY, metricInfo } from '@/lib/metricCopy';
import { PAGES, withQuery } from '@/lib/pages';
import { useDebouncedValue } from '@/lib/useDebouncedValue';

import { peopleHeadline, uniquePeople } from './peopleHeadline';
import { useUserList } from './useUserList';
import { useUserListParams } from './useUserListParams';
import { useUserSearch } from './useUserSearch';
import { useUserTotals } from './useUserTotals';

const SEARCH_DEBOUNCE_MS = 300;
/** Rows per "Load more". */
const PAGE_SIZE = 50;

/**
 * The table columns; `sortKey` values are the API whitelist (USER_SORT_VALUES): the count columns and
 * First / Last activity all sort (count sorts restored by ADR 0018). Each user opens its profile
 * through the OPAQUE userKey (PAGES); each app chip opens that app's page — so "who uses which app" is
 * one click either way. "Failed" opens the user's failures on Errors.
 * Both person links are admin-only (the API refuses everyone else), so with `canOpenPerson` false
 * the email and the failed count are plain text.
 */
export function userColumns(
  filters: TimeWindowQuery,
  canOpenPerson: boolean,
): DataTableColumn<UserSummaryDto, UserSort>[] {
  const linkQuery = filterLinkQuery(filters);
  return [
    {
      id: 'user',
      header: 'Person',
      className: 'w-full max-w-0',
      cell: (row) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-2xs font-semibold text-accent-foreground uppercase"
          >
            {row.email.slice(0, 2)}
          </span>
          <span className="min-w-0 space-y-1">
            {canOpenPerson ? (
              <Link
                href={withQuery(PAGES.userDetail(row.userKey), linkQuery)}
                className="block truncate rounded-sm outline-none hover:text-link focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                {row.email}
              </Link>
            ) : (
              <span className="block truncate">{row.email}</span>
            )}
            <AppChipList apps={row.apps} linkQuery={linkQuery} />
          </span>
        </span>
      ),
    },
    {
      id: 'requests',
      header: 'API calls',
      hint: metricInfo('requests'),
      sortKey: 'requests',
      align: 'right',
      cell: (row) => formatInteger(row.requests),
    },
    {
      id: 'failed',
      header: 'Failed',
      hint: metricInfo('failedRequests'),
      sortKey: 'failed',
      align: 'right',
      cell: (row) =>
        row.failedRequests > 0 && !canOpenPerson ? (
          <span className="font-medium text-destructive">{formatInteger(row.failedRequests)}</span>
        ) : row.failedRequests > 0 ? (
          <Link
            href={withQuery(PAGES.errors(), { ...linkQuery, userKey: row.userKey })}
            className="rounded-sm font-medium text-destructive underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
            aria-label={`${formatInteger(row.failedRequests)} failed requests of ${row.email}`}
          >
            {formatInteger(row.failedRequests)}
          </Link>
        ) : (
          <span className="text-muted-foreground">0</span>
        ),
    },
    {
      id: 'pageViews',
      header: 'Page views',
      hint: metricInfo('pageViews'),
      sortKey: 'pageViews',
      align: 'right',
      cell: (row) => formatInteger(row.pageViews),
    },
    {
      id: 'sessions',
      header: 'Visits',
      hint: metricInfo('sessions'),
      sortKey: 'sessions',
      align: 'right',
      cell: (row) => formatInteger(row.sessions),
    },
    {
      id: 'firstSeen',
      header: METRIC_COPY.firstActivityInRange.label,
      hint: metricInfo('firstActivityInRange'),
      sortKey: 'firstSeen',
      align: 'right',
      className: 'whitespace-nowrap text-muted-foreground',
      cell: (row) => <RelativeTime iso={row.firstSeenAt} />,
    },
    {
      id: 'lastSeen',
      header: METRIC_COPY.lastActivityInRange.label,
      hint: metricInfo('lastActivityInRange'),
      sortKey: 'lastSeen',
      align: 'right',
      className: 'whitespace-nowrap text-muted-foreground',
      cell: (row) => <RelativeTime iso={row.lastSeenAt} />,
    },
  ];
}

/**
 * The People page: every VERIFIED identity (SSO cookie or app-attested) active in the window, sorted
 * server-side by any column but Person (`?sort=&dir=`, default most recently active), with the apps each uses. Browser-claimed emails are never users — they
 * appear, flagged, on sessions. The email search is sent in a POST body and kept in React state
 * only: an email never lands in the URL, the browser history or an access log (ADR 0006).
 * The opening sentence (peopleHeadline) splits the range's API calls into those of verified people
 * and those with no verified person, so this list and the Overview total reconcile on screen.
 */
export function UsersView() {
  const { filters } = useGlobalFilters();
  const { sort, dir, setSort } = useUserListParams();
  const [draft, setDraft] = useState('');
  const search = useDebouncedValue(draft, SEARCH_DEBOUNCE_MS).trim();
  const searching = search !== '';

  const listed = useUserList({ ...filters, sort, dir, limit: PAGE_SIZE }, { enabled: !searching });
  const found = useUserSearch(
    { ...filters, search, sort, dir, limit: PAGE_SIZE },
    { enabled: searching },
  );
  const query = searching ? found : listed;

  const totals = useUserTotals(filters);
  const rows = useMemo(
    () => (query.data ? uniquePeople(query.data.pages.flatMap((page) => page.items)) : undefined),
    [query.data],
  );
  const canOpenPerson = useCanOpenPersonPages();
  const columns = useMemo(() => userColumns(filters, canOpenPerson), [filters, canOpenPerson]);
  const linkQuery = filterLinkQuery(filters);

  return (
    <div className="space-y-6">
      <PageHeader
        title="People"
        description={
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Verified identities only (SSO or app-attested) — browser claims are never counted
          </span>
        }
        headline={
          totals.data ? (
            <HeadlineSentence
              parts={peopleHeadline(totals.data, linkQuery)}
              className="break-words"
            />
          ) : totals.isPending ? (
            <Skeleton className="h-7 w-full max-w-xl" />
          ) : null
        }
        actions={
          <label className="relative block w-full sm:w-72">
            <span className="sr-only">Search people</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Search by email…"
              className="pl-8"
              autoComplete="off"
            />
          </label>
        }
      />
      <Card className="overflow-hidden" aria-busy={query.isFetching}>
        {query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <>
            <DataTable
              caption="People"
              columns={columns}
              rows={rows}
              rowKey={(row) => row.userKey}
              sort={{ sort, dir }}
              onSortChange={setSort}
              loading={query.isPending}
              empty={
                <EmptyState
                  title={
                    searching ? 'No person matches your search' : 'No verified people in this range'
                  }
                  description={
                    searching
                      ? 'Search matches part of the email address, e.g. buyer@libas.in.'
                      : 'People appear once an app sends verified identities (SSO cookie or app-attested). Try a longer range.'
                  }
                  action={<WidenRangeButton />}
                />
              }
            />
            {rows && rows.length > 0 ? (
              <LoadMoreButton
                shown={rows.length}
                hasMore={query.hasNextPage}
                loading={query.isFetchingNextPage}
                onLoadMore={() => void query.fetchNextPage()}
              />
            ) : null}
          </>
        )}
      </Card>
    </div>
  );
}

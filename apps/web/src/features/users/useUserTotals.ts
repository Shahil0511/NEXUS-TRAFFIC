'use client';

import type { UserTotalsQuery } from '@nexus/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { qk } from '@/lib/query/keys';

/**
 * WHY: the People page's opening sentence — the range's API calls split into those of verified
 * people (the list's column) and those with no verified person, so the list and the Overview total
 * reconcile on screen.
 * Chain: api.users.totals → ROUTES.users.totals → UserController.totals → UserService.totals →
 * ApiRequestQueryRepository.summarizeRequestIdentity + WebEventQueryRepository.countIdentifiedUsers.
 */
export function useUserTotals(query: UserTotalsQuery) {
  return useQuery({
    queryKey: qk.users.totals(query),
    queryFn: ({ signal }) => api.users.totals(query, { signal }),
    placeholderData: keepPreviousData,
  });
}

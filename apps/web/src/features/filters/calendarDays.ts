/**
 * Pure day arithmetic of the range calendar, on IST calendar days written "YYYY-MM-DD".
 *
 * WHY: the custom range is chosen in whole IST days (no time). A day string has no time zone, so
 * adding days or laying out a month is done on UTC midnights and never depends on the viewer's
 * laptop clock zone. Conversion from / to instants lives in lib/format (toIstDay, istDayStart).
 */
import { RANGE_DURATIONS_MS } from '@nexus/shared';

import { istDayStart, toIstDay } from '@/lib/format';

const DAY_MS = RANGE_DURATIONS_MS.today;
/** Weeks start on Monday (en-IN). */
export const WEEKDAY_LABELS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;

/** A chosen range of whole days, both ends included. */
export interface DayRange {
  start: string;
  end: string;
}

/** What the calendar holds: the first day clicked, and the other end once it is clicked. */
export interface CalendarSelection {
  start: string;
  end: string | null;
}

function utcMidnight(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

function dayOfUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** "2026-10-31" + 1 → "2026-11-01". */
export function addDays(day: string, days: number): string {
  return dayOfUtc(utcMidnight(day) + days * DAY_MS);
}

/** Days from `start` to `end`, both included ("2026-10-01".."2026-10-01" → 1). */
export function daysBetween(start: string, end: string): number {
  return Math.round((utcMidnight(end) - utcMidnight(start)) / DAY_MS) + 1;
}

/** "2026-10" + 1 → "2026-11"; months are "YYYY-MM". */
export function addMonths(month: string, months: number): string {
  const [year, index] = month.split('-').map(Number) as [number, number];
  return dayOfUtc(Date.UTC(year, index - 1 + months, 1)).slice(0, 7);
}

/**
 * The month as weeks of 7 cells, Monday first; cells outside the month are null.
 * "2026-10" (1 Oct is a Thursday) → [[null, null, null, '2026-10-01', …], …].
 */
export function monthGrid(month: string): Array<Array<string | null>> {
  const first = `${month}-01`;
  const leading = (new Date(utcMidnight(first)).getUTCDay() + 6) % 7;
  const length = daysBetween(first, addDays(`${addMonths(month, 1)}-01`, -1));
  const cells: Array<string | null> = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length }, (_, i) => addDays(first, i)),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/**
 * The next selection after a click: the first click (or a click once both ends are set) starts a
 * new range of one day; the second sets the other end, in whichever order the two days came.
 */
export function nextSelection(current: CalendarSelection | null, day: string): CalendarSelection {
  if (!current || current.end !== null) return { start: day, end: null };
  return day < current.start
    ? { start: day, end: current.start }
    : { start: current.start, end: day };
}

/** The window of whole days: 00:00 IST of `start` up to 00:00 IST after `end` (exclusive). */
export function windowOfDays(range: DayRange): { from: string; to: string } {
  return { from: istDayStart(range.start), to: istDayStart(addDays(range.end, 1)) };
}

/** The whole IST days an instant window touches (`to` exclusive), e.g. to show it on the calendar. */
export function daysOfWindow(from: string, to: string): DayRange {
  const lastInstant = Math.max(Date.parse(from), Date.parse(to) - 1);
  return { start: toIstDay(from), end: toIstDay(new Date(lastInstant).toISOString()) };
}

import { describe, expect, it } from 'vitest';

import {
  addDays,
  addMonths,
  daysBetween,
  daysOfWindow,
  monthGrid,
  nextSelection,
  windowOfDays,
} from './calendarDays';

describe('calendar day arithmetic', () => {
  it('adds days and months across month and year ends', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(daysBetween('2026-10-01', '2026-10-01')).toBe(1);
    expect(daysBetween('2026-09-28', '2026-10-04')).toBe(7);
  });

  it('lays a month out in Monday-first weeks', () => {
    const october = monthGrid('2026-10');
    expect(october[0]).toEqual([
      null,
      null,
      null,
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
      '2026-10-04',
    ]);
    expect(october.flat().filter(Boolean)).toHaveLength(31);
    expect(october.every((week) => week.length === 7)).toBe(true);
    expect(october.at(-1)).toEqual([
      '2026-10-26',
      '2026-10-27',
      '2026-10-28',
      '2026-10-29',
      '2026-10-30',
      '2026-10-31',
      null,
    ]);
  });
});

describe('nextSelection', () => {
  it('starts with one day, then sets the other end in either order', () => {
    const first = nextSelection(null, '2026-10-05');
    expect(first).toEqual({ start: '2026-10-05', end: null });
    expect(nextSelection(first, '2026-10-09')).toEqual({ start: '2026-10-05', end: '2026-10-09' });
    expect(nextSelection(first, '2026-10-02')).toEqual({ start: '2026-10-02', end: '2026-10-05' });
  });

  it('starts over once both ends are set', () => {
    expect(nextSelection({ start: '2026-10-02', end: '2026-10-05' }, '2026-10-20')).toEqual({
      start: '2026-10-20',
      end: null,
    });
  });
});

describe('windows of whole IST days', () => {
  it('runs from 00:00 IST of the first day to 00:00 IST after the last', () => {
    const window = windowOfDays({ start: '2026-10-01', end: '2026-10-05' });
    expect(window).toEqual({ from: '2026-10-01T00:00:00+05:30', to: '2026-10-06T00:00:00+05:30' });
    expect(daysOfWindow(window.from, window.to)).toEqual({
      start: '2026-10-01',
      end: '2026-10-05',
    });
  });

  it('reads the IST days an older timed window touches', () => {
    expect(daysOfWindow('2026-10-01T04:00:00Z', '2026-10-02T20:00:00Z')).toEqual({
      start: '2026-10-01',
      end: '2026-10-03',
    });
  });
});

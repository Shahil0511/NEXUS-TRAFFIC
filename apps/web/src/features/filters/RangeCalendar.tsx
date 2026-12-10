'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { formatDay, istDayStart } from '@/lib/format';
import { cn } from '@/lib/utils';

import {
  addDays,
  addMonths,
  monthGrid,
  WEEKDAY_LABELS,
  type CalendarSelection,
} from './calendarDays';

const monthTitle = new Intl.DateTimeFormat('en-IN', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

interface RangeCalendarProps {
  /** Shown month, "YYYY-MM". */
  month: string;
  onMonthChange: (month: string) => void;
  selection: CalendarSelection | null;
  onPick: (day: string) => void;
  /** Today in IST: later days cannot be picked, and no later month is shown. */
  today: string;
  /** While only the start is set: days farther than this from it are disabled. */
  maxDays: number;
}

/**
 * WHY: a one-month calendar of whole IST days for the custom range — click the first day, then the
 * last (either order); no time to type. Future days, and while one end is set the days that would
 * make the range longer than the page accepts, are disabled. Days are buttons named by their full
 * date, so a screen reader hears "Thu, 1 Oct 2026" and whether it is selected.
 */
export function RangeCalendar({
  month,
  onMonthChange,
  selection,
  onPick,
  today,
  maxDays,
}: RangeCalendarProps) {
  const thisMonth = today.slice(0, 7);
  const pendingStart = selection && selection.end === null ? selection.start : null;
  const isDisabled = (day: string) =>
    day > today ||
    (pendingStart !== null &&
      (day > addDays(pendingStart, maxDays - 1) || day < addDays(pendingStart, 1 - maxDays)));
  const end = selection?.end ?? selection?.start ?? null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Previous month"
          onClick={() => onMonthChange(addMonths(month, -1))}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <p className="text-sm font-semibold" aria-live="polite">
          {monthTitle.format(new Date(`${month}-01T00:00:00Z`))}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Next month"
          disabled={month >= thisMonth}
          onClick={() => onMonthChange(addMonths(month, 1))}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <table className="w-full border-collapse text-center text-xs" role="presentation">
        <thead>
          <tr>
            {WEEKDAY_LABELS.map((label) => (
              <th key={label} className="pb-1 font-medium text-muted-foreground">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(month).map((week) => (
            <tr key={week.find(Boolean) ?? ''}>
              {week.map((day, index) => {
                if (!day) return <td key={`empty-${index}`} />;
                const inRange =
                  selection !== null && end !== null && day >= selection.start && day <= end;
                const isEdge = day === selection?.start || day === end;
                return (
                  <td key={day} className="p-0">
                    <button
                      type="button"
                      disabled={isDisabled(day)}
                      aria-pressed={inRange}
                      aria-label={formatDay(istDayStart(day))}
                      onClick={() => onPick(day)}
                      className={cn(
                        'm-px inline-flex size-8 items-center justify-center rounded-md tabular-nums outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-35',
                        day === today && 'font-semibold underline underline-offset-4',
                        inRange && 'bg-accent text-accent-foreground',
                        isEdge && 'bg-primary text-primary-foreground hover:bg-primary/90',
                      )}
                    >
                      {Number(day.slice(8))}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

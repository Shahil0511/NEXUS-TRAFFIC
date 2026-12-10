import { MAX_COUNT_RANGE_MS, MAX_PERCENTILE_RANGE_MS } from '@nexus/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { customLabel, presetOptions, RangePicker } from './RangePicker';

describe('presetOptions', () => {
  it('disables presets longer than the page accepts, saying why', () => {
    const percentile = presetOptions(MAX_PERCENTILE_RANGE_MS);
    expect(percentile.find((o) => o.value === '90d')).toMatchObject({
      disabled: true,
      disabledReason: 'this page covers at most 31 days',
    });
    expect(percentile.find((o) => o.value === '30d')?.disabled).toBe(false);
    expect(presetOptions(MAX_COUNT_RANGE_MS).every((o) => !o.disabled)).toBe(true);
  });
});

describe('RangePicker', () => {
  it('renders a too-long preset as a disabled button', () => {
    renderWithProviders(<RangePicker maxRangeMs={MAX_PERCENTILE_RANGE_MS} />);
    expect(screen.getByRole('radio', { name: /Last 90 days/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Last 30 days' })).toBeEnabled();
  });
});

describe('RangePicker compact select', () => {
  it('changes the range from the dropdown shown below xl', async () => {
    const urls: string[] = [];
    const user = userEvent.setup();
    renderWithProviders(<RangePicker />, { onUrlUpdate: (event) => urls.push(event.queryString) });

    await user.click(screen.getByRole('combobox', { name: 'Time range' }));
    await user.click(await screen.findByRole('option', { name: 'Last 7 days' }));

    expect(urls.at(-1)).toContain('range=7d');
    expect(screen.getByRole('combobox', { name: 'Time range' })).toHaveTextContent('Last 7 days');
  });

  it('lists a too-long preset as disabled with its reason', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RangePicker maxRangeMs={MAX_PERCENTILE_RANGE_MS} />);

    await user.click(screen.getByRole('combobox', { name: 'Time range' }));
    const tooLong = await screen.findByRole('option', {
      name: 'Last 90 days (this page covers at most 31 days)',
    });
    expect(tooLong).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('option', { name: 'Last 30 days' })).not.toHaveAttribute(
      'aria-disabled',
    );
  });

  it('reads "Custom" while a custom window is active', () => {
    renderWithProviders(<RangePicker />, {
      searchParams: '?range=custom&from=2026-10-01T00:00:00.000Z&to=2026-10-02T00:00:00.000Z',
    });
    expect(screen.getByRole('combobox', { name: 'Time range' })).toHaveTextContent('Custom');
    expect(screen.getByRole('button', { name: /^Custom range:/ })).toBeInTheDocument();
  });
});

describe('customLabel', () => {
  it('names whole IST days, no time', () => {
    expect(customLabel('2026-10-01T00:00:00+05:30', '2026-10-06T00:00:00+05:30')).toBe(
      '1 Oct → 5 Oct',
    );
    expect(customLabel('2026-10-01T00:00:00+05:30', '2026-10-02T00:00:00+05:30')).toBe('1 Oct');
    expect(customLabel(undefined, undefined)).toBe('Custom');
  });
});

describe('RangePicker custom calendar', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-20T06:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('applies the first and last day clicked as whole IST days, with no time field', async () => {
    const urls: string[] = [];
    const user = userEvent.setup();
    renderWithProviders(<RangePicker />, { onUrlUpdate: (event) => urls.push(event.queryString) });

    await user.click(screen.getByRole('button', { name: 'Custom range' }));
    expect(screen.getByText('October 2026')).toBeInTheDocument();
    expect(document.querySelector('input[type="datetime-local"], input[type="time"]')).toBeNull();

    await user.click(screen.getByRole('button', { name: /^\w+, 12 Oct/ }));
    await user.click(screen.getByRole('button', { name: /^\w+, 1 Oct/ }));
    expect(screen.getByText('1 Oct → 12 Oct · 12 days')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    const query = new URLSearchParams(urls.at(-1));
    expect(query.get('range')).toBe('custom');
    expect(new Date(query.get('from') ?? '').toISOString()).toBe('2026-09-30T18:30:00.000Z');
    expect(new Date(query.get('to') ?? '').toISOString()).toBe('2026-10-12T18:30:00.000Z');
  });

  it('disables future days and days that would make the range longer than the page accepts', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RangePicker maxRangeMs={MAX_PERCENTILE_RANGE_MS} />);

    await user.click(screen.getByRole('button', { name: 'Custom range' }));
    expect(screen.getByRole('button', { name: /^\w+, 21 Oct/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await user.click(screen.getByRole('button', { name: /^\w+, 1 Sep/ }));
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('button', { name: /^\w+, 1 Oct/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^\w+, 2 Oct/ })).toBeDisabled();
  });

  it('applies a single clicked day as that whole day', async () => {
    const urls: string[] = [];
    const user = userEvent.setup();
    renderWithProviders(<RangePicker />, { onUrlUpdate: (event) => urls.push(event.queryString) });

    await user.click(screen.getByRole('button', { name: 'Custom range' }));
    await user.click(screen.getByRole('button', { name: /^\w+, 20 Oct/ }));
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    const query = new URLSearchParams(urls.at(-1));
    expect(new Date(query.get('from') ?? '').toISOString()).toBe('2026-10-19T18:30:00.000Z');
    expect(new Date(query.get('to') ?? '').toISOString()).toBe('2026-10-20T18:30:00.000Z');
  });
});

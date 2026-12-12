import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import Dashboard from '@/pages/dashboard';

function report(code: string) {
  return {
    rows: [
      {
        id: 1,
        code,
        name: `${code} batch`,
        fruitType: 'apple',
        stats: {
          total: 1,
          fresh: 1,
          rotten: 0,
          rottenPct: 0,
          pendingReview: 0,
          alert: false,
        },
      },
    ],
    totals: {
      samples: 1,
      fresh: 1,
      rotten: 0,
      pending: 0,
      unsuitable: 0,
      corrected: 0,
      alerts: 0,
    },
    byFruit: { apple: { fresh: 1, rotten: 0 } },
  };
}

describe('Dashboard filter results', () => {
  it('keeps the latest filter response when an earlier request arrives late', async () => {
    let first: (value: unknown) => void = () => undefined;
    let second: (value: unknown) => void = () => undefined;
    const oldRequest = new Promise((resolve) => {
      first = resolve;
    });
    const newRequest = new Promise((resolve) => {
      second = resolve;
    });
    global.fetch = jest
      .fn()
      .mockReturnValueOnce(oldRequest)
      .mockReturnValueOnce(newRequest);
    render(<Dashboard />);
    fireEvent.change(screen.getByLabelText('Từ ngày'), {
      target: { value: '2026-12-01' },
    });
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
    await act(async () => {
      second({ ok: true, json: async () => ({ data: report('NEW') }) });
    });
    expect(
      await screen.findByRole('link', { name: 'NEW — NEW batch' })
    ).toBeInTheDocument();
    await act(async () => {
      first({ ok: true, json: async () => ({ data: report('OLD') }) });
    });
    expect(
      screen.queryByRole('link', { name: 'OLD — OLD batch' })
    ).not.toBeInTheDocument();
  });
});

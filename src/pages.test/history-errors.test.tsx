import { fireEvent, render, screen } from '@testing-library/react';

import History from '@/pages/history';

describe('History request failures', () => {
  it('shows a network error instead of an empty success screen', async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValue(new Error('Không kết nối được máy chủ'));
    render(<History />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không kết nối được máy chủ'
    );
  });

  it('shows why a confirmed sample cannot be deleted and retains the row', async () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    global.fetch = jest.fn().mockImplementation((_url, options) =>
      Promise.resolve(
        options?.method === 'DELETE'
          ? {
              ok: false,
              json: async () => ({
                success: false,
                error: 'Không xóa mẫu đã xác nhận',
              }),
            }
          : {
              ok: true,
              json: async () => ({
                success: true,
                data: [
                  {
                    id: 1,
                    createdAt: '2026-12-13T00:00:00Z',
                    fruitType: 'mango',
                    fruitConfidence: 90,
                    qualityStatus: 'fresh',
                    qualityConfidence: 85,
                  },
                ],
                total: 1,
                page: 1,
              }),
            }
      )
    );
    render(<History />);
    fireEvent.click(await screen.findByTitle('Xoá'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không xóa mẫu đã xác nhận'
    );
    expect(screen.getByTitle('Xem chi tiết')).toBeInTheDocument();
    jest.restoreAllMocks();
  });
});

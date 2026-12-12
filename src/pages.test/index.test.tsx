import { render, screen, waitFor } from '@testing-library/react';

import Index from '@/pages/index';

describe('Scanner model scope', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockImplementation((url: string) =>
      Promise.resolve({
        ok: true,
        json: async () =>
          url === '/api/batches'
            ? {
                data: [
                  {
                    id: 1,
                    code: 'CAM-1',
                    fruitType: 'orange',
                    status: 'OPEN',
                  },
                ],
              }
            : {
                data: {
                  supported_fruits: ['apple', 'banana', 'orange'],
                  quality_supported_fruits: ['apple', 'banana', 'orange'],
                  review_required: true,
                },
              },
      })
    );
  });

  it('shows actual supported classes and requires a batch before scanning', async () => {
    render(<Index />);
    expect(
      screen.getByRole('heading', { name: 'Quét mẫu trái cây' })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText(/Loại mô hình đang hỗ trợ:/)).toHaveTextContent(
        'Táo, Chuối, Cam'
      )
    );
    expect(
      screen.getByRole('button', { name: 'Phân tích / thử lại ảnh lỗi' })
    ).toBeDisabled();
  });
});

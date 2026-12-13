import { fireEvent, render, screen, waitFor } from '@testing-library/react';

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

  it('keeps a failed scan in its batch until the queue is cleared', async () => {
    URL.createObjectURL = jest.fn().mockReturnValue('blob:qa');
    URL.revokeObjectURL = jest.fn();
    const normalFetch = global.fetch;
    global.fetch = jest.fn().mockImplementation((url, options) =>
      url === '/api/predict'
        ? Promise.resolve({
            ok: false,
            json: async () => ({ error: 'AI tạm thời không sẵn sàng' }),
          })
        : normalFetch(url, options)
    );
    render(<Index />);
    await screen.findByText('CAM-1 — Cam');
    fireEvent.change(screen.getByLabelText(/Lô đang kiểm tra/), {
      target: { value: '1' },
    });
    fireEvent.change(screen.getByLabelText(/Chọn 1 hoặc nhiều ảnh nông sản/), {
      target: {
        files: [new File(['image'], 'sample.png', { type: 'image/png' })],
      },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Phân tích / thử lại ảnh lỗi' })
    );
    await screen.findByText('Thất bại');
    expect(screen.getByLabelText(/Lô đang kiểm tra/)).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa hàng đợi' }));
    expect(screen.getByLabelText(/Lô đang kiểm tra/)).toBeEnabled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:qa');
  });
});

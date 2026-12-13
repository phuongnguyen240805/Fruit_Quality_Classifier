import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRouter } from 'next/router';

import AppNav from './AppNav';

jest.mock('next/router', () => ({ useRouter: jest.fn() }));

it('returns to login when logging out of an expired session', async () => {
  const push = jest.fn();
  (useRouter as jest.Mock).mockReturnValue({ pathname: '/', push });
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 401 });
  render(<AppNav />);
  fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));
  await waitFor(() => expect(push).toHaveBeenCalledWith('/login'));
});

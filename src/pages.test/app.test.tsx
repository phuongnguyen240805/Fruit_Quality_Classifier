import { act, render, screen } from '@testing-library/react';
import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';

import App from '@/pages/_app';

jest.mock('next/router', () => ({ useRouter: jest.fn() }));

describe('Protected page transitions', () => {
  it.each(['/login', '/signup'])(
    'opens %s without requiring an existing session',
    (pathname) => {
      (useRouter as jest.Mock).mockReturnValue({ pathname });
      global.fetch = jest.fn();
      function PublicPage() {
        return <h1>Tài khoản</h1>;
      }
      render(
        <App
          Component={PublicPage}
          pageProps={{}}
          router={{} as AppProps['router']}
        />
      );
      expect(
        screen.getByRole('heading', { name: 'Tài khoản' })
      ).toBeInTheDocument();
      expect(global.fetch).not.toHaveBeenCalled();
    }
  );

  it('waits for the destination session check before mounting the scanner', async () => {
    let verify: (value: unknown) => void = () => undefined;
    const pending = () =>
      new Promise((resolve) => {
        verify = resolve;
      });
    const router = { pathname: '/batches', replace: jest.fn() };
    (useRouter as jest.Mock).mockReturnValue(router);
    global.fetch = jest
      .fn()
      .mockImplementation((url: string) =>
        url === '/api/auth/me'
          ? pending()
          : Promise.resolve({ ok: true, json: async () => ({ status: 'ok' }) })
      );
    const props = {
      pageProps: {},
      router: router as unknown as AppProps['router'],
    };
    function Batches() {
      return <h1>Lô hàng</h1>;
    }
    const scannerMounted = jest.fn();
    function Scanner() {
      scannerMounted();
      return <h1>Máy quét</h1>;
    }
    const view = render(<App {...props} Component={Batches} />);
    await act(async () => {
      verify({ ok: true });
    });
    expect(
      screen.getByRole('heading', { name: 'Lô hàng' })
    ).toBeInTheDocument();
    router.pathname = '/';
    view.rerender(<App {...props} Component={Scanner} />);
    expect(scannerMounted).not.toHaveBeenCalled();
    await act(async () => {
      verify({ ok: true });
    });
    expect(
      screen.getByRole('heading', { name: 'Máy quét' })
    ).toBeInTheDocument();
  });
});

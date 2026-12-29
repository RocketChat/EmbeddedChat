/**
 * @jest-environment jsdom
 */
/* eslint-env jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../context/RCInstance';
import useAuthenticatedMediaUrl, {
  isProtectedFileUpload,
  resolveMediaUrl,
} from './useAuthenticatedMediaUrl';

describe('resolveMediaUrl', () => {
  it('preserves host subpath when resolving root-relative media paths', () => {
    expect(
      resolveMediaUrl('/file-upload/123/image.png', 'https://example.com/chat')
    ).toBe('https://example.com/chat/file-upload/123/image.png');
    expect(
      resolveMediaUrl('/file-upload/123/image.png', 'https://example.com/chat/')
    ).toBe('https://example.com/chat/file-upload/123/image.png');
  });

  it('does not duplicate host subpath when already present', () => {
    expect(
      resolveMediaUrl(
        '/chat/file-upload/123/image.png',
        'https://example.com/chat'
      )
    ).toBe('https://example.com/chat/file-upload/123/image.png');
  });

  it('handles hosts without a subpath and full HTTP URLs', () => {
    expect(
      resolveMediaUrl('/file-upload/123/image.png', 'https://open.rocket.chat')
    ).toBe('https://open.rocket.chat/file-upload/123/image.png');
    expect(
      resolveMediaUrl(
        'https://example.com/chat/file-upload/123/image.png',
        'https://example.com/chat'
      )
    ).toBe('https://example.com/chat/file-upload/123/image.png');
  });
});

describe('isProtectedFileUpload', () => {
  it('detects /file-upload/ and /ufs/ paths under subpath hosts', () => {
    expect(
      isProtectedFileUpload(
        '/file-upload/123/image.png',
        'https://example.com/chat'
      )
    ).toBe(true);
    expect(
      isProtectedFileUpload(
        'https://example.com/chat/ufs/S3/123/image.png',
        'https://example.com/chat'
      )
    ).toBe(true);
  });

  it('rejects cross-origin and non-upload paths', () => {
    expect(
      isProtectedFileUpload(
        'https://evil.com/file-upload/123/image.png',
        'https://example.com/chat'
      )
    ).toBe(false);
    expect(
      isProtectedFileUpload(
        '//evil.com/file-upload/123/image.png',
        'https://example.com/chat'
      )
    ).toBe(false);
    expect(
      isProtectedFileUpload('/avatar/alice', 'https://example.com/chat')
    ).toBe(false);
  });
});

describe('useAuthenticatedMediaUrl fallback behavior', () => {
  const originalFetch = global.fetch;
  let container;
  let root;

  beforeEach(() => {
    window.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    delete window.IS_REACT_ACT_ENVIRONMENT;
    container.remove();
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const TestImage = ({ mediaPath, host }) => {
    const src = useAuthenticatedMediaUrl(mediaPath, host);
    return <img alt="test" src={src || undefined} />;
  };

  const renderWithAuth = async (mediaPath, host) => {
    const rcInstance = {
      getHost: () => host,
      auth: {
        currentUser: { authToken: 'tok-1', userId: 'usr-1' },
      },
    };
    await act(async () => {
      root.render(
        <RCContext.Provider value={{ RCInstance: rcInstance }}>
          <TestImage mediaPath={mediaPath} host={host} />
        </RCContext.Provider>
      );
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  it('sends X-Auth-Token, X-User-Id, cache: no-store, and redirect: error for logged-in users', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        headers: { get: () => 'application/json' },
        json: () =>
          Promise.resolve({
            redirectUrl: 'https://cdn.example.com/private-photo.png',
          }),
      })
    );

    await renderWithAuth(
      '/file-upload/123/private-photo.png',
      'https://example.com/chat'
    );

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [fetchedUrl, fetchOpts] = global.fetch.mock.calls[0];
    expect(fetchedUrl).toBe(
      'https://example.com/chat/file-upload/123/private-photo.png?replyWithRedirectUrl=true'
    );
    expect(fetchOpts.headers).toEqual({
      'X-Auth-Token': 'tok-1',
      'X-User-Id': 'usr-1',
    });
    expect(fetchOpts.cache).toBe('no-store');
    expect(fetchOpts.redirect).toBe('error');
    expect(container.querySelector('img').getAttribute('src')).toBe(
      'https://cdn.example.com/private-photo.png'
    );
  });

  it('falls back to cleanUrl on network/CORS preflight errors', async () => {
    global.fetch = jest.fn(() =>
      Promise.reject(new TypeError('Failed to fetch'))
    );

    await renderWithAuth(
      '/file-upload/123/photo.png',
      'https://example.com/chat'
    );

    const img = container.querySelector('img');
    expect(img.getAttribute('src')).toBe(
      'https://example.com/chat/file-upload/123/photo.png'
    );
  });

  it('clears src and does NOT fall back to cleanUrl on 401 or 403', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: false,
        status: 403,
      })
    );

    await renderWithAuth(
      '/file-upload/123/secret.png',
      'https://example.com/chat'
    );

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(container.querySelector('img').getAttribute('src')).toBeNull();

    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: false,
        status: 401,
      })
    );

    await renderWithAuth(
      '/file-upload/456/secret2.png',
      'https://example.com/chat'
    );

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(container.querySelector('img').getAttribute('src')).toBeNull();
  });

  it('clears src and does NOT fall back to cleanUrl on 404, 429, or 500', async () => {
    const statuses = [404, 429, 500];
    await statuses.reduce(async (prev, status) => {
      await prev;
      global.fetch = jest.fn(() =>
        Promise.resolve({
          ok: false,
          status,
        })
      );

      await renderWithAuth(
        `/file-upload/${status}/file.png`,
        'https://example.com/chat'
      );

      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(container.querySelector('img').getAttribute('src')).toBeNull();
    }, Promise.resolve());
  });

  it('loads public images in anonymousMode (unauthenticated) without auth headers when server allows access', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        headers: { get: () => 'application/json' },
        json: () =>
          Promise.resolve({
            redirectUrl: 'https://cdn.example.com/public-photo.png',
          }),
      })
    );

    const anonRcInstance = {
      getHost: () => 'https://example.com/chat',
      auth: { currentUser: null },
    };

    await act(async () => {
      root.render(
        <RCContext.Provider value={{ RCInstance: anonRcInstance }}>
          <TestImage
            mediaPath="/file-upload/123/public-photo.png"
            host="https://example.com/chat"
          />
        </RCContext.Provider>
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [, fetchOpts] = global.fetch.mock.calls[0];
    expect(fetchOpts.headers).toBeUndefined();
    expect(container.querySelector('img').getAttribute('src')).toBe(
      'https://cdn.example.com/public-photo.png'
    );
  });

  it('clears src in anonymousMode when Protect Uploaded Files returns 401 or 403', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: false,
        status: 403,
      })
    );

    const anonRcInstance = {
      getHost: () => 'https://example.com/chat',
      auth: { currentUser: null },
    };

    await act(async () => {
      root.render(
        <RCContext.Provider value={{ RCInstance: anonRcInstance }}>
          <TestImage
            mediaPath="/file-upload/123/protected.png"
            host="https://example.com/chat"
          />
        </RCContext.Provider>
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(container.querySelector('img').getAttribute('src')).toBeNull();
  });

  it('clears src and does NOT fall back to cleanUrl on 404, 429, or 500', async () => {
    const statuses = [404, 429, 500];
    await statuses.reduce(async (prev, status) => {
      await prev;
      global.fetch = jest.fn(() =>
        Promise.resolve({
          ok: false,
          status,
        })
      );

      await renderWithAuth(
        `/file-upload/${status}/file.png`,
        'https://example.com/chat'
      );

      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(container.querySelector('img').getAttribute('src')).toBeNull();
    }, Promise.resolve());
  });

  it('does not abort in-flight anonymousMode fetch when onAuthChange(null) fires', async () => {
    let authListener = null;
    let resolveFetch = null;
    global.fetch = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );

    const anonRcInstance = {
      getHost: () => 'https://example.com/chat',
      auth: {
        currentUser: null,
        getCurrentUser: () => Promise.resolve(null),
        onAuthChange: (cb) => {
          authListener = cb;
        },
        removeAuthListener: jest.fn(),
      },
    };

    await act(async () => {
      root.render(
        <RCContext.Provider value={{ RCInstance: anonRcInstance }}>
          <TestImage
            mediaPath="/file-upload/123/public-photo.png"
            host="https://example.com/chat"
          />
        </RCContext.Provider>
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [, fetchOpts] = global.fetch.mock.calls[0];
    expect(fetchOpts.signal.aborted).toBe(false);

    // Simulate auth listener firing null during anonymous initialization
    await act(async () => {
      authListener?.(null);
      resolveFetch({
        ok: true,
        headers: { get: () => 'application/json' },
        json: () =>
          Promise.resolve({
            redirectUrl: 'https://cdn.example.com/public-photo.png',
          }),
      });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchOpts.signal.aborted).toBe(false);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(container.querySelector('img').getAttribute('src')).toBe(
      'https://cdn.example.com/public-photo.png'
    );
  });
});

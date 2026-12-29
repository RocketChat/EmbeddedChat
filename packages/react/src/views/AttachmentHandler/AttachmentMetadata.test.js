/**
 * @jest-environment jsdom
 */
/* eslint-env jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../../context/RCInstance';
import AttachmentMetadata from './AttachmentMetadata';

const mockDispatchToast = jest.fn();

jest.mock('../Markdown', () => ({
  Markdown: () => null,
}));

jest.mock('@embeddedchat/ui-elements', () => {
  const actual = jest.requireActual('@embeddedchat/ui-elements');
  return {
    ...actual,
    useToastBarDispatch: () => mockDispatchToast,
  };
});

describe('AttachmentMetadata handleDownload', () => {
  const originalFetch = global.fetch;
  let container;
  let root;

  beforeEach(() => {
    window.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockDispatchToast.mockClear();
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

  const renderMetadata = async (attachment, rcInstance) => {
    await act(async () => {
      root.render(
        <RCContext.Provider value={{ RCInstance: rcInstance }}>
          <AttachmentMetadata attachment={attachment} />
        </RCContext.Provider>
      );
    });
  };

  const clickDownload = async () => {
    const buttons = container.querySelectorAll('button');
    const downloadButton = buttons[buttons.length - 1];
    await act(async () => {
      downloadButton.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  it('falls back on network/CORS preflight errors for logged-in /file-upload/ downloads', async () => {
    const anchorClickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    global.fetch = jest.fn(() =>
      Promise.reject(new TypeError('Failed to fetch'))
    );

    await renderMetadata(
      {
        title: 'photo.png',
        title_link: '/file-upload/123/photo.png',
      },
      {
        getHost: () => 'https://example.com/chat',
        auth: { currentUser: { authToken: 'tok-1', userId: 'usr-1' } },
      }
    );

    await clickDownload();

    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(mockDispatchToast).not.toHaveBeenCalled();
  });

  it('does NOT fall back on 401 or 403 for /file-upload/ downloads', async () => {
    const anchorClickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: false,
        status: 403,
      })
    );

    await renderMetadata(
      {
        title: 'secret.png',
        title_link: '/file-upload/123/secret.png',
      },
      {
        getHost: () => 'https://example.com/chat',
        auth: { currentUser: { authToken: 'tok-1', userId: 'usr-1' } },
      }
    );

    await clickDownload();

    expect(anchorClickSpy).not.toHaveBeenCalled();
    expect(mockDispatchToast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        message:
          'Access denied. You do not have permission to download this file.',
      })
    );
  });

  it('does NOT fall back on HTTP errors such as 404, 429, or 500', async () => {
    const anchorClickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    const statuses = [404, 429, 500];
    await statuses.reduce(async (prev, status) => {
      await prev;
      mockDispatchToast.mockClear();
      global.fetch = jest.fn(() =>
        Promise.resolve({
          ok: false,
          status,
        })
      );

      await renderMetadata(
        {
          title: 'missing.png',
          title_link: `/file-upload/${status}/missing.png`,
        },
        {
          getHost: () => 'https://example.com/chat',
          auth: { currentUser: { authToken: 'tok-1', userId: 'usr-1' } },
        }
      );

      await clickDownload();

      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).not.toHaveBeenCalled();
      expect(mockDispatchToast).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'error',
          message: `Download failed with status ${status}`,
        })
      );
    }, Promise.resolve());
  });

  it('resolves relative URLs outside /file-upload/ against the Rocket.Chat host', async () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn(() => 'blob:asset-1');
    URL.revokeObjectURL = jest.fn();
    jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(new Blob(['img'])),
      })
    );

    await renderMetadata(
      {
        title: 'a.png',
        title_link: '/assets/a.png',
      },
      {
        getHost: () => 'https://example.com/chat',
        auth: { currentUser: null },
      }
    );

    await clickDownload();

    expect(global.fetch).toHaveBeenCalledWith(
      'https://example.com/chat/assets/a.png',
      expect.objectContaining({ redirect: 'error' })
    );

    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });
});

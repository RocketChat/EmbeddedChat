/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../../context/RCInstance';
import TextAttachment from './TextAttachment';

jest.mock('@embeddedchat/ui-elements', () => ({
  Box: ({ children, css, ...props }) => <div {...props}>{children}</div>,
  Avatar: ({ url, alt }) => <img data-testid="avatar" src={url} alt={alt} />,
  Icon: ({ name }) => <span data-testid={`icon-${name}`} />,
  useTheme: () => ({
    theme: {
      colors: {
        border: '#e4e4e7',
        background: '#ffffff',
        mutedForeground: '#71717a',
      },
    },
  }),
}));

jest.mock('@rocket.chat/message-parser', () => ({
  parse: (text) => text,
}));

jest.mock('../Markdown', () => ({
  Markdown: ({ body }) => <span>{body}</span>,
}));

jest.mock('./AttachmentMetadata', () => ({ url, attachment }) => (
  <div
    data-testid="attachment-metadata"
    data-url={url}
    data-title={attachment?.title || ''}
  />
));

jest.mock('./AudioAttachment', () => () => <div data-testid="audio-att" />);
jest.mock('./VideoAttachment', () => () => <div data-testid="video-att" />);
jest.mock('./ImageAttachment', () => () => <div data-testid="image-att" />);

describe('TextAttachment URL resolution', () => {
  let container;
  let root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    jest.restoreAllMocks();
  });

  const renderTextAttachment = (
    attachment,
    host = 'https://chat.example.com/'
  ) => {
    act(() => {
      root.render(
        <RCContext.Provider
          value={{
            RCInstance: {
              getHost: () => host,
            },
          }}
        >
          <TextAttachment
            attachment={attachment}
            host={host}
            type="file"
            variantStyles={{}}
          />
        </RCContext.Provider>
      );
    });
  };

  it('normalizes trailing slashes and preserves subpaths for top-level file attachments', () => {
    renderTextAttachment(
      {
        title: 'report.pdf',
        title_link: '/chat/file-upload/123/report.pdf',
        title_link_download: true,
        author_icon: '/avatar/alice',
        author_name: 'alice',
      },
      'https://chat.example.com/chat/'
    );

    const metadata = container.querySelector(
      '[data-testid="attachment-metadata"]'
    );
    expect(metadata.getAttribute('data-url')).toBe(
      'https://chat.example.com/chat/file-upload/123/report.pdf'
    );

    const anchor = container.querySelector('a');
    expect(anchor.getAttribute('href')).toBe(
      'https://chat.example.com/chat/file-upload/123/report.pdf'
    );

    const avatar = container.querySelector('[data-testid="avatar"]');
    expect(avatar.getAttribute('src')).toBe(
      'https://chat.example.com/chat/avatar/alice'
    );
  });

  it('does not generate broken href="host + space" when nested title_link is missing', () => {
    renderTextAttachment(
      {
        text: 'Quoted message',
        attachments: [
          {
            title: 'missing-link.txt',
            size: 1024,
            format: 'txt',
          },
        ],
      },
      'https://chat.example.com/'
    );

    const metadata = container.querySelector(
      '[data-testid="attachment-metadata"]'
    );
    expect(metadata.getAttribute('data-url')).toBe('');

    const anchor = container.querySelector('a');
    expect(anchor.getAttribute('href')).toBeNull();
    expect(anchor.getAttribute('download')).toBeNull();
  });

  it('keeps valid absolute URLs intact and blocks unsafe schemes like javascript:', () => {
    renderTextAttachment(
      {
        text: 'Quote',
        attachments: [
          {
            title: 'external.pdf',
            title_link: 'https://cdn.example.com/external.pdf',
            title_link_download: true,
          },
        ],
      },
      'https://chat.example.com/'
    );

    expect(
      container
        .querySelector('[data-testid="attachment-metadata"]')
        .getAttribute('data-url')
    ).toBe('https://cdn.example.com/external.pdf');
    expect(container.querySelector('a').getAttribute('href')).toBe(
      'https://cdn.example.com/external.pdf'
    );

    renderTextAttachment(
      {
        title: 'xss.pdf',
        title_link: 'javascript:alert(1)',
        title_link_download: true,
      },
      'https://chat.example.com/'
    );

    expect(
      container
        .querySelector('[data-testid="attachment-metadata"]')
        .getAttribute('data-url')
    ).toBe('');
    expect(container.querySelector('a').getAttribute('href')).toBeNull();

    renderTextAttachment(
      {
        title: 'data-xss.html',
        title_link: 'data:text/html,<script>alert(1)</script>',
        title_link_download: true,
      },
      'https://chat.example.com/'
    );
    expect(container.querySelector('a').getAttribute('href')).toBeNull();

    renderTextAttachment(
      {
        title: 'tab-xss.pdf',
        title_link: 'java\tscript:alert(1)',
        title_link_download: true,
      },
      ''
    );
    expect(container.querySelector('a').getAttribute('href')).toBeNull();
  });

  it('blocks protocol-relative (//) and backslash-prefixed (/\\, \\) paths when host is empty', () => {
    ['//evil.com', '/\\evil.com', '\\evil.com', '\\\\evil.com'].forEach(
      (unsafePath) => {
        renderTextAttachment(
          {
            title: 'redirect.pdf',
            title_link: unsafePath,
            title_link_download: true,
            author_name: 'alice',
            author_icon: unsafePath,
          },
          ''
        );

        expect(
          container
            .querySelector('[data-testid="attachment-metadata"]')
            .getAttribute('data-url')
        ).toBe('');
        expect(container.querySelector('a').getAttribute('href')).toBeNull();
        expect(
          container.querySelector('a').getAttribute('download')
        ).toBeNull();
        expect(
          container.querySelector('[data-testid="avatar"]').getAttribute('src')
        ).toBeNull();
      }
    );
  });

  it('falls back to RCInstance.getHost() for title_link when host prop is omitted', () => {
    act(() => {
      root.render(
        <RCContext.Provider
          value={{
            RCInstance: {
              getHost: () => 'https://chat.example.com/chat/',
            },
          }}
        >
          <TextAttachment
            attachment={{
              title: 'report.pdf',
              title_link: '/file-upload/123/report.pdf',
              title_link_download: true,
            }}
            type="file"
            variantStyles={{}}
          />
        </RCContext.Provider>
      );
    });

    expect(
      container
        .querySelector('[data-testid="attachment-metadata"]')
        .getAttribute('data-url')
    ).toBe('https://chat.example.com/chat/file-upload/123/report.pdf');
    expect(container.querySelector('a').getAttribute('href')).toBe(
      'https://chat.example.com/chat/file-upload/123/report.pdf'
    );
  });
});

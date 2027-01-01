/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../../context/RCInstance';
import AudioAttachment from './AudioAttachment';

jest.mock('@embeddedchat/ui-elements', () => ({
  Box: ({ children, css, ...props }) => <div {...props}>{children}</div>,
  Avatar: ({ url, alt }) => <img data-testid="avatar" src={url} alt={alt} />,
  useTheme: () => ({
    theme: {
      colors: {
        border: '#e4e4e7',
      },
    },
  }),
}));

jest.mock('./AttachmentMetadata', () => ({ url, attachment }) => (
  <div
    data-testid="attachment-metadata"
    data-url={url}
    data-title={attachment?.title || ''}
  />
));

describe('AudioAttachment', () => {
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

  const renderAudio = (attachment, host = 'https://chat.example.com/') => {
    act(() => {
      root.render(
        <RCContext.Provider
          value={{
            RCInstance: {
              getHost: () => host,
            },
          }}
        >
          <AudioAttachment
            attachment={attachment}
            host={host}
            type="file"
            author={{
              authorIcon: '/avatar/alice',
              authorName: 'alice',
            }}
            variantStyles={{}}
          />
        </RCContext.Provider>
      );
    });
  };

  it('uses title_link for AttachmentMetadata and normalizes trailing slashes on host', () => {
    renderAudio(
      {
        title: 'voice.mp3',
        audio_url: '/file-upload/123/voice.mp3',
        title_link: '/file-upload/123/voice.mp3?download=1',
      },
      'https://chat.example.com/'
    );

    const metadata = container.querySelector(
      '[data-testid="attachment-metadata"]'
    );
    expect(metadata.getAttribute('data-url')).toBe(
      'https://chat.example.com/file-upload/123/voice.mp3?download=1'
    );

    const audioEl = container.querySelector('audio');
    expect(audioEl.getAttribute('src')).toBe(
      'https://chat.example.com/file-upload/123/voice.mp3'
    );

    const avatar = container.querySelector('[data-testid="avatar"]');
    expect(avatar.getAttribute('src')).toBe(
      'https://chat.example.com/avatar/alice'
    );
  });

  it('preserves host subpath without duplicating it and keeps absolute URLs intact', () => {
    renderAudio(
      {
        title: 'subpath.mp3',
        audio_url: 'https://cdn.example.com/subpath.mp3',
        title_link: '/chat/file-upload/456/subpath.mp3',
      },
      'https://chat.example.com/chat/'
    );

    const metadata = container.querySelector(
      '[data-testid="attachment-metadata"]'
    );
    expect(metadata.getAttribute('data-url')).toBe(
      'https://chat.example.com/chat/file-upload/456/subpath.mp3'
    );

    const audioEl = container.querySelector('audio');
    expect(audioEl.getAttribute('src')).toBe(
      'https://cdn.example.com/subpath.mp3'
    );
  });

  it('resolves nested audio attachments with title_link and style width instead of width attribute', () => {
    renderAudio(
      {
        title: 'main.mp3',
        audio_url: '/file-upload/1/main.mp3',
        attachments: [
          {
            type: 'file',
            author_name: 'bob',
            author_icon: '/avatar/bob',
            title: 'nested.mp3',
            audio_url: '/file-upload/2/nested.mp3',
            title_link: '/file-upload/2/nested.mp3?download=1',
          },
        ],
      },
      'https://chat.example.com/'
    );

    const metadataEls = container.querySelectorAll(
      '[data-testid="attachment-metadata"]'
    );
    expect(metadataEls).toHaveLength(2);
    expect(metadataEls[1].getAttribute('data-url')).toBe(
      'https://chat.example.com/file-upload/2/nested.mp3?download=1'
    );

    const audioEls = container.querySelectorAll('audio');
    expect(audioEls).toHaveLength(2);
    expect(audioEls[1].getAttribute('src')).toBe(
      'https://chat.example.com/file-upload/2/nested.mp3'
    );
    expect(audioEls[1].getAttribute('width')).toBeNull();
    expect(audioEls[1].style.maxWidth).toBe('100%');
  });

  it('handles relative subpath host without duplication and keeps blob/data URLs intact', () => {
    renderAudio(
      {
        title: 'blob.mp3',
        audio_url: 'blob:https://chat.example.com/audio-1',
        title_link: '/chat/file-upload/9/blob.mp3',
      },
      '/chat/'
    );

    expect(
      container
        .querySelector('[data-testid="attachment-metadata"]')
        .getAttribute('data-url')
    ).toBe('/chat/file-upload/9/blob.mp3');
    expect(container.querySelector('audio').getAttribute('src')).toBe(
      'blob:https://chat.example.com/audio-1'
    );

    renderAudio(
      {
        title: 'data.mp3',
        audio_url: 'data:audio/mpeg;base64,AAAA',
      },
      '/chat/'
    );
    expect(container.querySelector('audio').getAttribute('src')).toBe(
      'data:audio/mpeg;base64,AAAA'
    );
  });
});

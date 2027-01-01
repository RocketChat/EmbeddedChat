/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AudioAttachment from './AudioAttachment';
import RCContext from '../../context/RCInstance';

jest.mock('@embeddedchat/ui-elements', () => ({
  Box: ({ children }) => <div>{children}</div>,
  Avatar: () => <span />,
  useTheme: () => ({ theme: { colors: { border: '#ccc' } } }),
}));

jest.mock('./AttachmentMetadata', () => ({ url }) => (
  <div data-testid="metadata" data-url={url} />
));

describe('AudioAttachment URL resolution', () => {
  let root;
  let container;

  const renderAttachment = async (props) => {
    await act(async () => {
      root.render(
        <RCContext.Provider
          value={{ RCInstance: { getHost: () => props.host } }}
        >
          <AudioAttachment
            author={{ authorIcon: 'icon.png', authorName: 'agent' }}
            variantStyles={{}}
            {...props}
          />
        </RCContext.Provider>
      );
    });
  };

  const metadataUrls = () =>
    Array.from(container.querySelectorAll('[data-testid="metadata"]')).map(
      (node) => node.dataset.url
    );

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('resolves relative title_link and audio_url against host', async () => {
    await renderAttachment({
      host: 'https://example.com/',
      attachment: {
        title_link: '/file-upload/audio-1/audio.mp3',
        audio_url: '/file-upload/audio-1/audio.mp3',
      },
    });

    expect(metadataUrls()).toEqual([
      'https://example.com/file-upload/audio-1/audio.mp3',
    ]);
    expect(container.querySelector('audio').getAttribute('src')).toBe(
      'https://example.com/file-upload/audio-1/audio.mp3'
    );
  });

  test('preserves host subpath without duplicating it', async () => {
    await renderAttachment({
      host: 'https://example.com/chat/',
      attachment: {
        title_link: '/chat/file-upload/audio-1/audio.mp3',
        audio_url: 'file-upload/audio-1/audio.mp3',
      },
    });

    expect(metadataUrls()).toEqual([
      'https://example.com/chat/file-upload/audio-1/audio.mp3',
    ]);
    expect(container.querySelector('audio').getAttribute('src')).toBe(
      'https://example.com/chat/file-upload/audio-1/audio.mp3'
    );
  });

  test('prefers title_link and falls back to title_url', async () => {
    await renderAttachment({
      host: 'https://example.com/chat/',
      attachment: {
        title_link: '/download/audio',
        title_url: '/legacy',
        audio_url: '/file-upload/audio.mp3',
      },
    });

    expect(metadataUrls()).toEqual(['https://example.com/chat/download/audio']);
    expect(container.querySelector('audio').getAttribute('src')).toBe(
      'https://example.com/chat/file-upload/audio.mp3'
    );

    await renderAttachment({
      host: 'https://example.com/chat/',
      attachment: {
        title_url: '/legacy/audio',
        audio_url: '/file-upload/audio.mp3',
      },
    });

    expect(metadataUrls()).toEqual(['https://example.com/chat/legacy/audio']);
  });

  test.each([
    'https://cdn.example.com/audio.mp3',
    'http://cdn.example.com/audio.mp3',
    'blob:https://example.com/audio-id',
    'data:audio/mpeg;base64,AAAA',
  ])('keeps absolute audio_url %s intact', async (audioUrl) => {
    await renderAttachment({
      host: 'https://example.com/chat/',
      attachment: { audio_url: audioUrl },
    });

    expect(metadataUrls()).toEqual([audioUrl]);
    expect(container.querySelector('audio').getAttribute('src')).toBe(audioUrl);
  });

  test('resolves nested audio attachments and styles them consistently', async () => {
    await renderAttachment({
      host: 'https://example.com/chat/',
      attachment: {
        audio_url: '/file-upload/main.mp3',
        attachments: [
          {
            audio_url: 'https://cdn.example.com/nested.mp3',
            title_link: '/nested/download',
          },
        ],
      },
    });

    const audios = container.querySelectorAll('audio');
    expect(audios).toHaveLength(2);
    expect(audios[0].getAttribute('src')).toBe(
      'https://example.com/chat/file-upload/main.mp3'
    );
    expect(audios[1].getAttribute('src')).toBe(
      'https://cdn.example.com/nested.mp3'
    );
    expect(audios[1].hasAttribute('width')).toBe(false);
    expect(audios[1].style.maxWidth).toBe('100%');
    expect(audios[1].style.maxHeight).toBe('100%');
    expect(metadataUrls()).toEqual([
      'https://example.com/chat/file-upload/main.mp3',
      'https://example.com/chat/nested/download',
    ]);
  });
});

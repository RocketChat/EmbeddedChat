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

jest.mock(
  './AttachmentMetadata',
  () =>
    ({ attachment, onExpandCollapseClick, isExpanded }) =>
      (
        <div
          data-testid={`metadata-${attachment?.title || 'unknown'}`}
          data-expanded={String(isExpanded)}
          data-has-toggle={String(typeof onExpandCollapseClick === 'function')}
        >
          <button
            type="button"
            data-testid={`toggle-${attachment?.title || 'unknown'}`}
            onClick={onExpandCollapseClick}
          >
            {isExpanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
      )
);

describe('AudioAttachment nested expand/collapse', () => {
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

  const renderAudioWithNested = () => {
    act(() => {
      root.render(
        <RCContext.Provider
          value={{
            RCInstance: {
              getHost: () => 'https://chat.example.com',
            },
          }}
        >
          <AudioAttachment
            attachment={{
              title: 'parent.mp3',
              audio_url: '/file-upload/0/parent.mp3',
              attachments: [
                {
                  type: 'file',
                  author_name: 'bob',
                  author_icon: '/avatar/bob',
                  title: 'nested-1.mp3',
                  audio_url: '/file-upload/1/nested-1.mp3',
                },
                {
                  type: 'file',
                  author_name: 'carol',
                  author_icon: '/avatar/carol',
                  title: 'nested-2.mp3',
                  audio_url: '/file-upload/2/nested-2.mp3',
                },
              ],
            }}
            host="https://chat.example.com"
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

  it('provides independent expand/collapse state and toggle handler for each nested audio attachment', () => {
    renderAudioWithNested();

    const meta1 = container.querySelector(
      '[data-testid="metadata-nested-1.mp3"]'
    );
    const meta2 = container.querySelector(
      '[data-testid="metadata-nested-2.mp3"]'
    );
    expect(meta1.getAttribute('data-has-toggle')).toBe('true');
    expect(meta1.getAttribute('data-expanded')).toBe('true');
    expect(meta2.getAttribute('data-has-toggle')).toBe('true');
    expect(meta2.getAttribute('data-expanded')).toBe('true');
    expect(container.querySelectorAll('audio')).toHaveLength(3);

    // Collapse only nested-1.mp3
    act(() => {
      container.querySelector('[data-testid="toggle-nested-1.mp3"]').click();
    });

    expect(meta1.getAttribute('data-expanded')).toBe('false');
    expect(meta2.getAttribute('data-expanded')).toBe('true');
    expect(container.querySelectorAll('audio')).toHaveLength(2);
    expect(
      container.querySelector('audio[src$="/file-upload/1/nested-1.mp3"]')
    ).toBeNull();
    expect(
      container.querySelector('audio[src$="/file-upload/2/nested-2.mp3"]')
    ).not.toBeNull();

    // Expand nested-1.mp3 again
    act(() => {
      container.querySelector('[data-testid="toggle-nested-1.mp3"]').click();
    });

    expect(meta1.getAttribute('data-expanded')).toBe('true');
    expect(container.querySelectorAll('audio')).toHaveLength(3);
  });
});

/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@embeddedchat/ui-elements';
import { RCInstanceProvider } from '../../context/RCInstance';
import useSetExclusiveState from '../../hooks/useSetExclusiveState';
import { useMemberStore, useMessageStore, useUserStore } from '../../store';
import DefaultTheme from '../../theme/DefaultTheme';
import QuoteMessage from './QuoteMessage';

jest.mock('../../hooks/useSetExclusiveState', () => jest.fn());
jest.mock('../Markdown', () => ({ Markdown: jest.fn(() => null) }));
jest.mock('../AttachmentHandler/Attachment', () => jest.fn(() => null));
jest.mock('../AttachmentHandler/TextAttachment', () => jest.fn(() => null));

describe('QuoteMessage author interaction', () => {
  let root;
  let container;
  let setExclusiveState;

  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    setExclusiveState = jest.fn();
    useSetExclusiveState.mockReturnValue(setExclusiveState);
    useMemberStore.setState({ members: [] });
    useUserStore.setState({
      showCurrentUserInfo: false,
      currentUser: {},
    });
    useMessageStore.setState({ quoteMessages: [] });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('opens user info when clicking the quoted author in preview', async () => {
    const quotedMsg = {
      _id: 'msg-1',
      u: { _id: 'u-1', username: 'alice', name: 'Alice' },
      msg: 'Hello world',
      ts: '2026-12-30T10:00:00.000Z',
    };

    await act(async () => {
      root.render(
        <ThemeProvider theme={DefaultTheme}>
          <RCInstanceProvider
            value={{
              RCInstance: { getHost: () => 'https://chat.example.com' },
            }}
          >
            <QuoteMessage message={quotedMsg} />
          </RCInstanceProvider>
        </ThemeProvider>
      );
    });

    const authorButton = container.querySelector(
      'button[aria-label="View profile for alice"]'
    );
    expect(authorButton).not.toBeNull();
    expect(authorButton.textContent).toContain('alice');

    await act(async () => {
      authorButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(setExclusiveState).toHaveBeenCalledWith(
      useUserStore.getState().setShowCurrentUserInfo
    );
    expect(useUserStore.getState().currentUser).toEqual(quotedMsg.u);
  });
});

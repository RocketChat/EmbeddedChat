/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@embeddedchat/ui-elements';
import { RCInstanceProvider } from '../../context/RCInstance';
import useSetExclusiveState from '../../hooks/useSetExclusiveState';
import { useMemberStore, useUserStore } from '../../store';
import DefaultTheme from '../../theme/DefaultTheme';
import FileAttachment from './TextAttachment';

jest.mock('@rocket.chat/message-parser', () => ({ parse: jest.fn(() => []) }));
jest.mock('../../hooks/useSetExclusiveState', () => jest.fn());
jest.mock('../Markdown', () => ({ Markdown: jest.fn(() => null) }));
jest.mock('./AttachmentMetadata', () => jest.fn(() => null));
jest.mock('./AudioAttachment', () => jest.fn(() => null));
jest.mock('./VideoAttachment', () => jest.fn(() => null));
jest.mock('./ImageAttachment', () => jest.fn(() => null));

describe('TextAttachment quoted author interaction', () => {
  let root;
  let container;
  let setExclusiveState;

  const renderAttachment = (attachment) =>
    act(async () => {
      root.render(
        <ThemeProvider theme={DefaultTheme}>
          <RCInstanceProvider
            value={{
              RCInstance: { getHost: () => 'https://chat.example.com' },
            }}
          >
            <FileAttachment
              attachment={attachment}
              host="https://chat.example.com"
            />
          </RCInstanceProvider>
        </ThemeProvider>
      );
    });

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
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('opens user info for quoted and nested quote authors', async () => {
    await renderAttachment({
      author_name: 'quoted.user',
      author_icon: '/avatar/quoted.user',
      text: 'Outer quoted text',
      ts: '2026-12-30T10:00:00.000Z',
      title_link: '/channel/general?msg=orig-1',
      attachments: [
        {
          author_name: 'nested.user',
          author_icon: '/avatar/nested.user',
          text: 'Inner quoted text',
        },
      ],
    });

    const outerButton = container.querySelector(
      'button[aria-label="View profile for quoted.user"]'
    );
    const innerButton = container.querySelector(
      'button[aria-label="View profile for nested.user"]'
    );

    expect(outerButton).not.toBeNull();
    expect(innerButton).not.toBeNull();

    await act(async () => {
      outerButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(useUserStore.getState().currentUser).toEqual({
      username: 'quoted.user',
    });

    await act(async () => {
      innerButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(useUserStore.getState().currentUser).toEqual({
      username: 'nested.user',
    });
    expect(setExclusiveState).toHaveBeenCalledTimes(2);
  });

  test('clicking quote timestamp does not open user info sidebar', async () => {
    await renderAttachment({
      author_name: 'quoted.user',
      author_icon: '/avatar/quoted.user',
      text: 'Outer quoted text',
      ts: '2026-12-30T10:00:00.000Z',
      title_link: '/channel/general?msg=missing-msg',
    });

    const buttons = container.querySelectorAll('button');
    expect(buttons).toHaveLength(1);

    const timestampEl = Array.from(container.querySelectorAll('div')).find(
      (el) => el.children.length === 0 && el.textContent.trim().length > 0
    );
    expect(timestampEl).toBeTruthy();

    await act(async () => {
      timestampEl.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(setExclusiveState).not.toHaveBeenCalled();
    expect(useUserStore.getState().currentUser).toEqual({});
  });
});

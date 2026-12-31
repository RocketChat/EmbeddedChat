/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import useSetExclusiveState from '../../hooks/useSetExclusiveState';
import { useMemberStore, useUserStore } from '../../store';
import QuoteAuthor from './QuoteAuthor';

jest.mock('../../hooks/useSetExclusiveState', () => jest.fn());

describe('QuoteAuthor', () => {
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
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('opens user info with normalized username fallback on click', async () => {
    await act(async () => {
      root.render(
        <QuoteAuthor
          avatarUrl="https://chat.example.com/avatar/alice"
          username="@alice"
        />
      );
    });

    const button = container.querySelector('button');
    expect(button.textContent).toContain('@alice');

    await act(async () => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(setExclusiveState).toHaveBeenCalledWith(
      useUserStore.getState().setShowCurrentUserInfo
    );
    expect(useUserStore.getState().currentUser).toEqual({ username: 'alice' });
  });

  test('prefers matched room member record when available', async () => {
    const memberRecord = {
      _id: 'user-42',
      username: 'bob',
      name: 'Bob Builder',
      status: 'online',
    };
    useMemberStore.setState({ members: [memberRecord] });

    await act(async () => {
      root.render(
        <QuoteAuthor
          avatarUrl="https://chat.example.com/avatar/bob"
          username="bob"
        />
      );
    });

    await act(async () => {
      container
        .querySelector('button')
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(setExclusiveState).toHaveBeenCalledTimes(1);
    expect(useUserStore.getState().currentUser).toEqual(memberRecord);
  });

  test('ignores click when username is empty', async () => {
    await act(async () => {
      root.render(<QuoteAuthor avatarUrl="" username="   " label="" />);
    });

    await act(async () => {
      container
        .querySelector('button')
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(setExclusiveState).not.toHaveBeenCalled();
    expect(useUserStore.getState().currentUser).toEqual({});
  });
});

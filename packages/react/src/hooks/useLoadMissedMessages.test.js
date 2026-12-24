/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../context/RCInstance';
import { useMessageStore, useUserStore } from '../store';
import useLoadMissedMessages from './useLoadMissedMessages';

jest.mock('../store', () => ({
  useChannelStore: jest.requireActual('../store/channelStore').default,
  useMessageStore: jest.requireActual('../store/messageStore').default,
  useUserStore: jest.requireActual('../store/userStore').default,
}));

const msg = (n, extra) => ({
  _id: `m${n}`,
  ts: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString(),
  ...extra,
});
const page = (...numbers) => ({ messages: numbers.map((n) => msg(n)) });
const ids = (key = 'messages') =>
  useMessageStore.getState()[key].map((m) => m._id);

describe('useLoadMissedMessages', () => {
  let root;
  let listeners;
  let RCInstance;
  let setHasMoreMessages;

  const reconnect = () =>
    act(async () => listeners.forEach((listener) => listener()));

  const Host = () => {
    useLoadMissedMessages(setHasMoreMessages);
    return null;
  };

  beforeEach(async () => {
    global.IS_REACT_ACT_ENVIRONMENT = true;
    listeners = new Set();
    setHasMoreMessages = jest.fn();
    RCInstance = {
      addReconnectListener: (cb) => listeners.add(cb),
      removeReconnectListener: (cb) => listeners.delete(cb),
      getMessages: jest.fn(),
      getThreadMessages: jest.fn(),
    };
    useUserStore.setState({ isUserAuthenticated: true });
    useMessageStore.setState({
      messages: [msg(2), msg(1)],
      messagesOffset: 2,
      threadMessages: [],
      threadMainMessage: null,
    });
    root = createRoot(document.createElement('div'));
    await act(async () =>
      root.render(
        <RCContext.Provider value={{ RCInstance }}>
          <Host />
        </RCContext.Provider>
      )
    );
  });

  afterEach(() => act(async () => root.unmount()));

  it('adds missed messages in order and without duplicates', async () => {
    RCInstance.getMessages.mockResolvedValue(page(3, 2, 1));
    await reconnect();

    expect(ids()).toEqual(['m3', 'm2', 'm1']);
    expect(setHasMoreMessages).not.toHaveBeenCalled();
  });

  it('keeps a live message that arrives during the fetch', async () => {
    let respond;
    RCInstance.getMessages.mockReturnValue(
      new Promise((resolve) => {
        respond = resolve;
      })
    );
    await reconnect();
    act(() => useMessageStore.getState().upsertMessage(msg(4)));
    await act(async () => respond(page(3, 2, 1)));

    expect(ids()).toEqual(['m4', 'm3', 'm2', 'm1']);
  });

  it('restarts from the latest page when it does not reach the old messages', async () => {
    RCInstance.getMessages.mockResolvedValue(page(9, 8, 7));
    await reconnect();

    expect(ids()).toEqual(['m9', 'm8', 'm7']);
    expect(useMessageStore.getState().messagesOffset).toBe(3);
    expect(setHasMoreMessages).toHaveBeenCalledWith(true);
  });

  it('keeps the list when the fetch fails', async () => {
    RCInstance.getMessages.mockResolvedValue(new Error('offline'));
    await reconnect();

    expect(ids()).toEqual(['m2', 'm1']);
  });

  it('adds missed replies to the open thread', async () => {
    const reply = (n) => msg(n, { tmid: 'm1' });
    useMessageStore.setState({
      threadMainMessage: msg(1),
      threadMessages: [reply(3)],
    });
    RCInstance.getMessages.mockResolvedValue(page(2, 1));
    RCInstance.getThreadMessages.mockResolvedValue({
      messages: [reply(3), reply(4)],
    });
    await reconnect();

    expect(RCInstance.getThreadMessages).toHaveBeenCalledWith('m1');
    expect(ids('threadMessages')).toEqual(['m4', 'm3']);
  });

  it('stops listening when the user signs out', async () => {
    await act(async () =>
      useUserStore.setState({ isUserAuthenticated: false })
    );
    expect(listeners.size).toBe(0);
  });
});

/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../context/RCInstance';
import { useChannelStore, useMessageStore, useUserStore } from '../store';
import useLoadMissedMessages from './useLoadMissedMessages';

const ME = 'me';
const msg = (n, extra) => ({
  _id: `m${n}`,
  ts: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString(),
  u: { _id: 'other' },
  ...extra,
});
const own = (n) => msg(n, { u: { _id: ME } });
const page = (...items) => ({
  messages: items.map((m) => (typeof m === 'number' ? msg(m) : m)),
});
const ids = (key = 'messages') =>
  useMessageStore.getState()[key].map((m) => m._id);

describe('useLoadMissedMessages', () => {
  let root;
  let RCInstance;
  let setHasMoreMessages;
  let reconnectListeners;
  let messageListeners;
  let deleteListeners;

  const reconnect = () =>
    act(async () => reconnectListeners.forEach((listener) => listener()));

  // The chat body and the hook both listen to the live feed.
  const receive = (message) =>
    act(() => {
      useMessageStore.getState().upsertMessage(message);
      messageListeners.forEach((listener) => listener(message));
    });
  const receiveDelete = (messageId) =>
    act(() => {
      useMessageStore.getState().removeMessage(messageId);
      deleteListeners.forEach((listener) => listener(messageId));
    });

  const delayResponses = () => {
    const respond = [];
    RCInstance.getMessages.mockImplementation(
      () =>
        new Promise((resolve) => {
          respond.push((response) => act(async () => resolve(response)));
        })
    );
    return respond;
  };

  const Host = () => {
    useLoadMissedMessages(setHasMoreMessages);
    return null;
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    reconnectListeners = new Set();
    messageListeners = new Set();
    deleteListeners = new Set();
    setHasMoreMessages = jest.fn();
    RCInstance = {
      rid: 'room',
      addReconnectListener: (cb) => reconnectListeners.add(cb),
      removeReconnectListener: (cb) => reconnectListeners.delete(cb),
      addMessageListener: (cb) => messageListeners.add(cb),
      removeMessageListener: (cb) => messageListeners.delete(cb),
      addMessageDeleteListener: (cb) => deleteListeners.add(cb),
      removeMessageDeleteListener: (cb) => deleteListeners.delete(cb),
      channelInfo: jest.fn(),
      getMessages: jest.fn(),
      getThreadMessages: jest.fn(),
    };
    useUserStore.setState({ isUserAuthenticated: true, userId: ME });
    useChannelStore.setState({ channelInfo: { _id: 'room', t: 'c' } });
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

  afterEach(async () => {
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  it('adds missed messages in order and without duplicates', async () => {
    RCInstance.getMessages.mockResolvedValue(page(3, 2, 1));
    await reconnect();

    expect(ids()).toEqual(['m3', 'm2', 'm1']);
    expect(setHasMoreMessages).not.toHaveBeenCalled();
    expect(messageListeners.size).toBe(0);
    expect(deleteListeners.size).toBe(0);
  });

  it('keeps a live message that arrives during the fetch', async () => {
    const respond = delayResponses();
    await reconnect();
    receive(msg(4));
    await respond[0](page(3, 2, 1));

    expect(ids()).toEqual(['m4', 'm3', 'm2', 'm1']);
  });

  it('restarts from the latest page when it does not reach the old messages', async () => {
    RCInstance.getMessages.mockResolvedValue(page(9, 8, 7));
    await reconnect();

    expect(ids()).toEqual(['m9', 'm8', 'm7']);
    expect(useMessageStore.getState().messagesOffset).toBe(3);
    expect(setHasMoreMessages).toHaveBeenCalledWith(true);
  });

  it.each([
    ['inside', [9, own(8), 7]],
    ['the oldest in', [9, 8, own(7)]],
  ])(
    'finds the gap when a message sent while offline is %s the page',
    async (_, items) => {
      const sent = items.find((m) => typeof m !== 'number');
      act(() => useMessageStore.getState().upsertMessage(sent));
      RCInstance.getMessages.mockResolvedValue(page(...items));
      await reconnect();

      expect(ids()).toEqual(['m9', 'm8', 'm7']);
      expect(setHasMoreMessages).toHaveBeenCalledWith(true);
    }
  );

  it('still finds the gap after an earlier fetch failed', async () => {
    RCInstance.getMessages.mockResolvedValueOnce(new Error('offline'));
    await reconnect();
    expect(ids()).toEqual(['m2', 'm1']);

    receive(msg(8));
    RCInstance.getMessages.mockResolvedValueOnce(page(9, 8, 7));
    await reconnect();

    expect(ids()).toEqual(['m9', 'm8', 'm7']);
  });

  it('does not bring back messages deleted during the fetch', async () => {
    const respond = delayResponses();
    await reconnect();
    receiveDelete('m2');
    receiveDelete('m3');
    await respond[0](page(4, 3, 2, 1));

    expect(ids()).toEqual(['m4', 'm1']);
  });

  it('keeps an edit received during the fetch', async () => {
    const respond = delayResponses();
    await reconnect();
    receive(msg(2, { msg: 'new' }));
    await respond[0](page(3, msg(2, { msg: 'old' }), 1));

    expect(ids()).toEqual(['m3', 'm2', 'm1']);
    expect(useMessageStore.getState().messages[1].msg).toBe('new');
  });

  it('ignores an older response that resolves last', async () => {
    const respond = delayResponses();
    await reconnect();
    await reconnect();
    await respond[1](page(20, 19, 18));
    await respond[0](page(9, 8));

    expect(ids()).toEqual(['m20', 'm19', 'm18']);
    expect(useMessageStore.getState().messagesOffset).toBe(3);
  });

  it('resolves the room type when the store holds another room', async () => {
    useChannelStore.setState({ channelInfo: { _id: 'old-room', t: 'c' } });
    RCInstance.channelInfo.mockResolvedValue({
      success: true,
      room: { _id: 'room', t: 'p' },
    });
    RCInstance.getMessages.mockResolvedValue(page(3, 2, 1));
    await reconnect();

    expect(RCInstance.getMessages).toHaveBeenCalledWith(false, undefined, true);
    expect(ids()).toEqual(['m3', 'm2', 'm1']);
  });

  it('adds missed replies to the open thread', async () => {
    const reply = (n) => msg(n, { tmid: 'm1' });
    useMessageStore.setState({
      threadMainMessage: msg(1),
      threadMessages: [reply(3)],
    });
    RCInstance.getMessages.mockResolvedValue(page(2, 1));
    RCInstance.getThreadMessages.mockResolvedValue(page(reply(3), reply(4)));
    await reconnect();

    expect(RCInstance.getThreadMessages).toHaveBeenCalledWith('m1');
    expect(ids('threadMessages')).toEqual(['m4', 'm3']);
  });

  it('stops listening when the user signs out', async () => {
    await act(async () =>
      useUserStore.setState({ isUserAuthenticated: false })
    );
    expect(reconnectListeners.size).toBe(0);
  });
});

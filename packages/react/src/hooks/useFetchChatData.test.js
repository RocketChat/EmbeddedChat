/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../context/RCInstance';
import {
  useChannelStore,
  useMemberStore,
  useMessageStore,
  usePinnedMessageStore,
  useStarredMessageStore,
  useUserStore,
} from '../store';
import useFetchChatData from './useFetchChatData';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createInstance(rid, overrides = {}) {
  return {
    rid,
    channelInfo: jest.fn(),
    getMessages: jest.fn(),
    getChannelRoles: jest.fn(async () => ({ roles: [] })),
    getUserRoles: jest.fn(async () => ({ result: [] })),
    ...overrides,
  };
}

describe('useFetchChatData stale room response handling', () => {
  let root;
  let latestHook;

  const Harness = ({ showRoles = true }) => {
    latestHook = useFetchChatData(showRoles);
    return null;
  };

  const renderWith = (rcInstance, showRoles = true) =>
    act(async () => {
      root.render(
        <RCContext.Provider value={{ RCInstance: rcInstance }}>
          <Harness showRoles={showRoles} />
        </RCContext.Provider>
      );
    });

  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    root = createRoot(document.createElement('div'));
    useUserStore.setState({ isUserAuthenticated: true });
    useChannelStore.setState({
      channelInfo: {},
      isChannelPrivate: false,
    });
    useMessageStore.setState({
      messages: [],
      messagesOffset: 0,
    });
    useMemberStore.setState({
      admins: [],
      members: [],
      memberRoles: {},
    });
    usePinnedMessageStore.setState({ pinnedMessages: [] });
    useStarredMessageStore.setState({ starredMessages: [] });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('switches from private room to public room and resets privacy flag', async () => {
    const privateRoom = createInstance('room-a', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-a', t: 'p' },
      })),
      getMessages: jest.fn(async () => ({
        messages: [{ _id: 'msg-a', msg: 'private' }],
        count: 1,
      })),
    });
    const publicRoom = createInstance('room-b', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-b', t: 'c' },
      })),
      getMessages: jest.fn(async () => ({
        messages: [{ _id: 'msg-b', msg: 'public' }],
        count: 2,
      })),
    });

    await renderWith(privateRoom);
    await act(async () => latestHook.getMessagesAndRoles(false));
    expect(useChannelStore.getState().isChannelPrivate).toBe(true);
    expect(useChannelStore.getState().channelInfo._id).toBe('room-a');

    await renderWith(publicRoom);
    await act(async () => latestHook.getMessagesAndRoles(false));
    expect(useChannelStore.getState().isChannelPrivate).toBe(false);
    expect(useChannelStore.getState().channelInfo._id).toBe('room-b');
    expect(publicRoom.getMessages).toHaveBeenCalledWith(
      false,
      undefined,
      false
    );
  });

  test('ignores a delayed channelInfo response from the previous RCInstance', async () => {
    const roomAInfo = deferred();
    const roomA = createInstance('room-a', {
      channelInfo: jest.fn(() => roomAInfo.promise),
      getMessages: jest.fn(async () => ({
        messages: [{ _id: 'msg-a', msg: 'stale' }],
        count: 1,
      })),
    });
    const roomB = createInstance('room-b', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-b', t: 'c' },
      })),
      getMessages: jest.fn(async () => ({
        messages: [{ _id: 'msg-b', msg: 'fresh' }],
        count: 2,
      })),
      getChannelRoles: jest.fn(async () => ({
        roles: [{ u: { username: 'bob' }, roles: ['moderator'] }],
      })),
      getUserRoles: jest.fn(async () => ({
        result: [{ username: 'bob' }],
      })),
    });

    await renderWith(roomA);
    let pendingA;
    await act(async () => {
      pendingA = latestHook.getMessagesAndRoles(false);
    });

    await renderWith(roomB);
    await act(async () => latestHook.getMessagesAndRoles(false));

    await act(async () => {
      roomAInfo.resolve({
        success: true,
        room: { _id: 'room-a', t: 'p' },
      });
      await pendingA;
    });

    expect(useChannelStore.getState().channelInfo._id).toBe('room-b');
    expect(useChannelStore.getState().isChannelPrivate).toBe(false);
    expect(useMessageStore.getState().messages.map((m) => m._id)).toEqual([
      'msg-b',
    ]);
    expect(useMessageStore.getState().messagesOffset).toBe(2);
    expect(useMemberStore.getState().admins).toEqual(['bob']);
  });

  test('ignores a delayed getMessages response from the previous RCInstance', async () => {
    const roomAMessages = deferred();
    const roomA = createInstance('room-a', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-a', t: 'p' },
      })),
      getMessages: jest.fn(() => roomAMessages.promise),
    });
    const roomB = createInstance('room-b', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-b', t: 'c' },
      })),
      getMessages: jest.fn(async () => ({
        messages: [{ _id: 'msg-b', msg: 'fresh' }],
        count: 5,
      })),
    });

    await renderWith(roomA);
    let pendingA;
    await act(async () => {
      pendingA = latestHook.getMessagesAndRoles(false);
    });

    await renderWith(roomB);
    await act(async () => latestHook.getMessagesAndRoles(false));

    await act(async () => {
      roomAMessages.resolve({
        messages: [{ _id: 'msg-a', msg: 'stale' }],
        count: 1,
      });
      await pendingA;
    });

    expect(useMessageStore.getState().messages.map((m) => m._id)).toEqual([
      'msg-b',
    ]);
    expect(useMessageStore.getState().messagesOffset).toBe(5);
  });

  test('handles A -> B -> A switching without applying the first A response', async () => {
    const firstAMessages = deferred();
    const roomA1 = createInstance('room-a', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-a', t: 'p' },
      })),
      getMessages: jest.fn(() => firstAMessages.promise),
    });
    const roomB = createInstance('room-b', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-b', t: 'c' },
      })),
      getMessages: jest.fn(async () => ({
        messages: [{ _id: 'msg-b', msg: 'b' }],
        count: 1,
      })),
    });
    const roomA2 = createInstance('room-a', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-a', t: 'p' },
      })),
      getMessages: jest.fn(async () => ({
        messages: [{ _id: 'msg-a2', msg: 'latest-a' }],
        count: 3,
      })),
    });

    await renderWith(roomA1);
    let pendingA1;
    await act(async () => {
      pendingA1 = latestHook.getMessagesAndRoles(false);
    });

    await renderWith(roomB);
    await act(async () => latestHook.getMessagesAndRoles(false));

    await renderWith(roomA2);
    await act(async () => latestHook.getMessagesAndRoles(false));

    await act(async () => {
      firstAMessages.resolve({
        messages: [{ _id: 'msg-a1', msg: 'stale-a' }],
        count: 99,
      });
      await pendingA1;
    });

    expect(useMessageStore.getState().messages.map((m) => m._id)).toEqual([
      'msg-a2',
    ]);
    expect(useMessageStore.getState().messagesOffset).toBe(3);
  });

  test('ignores pending responses after the hook unmounts', async () => {
    const infoDeferred = deferred();
    const roomA = createInstance('room-a', {
      channelInfo: jest.fn(() => infoDeferred.promise),
    });

    await renderWith(roomA);
    let pending;
    await act(async () => {
      pending = latestHook.getMessagesAndRoles(false);
    });

    await act(async () => root.unmount());
    root = createRoot(document.createElement('div'));

    await act(async () => {
      infoDeferred.resolve({
        success: true,
        room: { _id: 'room-a', t: 'p' },
      });
      await pending;
    });

    expect(useChannelStore.getState().channelInfo).toEqual({});
    expect(useChannelStore.getState().isChannelPrivate).toBe(false);
  });

  test('ignores a delayed getPinnedMessages response from the previous RCInstance', async () => {
    const roomAPinned = deferred();
    const roomA = createInstance('room-a', {
      getPinnedMessages: jest.fn(() => roomAPinned.promise),
    });
    const roomB = createInstance('room-b', {
      getPinnedMessages: jest.fn(async () => ({
        messages: [{ _id: 'pin-b', msg: 'fresh pin' }],
      })),
    });

    await renderWith(roomA);
    let pendingA;
    await act(async () => {
      pendingA = latestHook.getPinnedMessages();
    });

    await renderWith(roomB);
    await act(async () => latestHook.getPinnedMessages());

    await act(async () => {
      roomAPinned.resolve({
        messages: [{ _id: 'pin-a', msg: 'stale pin' }],
      });
      await pendingA;
    });

    expect(
      usePinnedMessageStore.getState().pinnedMessages.map((m) => m._id)
    ).toEqual(['pin-b']);
  });

  test('ignores a delayed getStarredMessages response from the previous RCInstance', async () => {
    const roomAStarred = deferred();
    const roomA = createInstance('room-a', {
      getStarredMessages: jest.fn(() => roomAStarred.promise),
    });
    const roomB = createInstance('room-b', {
      getStarredMessages: jest.fn(async () => ({
        messages: [{ _id: 'star-b', msg: 'fresh star' }],
      })),
    });

    await renderWith(roomA);
    let pendingA;
    await act(async () => {
      pendingA = latestHook.getStarredMessages();
    });

    await renderWith(roomB);
    await act(async () => latestHook.getStarredMessages());

    await act(async () => {
      roomAStarred.resolve({
        messages: [{ _id: 'star-a', msg: 'stale star' }],
      });
      await pendingA;
    });

    expect(
      useStarredMessageStore.getState().starredMessages.map((m) => m._id)
    ).toEqual(['star-b']);
  });

  test('applies pinned and starred messages for the current room', async () => {
    const roomA = createInstance('room-a', {
      getPinnedMessages: jest.fn(async () => ({
        messages: [{ _id: 'pin-a' }],
      })),
      getStarredMessages: jest.fn(async () => ({
        messages: [{ _id: 'star-a' }],
      })),
    });

    await renderWith(roomA);
    await act(async () => latestHook.getPinnedMessages());
    await act(async () => latestHook.getStarredMessages());

    expect(
      usePinnedMessageStore.getState().pinnedMessages.map((m) => m._id)
    ).toEqual(['pin-a']);
    expect(
      useStarredMessageStore.getState().starredMessages.map((m) => m._id)
    ).toEqual(['star-a']);
  });
});

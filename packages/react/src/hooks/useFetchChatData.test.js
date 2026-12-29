/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../context/RCInstance';
import {
  useChannelStore,
  useMemberStore,
  useMessageStore,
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
});

describe('useFetchChatData stale permission response handling', () => {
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

  const makePermissions = (roles) => ({
    update: [{ _id: 'edit-message', roles }],
  });

  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    root = createRoot(document.createElement('div'));
    useUserStore.setState({
      isUserAuthenticated: true,
      viewUserInfoPermissions: {},
      userPinPermissions: {},
    });
    useMessageStore.setState({
      editMessagePermissions: {},
      deleteMessageRoles: {},
      deleteOwnMessageRoles: {},
      forceDeleteMessageRoles: {},
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('ignores a delayed permissionInfo response from the previous RCInstance', async () => {
    const permA = deferred();
    const permB = makePermissions(['owner']);
    const instanceA = createInstance('room-a', {
      permissionInfo: jest.fn(() => permA.promise),
    });
    const instanceB = createInstance('room-b', {
      permissionInfo: jest.fn(async () => permB),
    });

    await renderWith(instanceA);
    let pendingA;
    await act(async () => {
      pendingA = latestHook.fetchAndSetPermissions();
    });

    await renderWith(instanceB);
    let resultB;
    await act(async () => {
      resultB = await latestHook.fetchAndSetPermissions();
    });

    expect(resultB).toBe(latestHook.permissionsRef.current.map);
    expect(useMessageStore.getState().editMessagePermissions).toEqual({
      _id: 'edit-message',
      roles: ['owner'],
    });

    let resultA;
    await act(async () => {
      permA.resolve(makePermissions(['user']));
      resultA = await pendingA;
    });

    expect(resultA).toBeNull();
    expect(useMessageStore.getState().editMessagePermissions).toEqual({
      _id: 'edit-message',
      roles: ['owner'],
    });
    expect(latestHook.permissionsRef.current.raw).toEqual(permB);
    expect(latestHook.permissionsRef.current.map.get('edit-message')).toEqual({
      _id: 'edit-message',
      roles: ['owner'],
    });
  });

  test('ignores a delayed permissionInfo response after logout', async () => {
    const permA = deferred();
    const instanceA = createInstance('room-a', {
      permissionInfo: jest.fn(() => permA.promise),
    });

    await renderWith(instanceA);
    let pendingA;
    await act(async () => {
      pendingA = latestHook.fetchAndSetPermissions();
    });

    await act(async () => {
      useUserStore.setState({ isUserAuthenticated: false });
    });

    let resultA;
    await act(async () => {
      permA.resolve(makePermissions(['user']));
      resultA = await pendingA;
    });

    expect(resultA).toBeNull();
    expect(latestHook.permissionsRef.current).toBeNull();
    expect(useMessageStore.getState().editMessagePermissions).toEqual({});
  });

  test('ignores a delayed permissionInfo response after unmount', async () => {
    const permA = deferred();
    const instanceA = createInstance('room-a', {
      permissionInfo: jest.fn(() => permA.promise),
    });

    await renderWith(instanceA);
    let pendingA;
    await act(async () => {
      pendingA = latestHook.fetchAndSetPermissions();
    });

    await act(async () => root.unmount());
    root = createRoot(document.createElement('div'));

    let resultA;
    await act(async () => {
      permA.resolve(makePermissions(['user']));
      resultA = await pendingA;
    });

    expect(resultA).toBeNull();
    expect(latestHook.permissionsRef.current).toBeNull();
    expect(useMessageStore.getState().editMessagePermissions).toEqual({});
  });

  test('ignores an earlier overlapping permissionInfo response on the same instance', async () => {
    const firstPerm = deferred();
    const secondPerm = deferred();
    const permissionInfo = jest
      .fn()
      .mockImplementationOnce(() => firstPerm.promise)
      .mockImplementationOnce(() => secondPerm.promise);
    const instanceA = createInstance('room-a', { permissionInfo });

    await renderWith(instanceA);
    let pendingFirst;
    let pendingSecond;
    await act(async () => {
      pendingFirst = latestHook.fetchAndSetPermissions();
      pendingSecond = latestHook.fetchAndSetPermissions();
    });

    await act(async () => {
      secondPerm.resolve(makePermissions(['owner']));
      await pendingSecond;
    });

    let firstResult;
    await act(async () => {
      firstPerm.resolve(makePermissions(['user']));
      firstResult = await pendingFirst;
    });

    expect(firstResult).toBeNull();
    expect(useMessageStore.getState().editMessagePermissions).toEqual({
      _id: 'edit-message',
      roles: ['owner'],
    });
    expect(latestHook.permissionsRef.current.map.get('edit-message')).toEqual({
      _id: 'edit-message',
      roles: ['owner'],
    });
  });

  test('keeps unchanged permission responses cached without reapplying setters', async () => {
    const perms = makePermissions(['owner']);
    const instanceA = createInstance('room-a', {
      permissionInfo: jest.fn(async () => perms),
    });
    const originalSetter = useMessageStore.getState().setEditMessagePermissions;
    const setEditMessagePermissions = jest.fn();
    useMessageStore.setState({ setEditMessagePermissions });

    try {
      await renderWith(instanceA);
      let firstMap;
      let secondMap;
      await act(async () => {
        firstMap = await latestHook.fetchAndSetPermissions();
      });
      await act(async () => {
        secondMap = await latestHook.fetchAndSetPermissions();
      });

      expect(secondMap).toBe(firstMap);
      expect(setEditMessagePermissions).toHaveBeenCalledTimes(1);
      expect(setEditMessagePermissions).toHaveBeenCalledWith({
        _id: 'edit-message',
        roles: ['owner'],
      });
    } finally {
      await act(async () => {
        useMessageStore.setState({ setEditMessagePermissions: originalSetter });
      });
    }
  });

  test('does not cancel in-flight permissionInfo when getMessagesAndRoles runs', async () => {
    const permA = deferred();
    const instanceA = createInstance('room-a', {
      permissionInfo: jest.fn(() => permA.promise),
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-a', t: 'c' },
      })),
      getMessages: jest.fn(async () => ({
        messages: [{ _id: 'msg-a', msg: 'hello' }],
        count: 1,
      })),
    });

    await renderWith(instanceA);
    let pendingPerm;
    await act(async () => {
      pendingPerm = latestHook.fetchAndSetPermissions();
      await latestHook.getMessagesAndRoles(false);
    });

    let resultPerm;
    await act(async () => {
      permA.resolve(makePermissions(['owner']));
      resultPerm = await pendingPerm;
    });

    expect(resultPerm).not.toBeNull();
    expect(useMessageStore.getState().editMessagePermissions).toEqual({
      _id: 'edit-message',
      roles: ['owner'],
    });
  });

  test('ignores a stale permissionInfo rejection after workspace switch', async () => {
    const permA = deferred();
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const instanceA = createInstance('room-a', {
        permissionInfo: jest.fn(() => permA.promise),
      });
      const instanceB = createInstance('room-b', {
        permissionInfo: jest.fn(async () => makePermissions(['owner'])),
      });

      await renderWith(instanceA);
      let pendingA;
      await act(async () => {
        pendingA = latestHook.fetchAndSetPermissions();
      });

      await renderWith(instanceB);
      await act(async () => {
        await latestHook.fetchAndSetPermissions();
      });

      let resultA;
      await act(async () => {
        permA.reject(new Error('network error'));
        resultA = await pendingA;
      });

      expect(resultA).toBeNull();
      expect(errorSpy).not.toHaveBeenCalled();
      expect(useMessageStore.getState().editMessagePermissions).toEqual({
        _id: 'edit-message',
        roles: ['owner'],
      });
    } finally {
      errorSpy.mockRestore();
    }
  });
});

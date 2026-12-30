/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@embeddedchat/ui-elements';
import { useRCContext } from '../../context/RCInstance';
import {
  useAiStore,
  useChannelStore,
  useMemberStore,
  useMessageStore,
  useSearchMessageStore,
  useSidebarStore,
  useUserStore,
} from '../../store';
import useFetchChatData from '../../hooks/useFetchChatData';
import DefaultTheme from '../../theme/DefaultTheme';
import ChatHeader from './ChatHeader';

jest.mock('../../context/RCInstance', () => ({ useRCContext: jest.fn() }));
jest.mock('../../hooks/useFetchChatData', () => jest.fn());
jest.mock('../DynamicHeader', () => ({ DynamicHeader: () => null }));
jest.mock('../Markdown', () => ({ Markdown: () => null }));
jest.mock('@embeddedchat/ui-elements', () => {
  const actual = jest.requireActual('@embeddedchat/ui-elements');
  const dispatchToast = jest.fn();
  const overrides = {
    configOverrides: {},
    variantOverrides: {},
    classNames: '',
    styleOverrides: {},
  };
  return {
    ...actual,
    useToastBarDispatch: () => dispatchToast,
    useComponentOverrides: () => overrides,
  };
});

function deferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function createInstance(rid, overrides = {}) {
  return {
    rid,
    getHost: () => 'http://localhost:3000',
    channelInfo: jest.fn(async () => ({
      success: true,
      room: { _id: rid, t: 'c' },
    })),
    permissionInfo: jest.fn(async () => ({
      success: true,
      update: [{ _id: 'post-readonly', roles: ['owner'] }],
    })),
    getChannelRoles: jest.fn(async () => ({ success: true, roles: [] })),
    getSettings: jest.fn(async () => ({ settings: [] })),
    getMessageLimit: jest.fn(async () => ({ value: undefined })),
    logout: jest.fn(async () => {}),
    ...overrides,
  };
}

describe('ChatHeader room switching state resets', () => {
  let root;

  const renderHeader = (rcInstance) => {
    useRCContext.mockReturnValue({
      RCInstance: rcInstance,
      ECOptions: { showName: true, showAvatar: false, enableThreads: false },
    });
    return act(async () => {
      root.render(
        <ThemeProvider theme={DefaultTheme}>
          <ChatHeader channelName="test" setClosableState={() => {}} />
        </ThemeProvider>
      );
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    root = createRoot(document.createElement('div'));
    useFetchChatData.mockReturnValue({
      getMessagesAndRoles: jest.fn(),
      getStarredMessages: jest.fn(),
      getPinnedMessages: jest.fn(),
    });
    useUserStore.setState({
      isUserAuthenticated: true,
      userId: 'user-1',
      roles: ['user'],
      canSendMsg: true,
    });
    useChannelStore.setState({
      channelInfo: {},
      isChannelPrivate: false,
      isChannelReadOnly: false,
      isChannelArchived: false,
      isRoomTeam: false,
    });
    useMemberStore.setState({ showMembers: false });
    useMessageStore.setState({ showPinned: false, showStarred: false });
    useSearchMessageStore.setState({ showSearch: false });
    useSidebarStore.setState({ showSidebar: false });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('resets read-only and team flags when switching to a normal writable room', async () => {
    const teamReadOnlyRoom = createInstance('room-a', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-a', t: 'p', teamMain: true, ro: true },
      })),
    });
    const normalRoom = createInstance('room-b', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-b', t: 'c' },
      })),
    });

    await renderHeader(teamReadOnlyRoom);
    expect(useChannelStore.getState().isRoomTeam).toBe(true);
    expect(useChannelStore.getState().isChannelReadOnly).toBe(true);
    expect(useUserStore.getState().canSendMsg).toBe(false);

    await renderHeader(normalRoom);
    expect(useChannelStore.getState().isRoomTeam).toBe(false);
    expect(useChannelStore.getState().isChannelReadOnly).toBe(false);
    expect(useChannelStore.getState().isChannelPrivate).toBe(false);
    expect(useUserStore.getState().canSendMsg).toBe(true);
  });

  test('clears canSendMsg immediately when entering a read-only room and ignores stale permissions', async () => {
    const stalePermissions = deferred();
    const readOnlyA = createInstance('room-a', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-a', t: 'c', ro: true },
      })),
      permissionInfo: jest.fn(() => stalePermissions.promise),
    });
    const readOnlyB = createInstance('room-b', {
      channelInfo: jest.fn(async () => ({
        success: true,
        room: { _id: 'room-b', t: 'c', ro: true },
      })),
      permissionInfo: jest.fn(async () => ({
        success: true,
        update: [{ _id: 'post-readonly', roles: ['admin'] }],
      })),
    });

    await renderHeader(readOnlyA);
    expect(useUserStore.getState().canSendMsg).toBe(false);

    await renderHeader(readOnlyB);
    expect(useUserStore.getState().canSendMsg).toBe(false);

    await act(async () => {
      stalePermissions.resolve({
        success: true,
        update: [{ _id: 'post-readonly', roles: ['user'] }],
      });
    });

    expect(useUserStore.getState().canSendMsg).toBe(false);
  });
});

describe('ChatHeader catch up', () => {
  test('drops a summary that arrives after catch-ups were cleared', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const summary = deferred();
    const container = document.createElement('div');
    const root = createRoot(container);
    useFetchChatData.mockReturnValue({ getMessagesAndRoles: jest.fn() });
    useUserStore.setState({ isUserAuthenticated: true, userId: 'user-1' });
    useMessageStore.setState({
      messages: [{ _id: 'message-1', msg: 'hello', ts: new Date() }],
      isThreadOpen: false,
    });
    useRCContext.mockReturnValue({
      RCInstance: createInstance('room-a'),
      ECOptions: {
        roomId: 'room-a',
        aiAdapter: {
          isAvailable: async () => true,
          summarize: () => summary.promise,
        },
      },
    });

    await act(async () =>
      root.render(
        <ThemeProvider theme={DefaultTheme}>
          <ChatHeader
            optionConfig={{ surfaceItems: ['catch-up'], menuItems: [] }}
          />
        </ThemeProvider>
      )
    );
    await act(async () =>
      container
        .querySelector('button')
        .dispatchEvent(new MouseEvent('click', { bubbles: true }))
    );
    expect(useAiStore.getState().isCatchUpProcessing).toBe(true);

    await act(async () => useAiStore.getState().clearCatchUps());
    await act(async () => summary.resolve('private summary'));

    expect(useAiStore.getState().channelCatchUps).toEqual([]);
    expect(useAiStore.getState().isCatchUpProcessing).toBe(false);
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });
});

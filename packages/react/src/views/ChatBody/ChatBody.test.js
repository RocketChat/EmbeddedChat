/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Throbber,
  Modal,
  Button,
  useComponentOverrides,
  useTheme,
} from '@embeddedchat/ui-elements';
import { RCInstanceProvider } from '../../context/RCInstance';
import {
  useMessageStore,
  useUserStore,
  useChannelStore,
  useLoginStore,
  useAiStore,
} from '../../store';
import { useRCAuth } from '../../hooks/useRCAuth';
import useFetchChatData from '../../hooks/useFetchChatData';
import useUiKitStore from '../../store/uiKitStore';
import useUiKitActionManager from '../../hooks/uiKit/useUiKitActionManager';
import MessageList from '../MessageList';
import ThreadMessageList from '../Thread/ThreadMessageList';
import TotpModal from '../TotpModal/TwoFactorTotpModal';
import LoginForm from '../LoginForm/LoginForm';
import RecentMessageButton from './RecentMessageButton';
import UiKitModal from '../ModalBlock/uiKit/UiKitModal';
import ChatBody from './ChatBody';

jest.mock('@embeddedchat/ui-elements', () => {
  const ReactLib = jest.requireActual('react');
  const MockBox = ReactLib.forwardRef(({ children, className }, ref) => (
    <div ref={ref} className={className}>
      {children}
    </div>
  ));
  MockBox.displayName = 'Box';
  return {
    Box: MockBox,
    Throbber: jest.fn(),
    Modal: jest.fn(),
    Button: jest.fn(),
    useComponentOverrides: jest.fn(),
    useTheme: jest.fn(),
  };
});

jest.mock('@emotion/react', () => ({ css: () => '' }));
jest.mock('./ChatBody.styles', () => ({ getChatbodyStyles: () => ({}) }));
jest.mock('../MessageList', () => jest.fn());
jest.mock('../Thread/ThreadMessageList', () => jest.fn());
jest.mock('../TotpModal/TwoFactorTotpModal', () => jest.fn());
jest.mock('../LoginForm/LoginForm', () => jest.fn());
jest.mock('./RecentMessageButton', () => jest.fn());
jest.mock('../ModalBlock/uiKit/UiKitModal', () => jest.fn());
jest.mock('../../hooks/useRCAuth', () => ({ useRCAuth: jest.fn() }));
jest.mock('../../hooks/useFetchChatData', () => jest.fn());
jest.mock('../../store/uiKitStore', () => jest.fn());
jest.mock('../../hooks/uiKit/useUiKitActionManager', () => jest.fn());
jest.mock('../../store', () => ({
  useMessageStore: jest.fn(),
  useUserStore: jest.fn(),
  useChannelStore: jest.fn(),
  useLoginStore: jest.fn(),
  useAiStore: jest.fn(),
}));

describe('ChatBody thread scroll restoration', () => {
  let root;
  let messageListRef;
  let getOlderMessages;
  let rcInstance;
  let messageState;
  let scrollHeightValue;
  let clientHeightValue;
  let rafQueue;

  const renderChatBody = () =>
    act(async () => {
      root.render(
        <RCInstanceProvider
          value={{ RCInstance: rcInstance, ECOptions: { enableThreads: true } }}
        >
          <ChatBody
            anonymousMode={false}
            showRoles={false}
            messageListRef={messageListRef}
            scrollToBottom={jest.fn()}
            clearUnreadDividerRef={{ current: null }}
          />
        </RCInstanceProvider>
      );
    });

  const bindScrollMetrics = (el) => {
    Object.defineProperty(el, 'scrollHeight', {
      configurable: true,
      get: () => scrollHeightValue,
    });
    Object.defineProperty(el, 'clientHeight', {
      configurable: true,
      get: () => clientHeightValue,
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    rafQueue = [];
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    Throbber.mockReturnValue(null);
    Modal.mockReturnValue(null);
    Button.mockReturnValue(null);
    useComponentOverrides.mockReturnValue({
      classNames: '',
      styleOverrides: {},
    });
    useTheme.mockReturnValue({ theme: {}, mode: 'light' });
    MessageList.mockImplementation(() => <div data-testid="message-list" />);
    ThreadMessageList.mockImplementation(() => (
      <div data-testid="thread-list" />
    ));
    TotpModal.mockReturnValue(null);
    LoginForm.mockReturnValue(null);
    RecentMessageButton.mockReturnValue(null);
    UiKitModal.mockReturnValue(null);

    root = createRoot(document.createElement('div'));
    messageListRef = { current: null };
    scrollHeightValue = 2000;
    clientHeightValue = 500;
    getOlderMessages = jest.fn(async () => ({
      messages: [{ _id: 'older-1' }],
    }));

    rcInstance = {
      addMessageListener: jest.fn(),
      removeMessageListener: jest.fn(),
      addMessageDeleteListener: jest.fn(),
      removeMessageDeleteListener: jest.fn(),
      addActionTriggeredListener: jest.fn(),
      removeActionTriggeredListener: jest.fn(),
      addUiInteractionListener: jest.fn(),
      removeUiInteractionListener: jest.fn(),
      getThreadMessages: jest.fn(async () => ({ messages: [] })),
      getOlderMessages,
    };

    messageState = {
      messages: [{ _id: 'm1' }],
      messagesOffset: 50,
      setMessagesOffset: jest.fn(),
      threadMessages: [],
      setThreadMessages: jest.fn(),
      upsertMessage: jest.fn(),
      removeMessage: jest.fn(),
      setMessages: jest.fn(),
      isThreadOpen: false,
      threadMainMessage: null,
    };

    useRCAuth.mockReturnValue({ handleLogin: jest.fn() });
    useUiKitActionManager.mockReturnValue({
      handleServerInteraction: jest.fn(),
    });
    useUiKitStore.mockImplementation((selector) =>
      selector({ uiKitModalOpen: false, uiKitModalData: null })
    );
    useFetchChatData.mockReturnValue({
      getMessagesAndRoles: jest.fn(),
      fetchAndSetPermissions: jest.fn(),
      permissionsRef: { current: null },
    });
    useMessageStore.mockImplementation((selector) => selector(messageState));
    useUserStore.mockImplementation((selector) =>
      selector({ isUserAuthenticated: true, username: 'alice' })
    );
    useChannelStore.mockImplementation((selector) =>
      selector({ isChannelPrivate: false, channelInfo: {} })
    );
    useLoginStore.mockImplementation((selector) =>
      selector({ isLoginIn: false })
    );
    useAiStore.mockImplementation((selector) =>
      selector({
        channelCatchUps: [],
        threadCatchUps: [],
        dismissCatchUp: jest.fn(),
      })
    );
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    jest.restoreAllMocks();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('restores main-chat scrollTop after closing thread', async () => {
    await renderChatBody();
    const el = messageListRef.current;
    bindScrollMetrics(el);

    await act(async () => {
      el.scrollTop = 640;
      el.dispatchEvent(new Event('scroll'));
    });

    scrollHeightValue = 300;
    messageState = {
      ...messageState,
      isThreadOpen: true,
      threadMainMessage: { _id: 'm1' },
    };
    await renderChatBody();

    await act(async () => {
      el.scrollTop = 0;
      el.dispatchEvent(new Event('scroll'));
    });
    expect(getOlderMessages).not.toHaveBeenCalled();

    scrollHeightValue = 2000;
    messageState = {
      ...messageState,
      isThreadOpen: false,
      threadMainMessage: null,
    };
    await renderChatBody();

    expect(el.scrollTop).toBe(640);
    expect(getOlderMessages).not.toHaveBeenCalled();
  });

  test('restores bottom position when at bottom before thread', async () => {
    await renderChatBody();
    const el = messageListRef.current;
    bindScrollMetrics(el);

    await act(async () => {
      el.scrollTop = 1500;
      el.dispatchEvent(new Event('scroll'));
    });

    scrollHeightValue = 300;
    messageState = {
      ...messageState,
      isThreadOpen: true,
      threadMainMessage: { _id: 'm1' },
    };
    await renderChatBody();

    await act(async () => {
      el.scrollTop = 0;
      el.dispatchEvent(new Event('scroll'));
    });

    scrollHeightValue = 2400;
    messageState = {
      ...messageState,
      isThreadOpen: false,
      threadMainMessage: null,
    };
    await renderChatBody();

    expect(el.scrollTop).toBe(2400);
  });

  test('skips older message fetch immediately on return to top', async () => {
    await renderChatBody();
    const el = messageListRef.current;
    bindScrollMetrics(el);

    await act(async () => {
      el.scrollTop = 0;
      el.dispatchEvent(new Event('scroll'));
    });
    getOlderMessages.mockClear();
    rafQueue.splice(0);

    messageState = {
      ...messageState,
      isThreadOpen: true,
      threadMainMessage: { _id: 'm1' },
    };
    await renderChatBody();

    messageState = {
      ...messageState,
      isThreadOpen: false,
      threadMainMessage: null,
    };
    await renderChatBody();

    await act(async () => {
      el.dispatchEvent(new Event('scroll'));
    });
    expect(getOlderMessages).not.toHaveBeenCalled();

    await act(async () => {
      rafQueue.splice(0).forEach((cb) => cb());
      el.dispatchEvent(new Event('scroll'));
    });
    expect(getOlderMessages).toHaveBeenCalledTimes(1);
  });
});

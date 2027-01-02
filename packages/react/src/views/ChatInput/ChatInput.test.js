/** @jest-environment jsdom */

/* eslint-env es2020, jest */

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import { useRCContext } from '../../context/RCInstance';
import {
  useChannelStore,
  useMemberStore,
  useMessageStore,
  useUserStore,
} from '../../store';
import useSettingsStore from '../../store/settingsStore';
import { saveDraftMessage } from '../../lib/draftMessage';
import ChatInput from './ChatInput';

const mockDispatchToast = jest.fn();

jest.mock('../../context/RCInstance', () => ({ useRCContext: jest.fn() }));

jest.mock('@embeddedchat/ui-elements', () => {
  const ReactActual = require('react');
  return {
    Box: ReactActual.forwardRef(({ is, css, ...props }, ref) =>
      ReactActual.createElement(is || 'div', { ...props, ref })
    ),
    Button: ({ children, onClick, disabled }) =>
      ReactActual.createElement(
        'button',
        { type: 'button', onClick, disabled },
        children
      ),
    Icon: () => null,
    ActionButton: ({ onClick, disabled, icon }) =>
      ReactActual.createElement('button', {
        type: 'button',
        onClick,
        disabled,
        'aria-label': icon,
      }),
    Modal: () => null,
    Throbber: () => null,
    useToastBarDispatch: () => mockDispatchToast,
    useComponentOverrides: () => ({ styleOverrides: {}, classNames: '' }),
    useTheme: () => ({ theme: {} }),
  };
});

jest.mock('./ChatInputFormattingToolbar', () => () => null);
jest.mock('./ChatInput.styles', () => ({
  getChatInputStyles: () => new Proxy({}, { get: () => ({}) }),
}));
jest.mock('../Mentions/MembersList', () => () => null);
jest.mock('../TypingUsers', () => ({ TypingUsers: () => null }));
jest.mock('../CommandList', () => ({ CommandsList: () => null }));
jest.mock('../EmojiList', () => ({ EmojiList: () => null }));
jest.mock('../ChannelState/ChannelState', () => () => null);
jest.mock('../QuoteMessage/QuoteMessage', () => () => null);
jest.mock('../AIComposerToolbar', () => () => null);

jest.mock('../../hooks/useShowCommands', () => () => jest.fn());
jest.mock('../../hooks/useSearchMentionUser', () => () => jest.fn());
jest.mock('../../hooks/useSearchEmoji', () => () => jest.fn());
jest.mock('../../hooks/useDropBox', () => () => ({ handlePaste: jest.fn() }));
jest.mock('../../hooks/useAIComposer', () => () => ({
  dismissActions: jest.fn(),
  updateSelection: jest.fn(),
  runAction: jest.fn(),
}));

jest.mock('../../lib/formatSelection', () => jest.fn());
jest.mock('../../lib/createPendingMessage', () =>
  jest.fn((msg) => ({ _id: 'pending-1', msg }))
);
jest.mock('../../lib/emoji', () => ({ parseEmoji: (text) => text }));
jest.mock('../../lib/draftMessage', () => ({
  getDraftMessage: jest.fn(() => ''),
  saveDraftMessage: jest.fn(),
  deleteDraftMessage: jest.fn(),
}));
jest.mock('../../lib/contentEditableComposer', () => ({
  installContentEditableApi: (node) => {
    if (Object.getOwnPropertyDescriptor(node, 'value')) return;
    Object.defineProperty(node, 'value', {
      get() {
        return this.textContent || '';
      },
      set(value) {
        this.textContent = value || '';
      },
      configurable: true,
    });
  },
}));

describe('ChatInput send/edit failure handling', () => {
  let root;
  let container;
  let rcInstance;

  const renderChatInput = async (overrides = {}) => {
    rcInstance = {
      rid: 'room-1',
      getHost: () => 'http://localhost:3000',
      getCommandsList: jest.fn(async () => ({ commands: [] })),
      getChannelMembers: jest.fn(async () => ({ members: [] })),
      sendTypingStatus: jest.fn(async () => {}),
      sendMessage: jest.fn(async () => ({ success: true, message: {} })),
      updateMessage: jest.fn(async () => ({ success: true })),
      logout: jest.fn(async () => {}),
      ...overrides,
    };

    useRCContext.mockReturnValue({
      RCInstance: rcInstance,
      ECOptions: { roomId: 'room-1', enableThreads: false },
    });

    await act(async () => {
      root.render(
        <ChatInput scrollToBottom={() => {}} clearUnreadDividerRef={{}} />
      );
    });

    return container.querySelector('[role="textbox"]');
  };

  const pressEnter = async (textbox) => {
    await act(async () => {
      textbox.dispatchEvent(
        new window.KeyboardEvent('keydown', { bubbles: true, code: 'Enter' })
      );
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    useUserStore.setState({
      isUserAuthenticated: true,
      canSendMsg: true,
      username: 'shikhar',
      userId: 'user-1',
      name: 'Shikhar',
    });
    useChannelStore.setState({
      isChannelReadOnly: false,
      isChannelArchived: false,
      channelInfo: { _id: 'room-1', name: 'general', t: 'c' },
    });
    useMemberStore.setState({ members: [] });
    useMessageStore.setState({
      editMessage: {},
      quoteMessage: [],
      isRecordingMessage: false,
      threadMainMessage: null,
      deletedMessage: {},
      messages: [],
    });
    useSettingsStore.setState({ messageLimit: 5000 });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('edit failure does not log out and restores the edited text', async () => {
    useMessageStore.setState({
      editMessage: { _id: 'msg-1', msg: 'old text' },
    });

    const textbox = await renderChatInput({
      updateMessage: jest.fn(async () => ({ success: false })),
    });

    textbox.value = 'edited text';
    await pressEnter(textbox);

    expect(rcInstance.logout).not.toHaveBeenCalled();
    expect(textbox.value).toBe('edited text');
    expect(useMessageStore.getState().editMessage._id).toBe('msg-1');
    expect(mockDispatchToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  });

  test('send failure restores the message text and draft', async () => {
    const textbox = await renderChatInput({
      sendMessage: jest.fn(async () => ({ success: false })),
    });

    textbox.value = 'hello failed message';
    await pressEnter(textbox);

    expect(rcInstance.logout).not.toHaveBeenCalled();
    expect(textbox.value).toBe('hello failed message');
    expect(saveDraftMessage).toHaveBeenCalledWith(
      'room-1',
      undefined,
      'user-1',
      'http://localhost:3000',
      'hello failed message'
    );
  });

  test('successful edit clears edit mode', async () => {
    useMessageStore.setState({
      editMessage: { _id: 'msg-1', msg: 'old text' },
    });

    const textbox = await renderChatInput();
    textbox.value = 'new text';
    await pressEnter(textbox);

    expect(rcInstance.updateMessage).toHaveBeenCalled();
    expect(useMessageStore.getState().editMessage).toEqual({});
  });
});

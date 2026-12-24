/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useRCContext } from '../../context/RCInstance';
import { useMessageStore, useUserStore } from '../../store';
import ChatInput from './ChatInput';

const mockDispatchToast = jest.fn();

jest.mock('@embeddedchat/ui-elements', () => {
  const { createElement, forwardRef } = jest.requireActual('react');
  const Box = forwardRef(({ is = 'div', css, ...props }, ref) =>
    createElement(is, { ...props, ref })
  );
  return {
    Box,
    Button: () => null,
    Icon: () => null,
    ActionButton: () => null,
    Modal: () => null,
    Throbber: () => null,
    useTheme: () => ({ theme: {} }),
    useComponentOverrides: () => ({ classNames: '', styleOverrides: {} }),
    useToastBarDispatch: () => mockDispatchToast,
  };
});
jest.mock('../../context/RCInstance', () => ({ useRCContext: jest.fn() }));
jest.mock('./ChatInput.styles', () => ({ getChatInputStyles: () => ({}) }));
jest.mock('./ChatInputFormattingToolbar', () => () => null);
jest.mock('../Mentions/MembersList', () => () => null);
jest.mock('../TypingUsers', () => ({ TypingUsers: () => null }));
jest.mock('../CommandList', () => ({ CommandsList: () => null }));
jest.mock('../EmojiList', () => ({ EmojiList: () => null }));
jest.mock('../ChannelState/ChannelState', () => () => null);
jest.mock('../QuoteMessage/QuoteMessage', () => () => null);
jest.mock('../AIComposerToolbar', () => () => null);

const original = { _id: 'message-1', msg: 'helo' };

describe('Editing a message', () => {
  let container;
  let root;
  let RCInstance;

  const composer = () => container.querySelector('[role="textbox"]');
  const saveEdit = async (text) => {
    await act(async () => {
      composer().value = text;
      composer().dispatchEvent(
        new KeyboardEvent('keydown', { code: 'Enter', bubbles: true })
      );
    });
  };

  beforeAll(() => {
    // jsdom does not implement innerText, which the composer reads.
    Object.defineProperty(HTMLElement.prototype, 'innerText', {
      configurable: true,
      get() {
        return this.textContent;
      },
    });
  });

  afterAll(() => {
    delete HTMLElement.prototype.innerText;
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    RCInstance = {
      getHost: () => 'http://localhost:3000',
      getCommandsList: async () => ({ commands: [] }),
      getChannelMembers: async () => ({ members: [] }),
      sendTypingStatus: async () => {},
      updateMessage: jest.fn(),
      logout: jest.fn(),
    };
    useRCContext.mockReturnValue({
      RCInstance,
      ECOptions: { roomId: 'GENERAL' },
    });
    useUserStore.setState({ isUserAuthenticated: true, userId: 'user-1' });
    useMessageStore.setState({ editMessage: original });

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(<ChatInput scrollToBottom={() => {}} />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('keeps the session and the edited text when the server refuses the edit', async () => {
    RCInstance.updateMessage.mockResolvedValue({ success: false });

    await saveEdit('hello');

    expect(RCInstance.updateMessage).toHaveBeenCalledWith('message-1', 'hello');
    expect(RCInstance.logout).not.toHaveBeenCalled();
    expect(useUserStore.getState().isUserAuthenticated).toBe(true);
    expect(useMessageStore.getState().editMessage).toBe(original);
    expect(composer().value).toBe('hello');
    expect(mockDispatchToast).toHaveBeenCalledWith({
      type: 'error',
      message: 'Failed to edit message',
    });
  });

  test('leaves edit mode when the edit is saved', async () => {
    RCInstance.updateMessage.mockResolvedValue({ success: true });

    await saveEdit('hello');

    expect(useMessageStore.getState().editMessage).toEqual({});
    expect(composer().value).toBe('');
    expect(mockDispatchToast).not.toHaveBeenCalled();
  });

  test('does not close another edit started while the first one is saved', async () => {
    let finishSave;
    RCInstance.updateMessage.mockReturnValue(
      new Promise((resolve) => {
        finishSave = resolve;
      })
    );
    const other = { _id: 'message-2', msg: 'other' };

    await saveEdit('hello');
    await act(async () => useMessageStore.setState({ editMessage: other }));
    await act(async () => finishSave({ success: true }));

    expect(useMessageStore.getState().editMessage).toBe(other);
    expect(composer().value).toBe('other');
  });

  test('keeps text typed into the same edit while it is saved', async () => {
    let finishSave;
    RCInstance.updateMessage.mockReturnValue(
      new Promise((resolve) => {
        finishSave = resolve;
      })
    );

    await saveEdit('hello');
    composer().value = 'hello again';
    await act(async () => finishSave({ success: true }));

    expect(useMessageStore.getState().editMessage).toBe(original);
    expect(composer().value).toBe('hello again');
  });
});

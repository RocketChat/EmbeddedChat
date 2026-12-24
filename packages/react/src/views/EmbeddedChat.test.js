/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useMessageStore } from '../store';
import EmbeddedChat from './EmbeddedChat';

let mockAuthListeners;

jest.mock('@embeddedchat/api', () => ({
  EmbeddedChatApi: class {
    auth = {
      onAuthChange: (listener) => mockAuthListeners.add(listener),
      removeAuthListener: (listener) => mockAuthListeners.delete(listener),
    };

    autoLogin = async () => {};

    close = async () => {};
  },
}));
jest.mock('@embeddedchat/ui-kit', () => ({
  parseGeneratedUiConfigurations: () => ({ configurations: [], errors: [] }),
}));
jest.mock('@embeddedchat/ui-elements', () => ({
  Box: ({ children }) => children,
  ToastBarProvider: ({ children }) => children,
  ThemeProvider: ({ children }) => children,
  useComponentOverrides: () => ({ classNames: '', styleOverrides: {} }),
}));
jest.mock('./EmbeddedChat.styles', () => ({
  styles: { embeddedchat: () => null },
}));
jest.mock('./ChatLayout', () => ({ ChatLayout: () => null }));
jest.mock('./ChatHeader', () => ({ ChatHeader: () => null }));
jest.mock('./GlobalStyles', () => () => null);

const parent = { _id: 'parent', rid: 'room-a', msg: 'Thread in room A' };

describe('Leaving a conversation', () => {
  let root;

  const renderRoom = (roomId) =>
    act(async () => root.render(<EmbeddedChat roomId={roomId} />));

  const expectNoConversation = () =>
    expect(useMessageStore.getState()).toMatchObject({
      isThreadOpen: false,
      threadMainMessage: null,
      threadMessages: [],
      editMessage: {},
      quoteMessage: [],
    });

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    mockAuthListeners = new Set();
    root = createRoot(document.createElement('div'));
    await renderRoom('room-a');
    await act(async () => {
      const store = useMessageStore.getState();
      store.openThread(parent);
      store.setThreadMessages([{ _id: 'reply', tmid: 'parent' }]);
      store.setEditMessage(parent);
      store.addQuoteMessage(parent);
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('closes the thread, edit and quotes when the room changes', async () => {
    await renderRoom('room-b');
    expectNoConversation();
  });

  test('closes the thread, edit and quotes when the user signs out', async () => {
    await act(async () =>
      mockAuthListeners.forEach((listener) => listener(null))
    );
    expectNoConversation();
  });

  test('keeps the open thread when the same room renders again', async () => {
    await renderRoom('room-a');
    expect(useMessageStore.getState().threadMainMessage).toBe(parent);
  });
});

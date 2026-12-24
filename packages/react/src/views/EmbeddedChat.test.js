/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useMessageStore, useUserStore } from '../store';
import EmbeddedChat from './EmbeddedChat';

let mockAuthListeners;
let mockConnect;

jest.mock('@embeddedchat/api', () => ({
  EmbeddedChatApi: class {
    auth = {
      onAuthChange: (listener) => mockAuthListeners.add(listener),
      removeAuthListener: (listener) => mockAuthListeners.delete(listener),
    };

    autoLogin = async () => {};

    connect = () => mockConnect();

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

  const logIn = (userId) =>
    act(async () =>
      mockAuthListeners.forEach((listener) =>
        listener({ userId, me: { _id: userId } })
      )
    );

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
    mockConnect = async () => {};
    useUserStore.setState({ userId: '' });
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

  test('closes the thread, edit and quotes as soon as another user signs in', async () => {
    useUserStore.setState({ userId: 'user-a' });
    mockConnect = () => new Promise(() => {});
    await logIn('user-b');
    expectNoConversation();
    expect(useUserStore.getState().userId).toBe('user-b');
  });

  test.each([
    ['the session of the same user is refreshed', 'user-a'],
    ['an anonymous user signs in', ''],
  ])('keeps the open thread when %s', async (_, userId) => {
    useUserStore.setState({ userId });
    await logIn('user-a');
    expect(useMessageStore.getState()).toMatchObject({
      isThreadOpen: true,
      threadMainMessage: parent,
      editMessage: parent,
      quoteMessage: [parent],
    });
  });

  test('keeps the open thread when the same room renders again', async () => {
    await renderRoom('room-a');
    expect(useMessageStore.getState().threadMainMessage).toBe(parent);
  });
});

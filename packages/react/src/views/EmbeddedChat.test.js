/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useAiStore, useUserStore } from '../store';
import EmbeddedChat from './EmbeddedChat';

jest.mock('./ChatLayout', () => ({ ChatLayout: () => null }));
jest.mock('./ChatHeader', () => ({ ChatHeader: () => null }));
jest.mock('./GlobalStyles', () => () => null);
jest.mock('@embeddedchat/api', () => ({
  EmbeddedChatApi: class {
    auth = { onAuthChange: () => {}, removeAuthListener: () => {} };

    autoLogin = async () => {};

    close = async () => {};
  },
}));

describe('EmbeddedChat catch-ups', () => {
  const auth = { flow: 'PASSWORD' };
  let root;

  const renderChat = (props) =>
    act(async () =>
      root.render(<EmbeddedChat auth={auth} roomId="room-a" {...props} />)
    );

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    root = createRoot(document.createElement('div'));
    useUserStore.setState({ isUserAuthenticated: true, userId: 'user-1' });
    await renderChat();
    act(() => {
      useAiStore.getState().addCatchUp({ text: 'channel summary' });
      useAiStore
        .getState()
        .addCatchUp({ text: 'thread', threadId: 'thread-1' });
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  const expectCatchUps = (count) => {
    expect(useAiStore.getState().channelCatchUps).toHaveLength(count);
    expect(useAiStore.getState().threadCatchUps).toHaveLength(count);
  };

  test('keeps catch-ups while the user and room stay the same', async () => {
    await renderChat({ dark: true });
    expectCatchUps(1);
  });

  test('clears catch-ups on logout', async () => {
    await act(async () =>
      useUserStore.setState({ isUserAuthenticated: false })
    );
    expectCatchUps(0);
  });

  test('clears catch-ups when another user takes over the session', async () => {
    await act(async () => useUserStore.setState({ userId: 'user-2' }));
    expectCatchUps(0);
  });

  test('clears catch-ups when the room changes', async () => {
    await renderChat({ roomId: 'room-b' });
    expectCatchUps(0);
  });
});

/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { usePinnedMessageStore, useStarredMessageStore } from '../store';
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

test('clears pinned and starred messages when the room changes', async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const auth = { flow: 'PASSWORD' };
  const root = createRoot(document.createElement('div'));
  const renderRoom = (roomId) =>
    act(async () => root.render(<EmbeddedChat auth={auth} roomId={roomId} />));

  await renderRoom('room-a');
  act(() => {
    usePinnedMessageStore.setState({ pinnedMessages: [{ _id: 'pin-a' }] });
    useStarredMessageStore.setState({ starredMessages: [{ _id: 'star-a' }] });
  });
  await renderRoom('room-b');

  expect(usePinnedMessageStore.getState().pinnedMessages).toEqual([]);
  expect(useStarredMessageStore.getState().starredMessages).toEqual([]);
  await act(async () => root.unmount());
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

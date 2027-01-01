/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../../context/RCInstance';
import { useUserStore } from '../../store';
import TypingUsers from './TypingUsers';

jest.mock('@embeddedchat/ui-elements', () => ({
  Box: ({ children }) => <div>{children}</div>,
  useTheme: () => ({ theme: {} }),
}));

jest.mock('../../store', () => ({
  useUserStore: jest.fn(),
}));

describe('TypingUsers listener lifecycle', () => {
  let root;
  let container;
  let currentUserName;
  let rcInstance;

  const renderTypingUsers = async () => {
    await act(async () => {
      root.render(
        <RCContext.Provider value={{ RCInstance: rcInstance }}>
          <TypingUsers />
        </RCContext.Provider>
      );
    });
  };

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    currentUserName = 'alice';
    rcInstance = {
      addTypingStatusListener: jest.fn(async () => {}),
      removeTypingStatusListener: jest.fn(async () => {}),
    };
    useUserStore.mockImplementation((selector) =>
      selector({ username: currentUserName })
    );
  });

  afterEach(async () => {
    if (root) {
      await act(async () => root.unmount());
    }
    container.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    jest.clearAllMocks();
  });

  test('removes the registered listener on unmount', async () => {
    await renderTypingUsers();
    const listener = rcInstance.addTypingStatusListener.mock.calls[0][0];

    await act(async () => listener(['alice', 'bob']));
    expect(container.textContent).toContain('bob is typing...');
    expect(container.textContent).not.toContain('alice');

    await act(async () => {
      root.unmount();
      root = null;
    });
    expect(rcInstance.removeTypingStatusListener).toHaveBeenCalledWith(
      listener
    );
  });

  test('removes the previous listener when the username changes', async () => {
    await renderTypingUsers();
    const firstListener = rcInstance.addTypingStatusListener.mock.calls[0][0];

    currentUserName = 'bob';
    await renderTypingUsers();
    const secondListener = rcInstance.addTypingStatusListener.mock.calls[1][0];

    expect(rcInstance.removeTypingStatusListener).toHaveBeenCalledWith(
      firstListener
    );
    expect(secondListener).not.toBe(firstListener);
  });
});

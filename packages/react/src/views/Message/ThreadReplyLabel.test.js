/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useMessageStore } from '../../store';
import ThreadReplyLabel from './ThreadReplyLabel';

const parent = { _id: 'parent', ts: '2027-01-01T10:00:00.000Z' };

describe('ThreadReplyLabel', () => {
  let root;
  let button;
  const openThread = jest.fn();

  const renderLabel = async (messages) => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    useMessageStore.getState().setMessages(messages);
    const container = document.createElement('div');
    root = createRoot(container);
    await act(async () =>
      root.render(
        <ThreadReplyLabel
          threadId="parent"
          handleOpenThread={(msg) => () => openThread(msg)}
        />
      )
    );
    button = container.querySelector('button');
  };

  afterEach(async () => {
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    openThread.mockClear();
  });

  it('opens the parent thread when clicked', async () => {
    await renderLabel([parent]);
    act(() => button.click());

    expect(button.textContent).toBe('Replied in thread');
    expect(openThread).toHaveBeenCalledWith(parent);
  });

  it('is disabled while the parent message is not loaded', async () => {
    await renderLabel([]);

    expect(button.disabled).toBe(true);
  });
});

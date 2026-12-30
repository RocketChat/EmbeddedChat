/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../context/RCInstance';
import { useMessageStore } from '../store';
import useThreadMessages from './useThreadMessages';

// Newest first, the order chat.getThreadMessages returns with sort={"ts":-1}.
function makeReplies(total) {
  return Array.from({ length: total }, (_, i) => ({
    _id: `r${total - i}`,
    tmid: 'tmid-1',
  }));
}

function createInstance(total) {
  const replies = makeReplies(total);
  return {
    getThreadMessages: jest.fn(async (tmid, isChannelPrivate, options) => {
      const { count, offset } = options;
      const messages = replies.slice(offset, offset + count);
      return { messages, count: messages.length, offset, total };
    }),
  };
}

describe('useThreadMessages', () => {
  let root;
  let latestHook;

  const Harness = ({ enabled }) => {
    latestHook = useThreadMessages({ enabled, isChannelPrivate: false });
    return null;
  };

  const renderWith = (rcInstance, enabled = true) =>
    act(async () => {
      root.render(
        <RCContext.Provider value={{ RCInstance: rcInstance }}>
          <Harness enabled={enabled} />
        </RCContext.Provider>
      );
    });

  const ids = () => useMessageStore.getState().threadMessages.map((m) => m._id);

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    root = createRoot(document.createElement('div'));
    useMessageStore.setState({
      isThreadOpen: true,
      threadMainMessage: { _id: 'tmid-1' },
      threadMessages: [],
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('shows the newest 50 replies of a 60-reply thread first', async () => {
    const instance = createInstance(60);
    await renderWith(instance);

    await act(async () => latestHook.fetchThreadMessages());

    expect(instance.getThreadMessages).toHaveBeenCalledWith('tmid-1', false, {
      count: 50,
      offset: 0,
    });
    expect(ids()).toHaveLength(50);
    expect(ids()[0]).toBe('r60');
    expect(ids()[49]).toBe('r11');
    expect(latestHook.hasMoreThreadMessages).toBe(true);
  });

  test('loads older replies until the thread is complete', async () => {
    const instance = createInstance(60);
    await renderWith(instance);
    await act(async () => latestHook.fetchThreadMessages());

    let loaded;
    await act(async () => {
      loaded = await latestHook.loadOlderThreadMessages();
    });

    expect(loaded).toBe(true);
    expect(instance.getThreadMessages).toHaveBeenLastCalledWith(
      'tmid-1',
      false,
      { count: 50, offset: 50 }
    );
    expect(ids()).toHaveLength(60);
    expect(ids()[59]).toBe('r1');
    expect(latestHook.hasMoreThreadMessages).toBe(false);

    await act(async () => {
      loaded = await latestHook.loadOlderThreadMessages();
    });
    expect(loaded).toBe(false);
    expect(instance.getThreadMessages).toHaveBeenCalledTimes(2);
  });

  test('does not duplicate replies when a live reply shifted the offset', async () => {
    const instance = createInstance(60);
    await renderWith(instance);
    await act(async () => latestHook.fetchThreadMessages());

    instance.getThreadMessages.mockResolvedValueOnce({
      messages: [{ _id: 'r11' }, { _id: 'r10' }],
      count: 2,
      offset: 50,
      total: 61,
    });
    await act(async () => latestHook.loadOlderThreadMessages());

    expect(ids().filter((id) => id === 'r11')).toHaveLength(1);
    expect(ids()[ids().length - 1]).toBe('r10');
  });

  test('has nothing more to load for a short thread', async () => {
    const instance = createInstance(3);
    await renderWith(instance);

    await act(async () => latestHook.fetchThreadMessages());

    expect(ids()).toEqual(['r3', 'r2', 'r1']);
    expect(latestHook.hasMoreThreadMessages).toBe(false);
  });

  test('keeps the list when the request returns an error', async () => {
    const instance = {
      getThreadMessages: jest.fn(async () => new Error('boom')),
    };
    useMessageStore.setState({ threadMessages: [{ _id: 'live' }] });
    await renderWith(instance);

    await act(async () => latestHook.fetchThreadMessages());

    expect(ids()).toEqual(['live']);
  });

  test('ignores a page that arrives after another thread was opened', async () => {
    let resolveFirst;
    const instance = {
      getThreadMessages: jest
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveFirst = resolve;
            })
        )
        .mockResolvedValueOnce({
          messages: [{ _id: 'b1', tmid: 'tmid-2' }],
          count: 1,
          offset: 0,
          total: 1,
        }),
    };
    await renderWith(instance);
    let pending;
    await act(async () => {
      pending = latestHook.fetchThreadMessages();
    });

    await act(async () => {
      useMessageStore.setState({
        threadMainMessage: { _id: 'tmid-2' },
        threadMessages: [],
      });
    });
    await act(async () => latestHook.fetchThreadMessages());
    await act(async () => {
      resolveFirst({
        messages: [{ _id: 'a1', tmid: 'tmid-1' }],
        count: 1,
        offset: 0,
        total: 1,
      });
      await pending;
    });

    expect(ids()).toEqual(['b1']);
  });

  test('does not fetch when disabled', async () => {
    const instance = createInstance(3);
    await renderWith(instance, false);

    await act(async () => latestHook.fetchThreadMessages());

    expect(instance.getThreadMessages).not.toHaveBeenCalled();
  });
});

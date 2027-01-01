/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../context/RCInstance';
import {
  useChannelStore,
  useMessageStore,
  useSidebarStore,
  useUserStore,
} from '../store';
import { useJumpToMessage } from './useJumpToMessage';

const mockToastDispatch = jest.fn();

jest.mock('@embeddedchat/ui-elements', () => ({
  alpha: (c) => c,
  useTheme: () => ({
    theme: {
      colors: {
        warning: '#f59e0b',
        warningForeground: '#fef3c7',
      },
    },
    mode: 'light',
  }),
  useToastBarDispatch: () => mockToastDispatch,
}));

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function Harness({ rcInstance, anonymousMode = false, onReady }) {
  const { jumpToMessage } = useJumpToMessage();
  onReady(jumpToMessage);
  return null;
}

describe('useJumpToMessage', () => {
  let container;
  let root;
  let jumpFn;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    jest.useFakeTimers();
    mockToastDispatch.mockClear();

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    useMessageStore.setState({
      messages: [],
      isMessageLoaded: true,
      messagesOffset: 0,
      isViewingOlderHistory: false,
      highlightedMessageId: null,
      isThreadOpen: false,
      threadMainMessage: null,
    });
    useChannelStore.setState({ isChannelPrivate: false });
    useSidebarStore.setState({ showSidebar: true });
    useUserStore.setState({ isUserAuthenticated: true });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const mountHarness = (
    rcInstance,
    anonymousMode = false,
    enableThreads = true
  ) => {
    act(() => {
      root.render(
        <RCContext.Provider
          value={{
            RCInstance: rcInstance,
            ECOptions: { anonymousMode, enableThreads },
          }}
        >
          <Harness
            rcInstance={rcInstance}
            anonymousMode={anonymousMode}
            onReady={(fn) => {
              jumpFn = fn;
            }}
          />
        </RCContext.Provider>
      );
    });
  };

  const addMessageDomNode = (msgId) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'ec-message';
    wrapper.scrollIntoView = jest.fn();
    const body = document.createElement('div');
    body.id = `ec-message-body-${msgId}`;
    wrapper.appendChild(body);
    document.body.appendChild(wrapper);
    return wrapper;
  };

  it('scrolls and highlights immediately when target message is already in DOM', async () => {
    const rcInstance = { getSurroundingMessages: jest.fn() };
    const domNode = addMessageDomNode('msg-loaded');
    mountHarness(rcInstance);

    let result;
    await act(async () => {
      result = await jumpFn({
        title_link: '/channel/general?msg=msg-loaded',
      });
    });

    act(() => {
      jest.advanceTimersByTime(20);
    });

    expect(result).toBe(true);
    expect(rcInstance.getSurroundingMessages).not.toHaveBeenCalled();
    expect(domNode.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'auto',
      block: 'center',
    });
    expect(useMessageStore.getState().highlightedMessageId).toBe('msg-loaded');

    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(useMessageStore.getState().highlightedMessageId).toBeNull();
  });

  it('fetches surrounding messages for unloaded target, sorts newest-first, marks older history, and highlights', async () => {
    const rcInstance = {
      getSurroundingMessages: jest.fn(async () => ({
        success: true,
        messages: [
          { _id: 'older-1', ts: '2026-01-01T10:00:00.000Z', msg: 'first' },
          { _id: 'target-old', ts: '2026-01-01T10:05:00.000Z', msg: 'target' },
          { _id: 'newer-1', ts: '2026-01-01T10:10:00.000Z', msg: 'last' },
        ],
      })),
    };
    mountHarness(rcInstance);

    let jumpPromise;
    await act(async () => {
      jumpPromise = jumpFn({ _id: 'target-old' });
    });
    const ok = await jumpPromise;

    expect(ok).toBe(true);
    expect(rcInstance.getSurroundingMessages).toHaveBeenCalledWith(
      'target-old',
      false,
      false
    );

    const state = useMessageStore.getState();
    expect(state.isViewingOlderHistory).toBe(true);
    expect(state.highlightedMessageId).toBe('target-old');
    expect(state.messages.map((m) => m._id)).toEqual([
      'newer-1',
      'target-old',
      'older-1',
    ]);
    expect(state.messagesOffset).toBe(3);

    // Unmount caller immediately (simulating source quote message unmounting) and verify highlight still clears after 2s
    act(() => {
      root.unmount();
    });
    expect(useMessageStore.getState().highlightedMessageId).toBe('target-old');

    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(useMessageStore.getState().highlightedMessageId).toBeNull();
  });

  it('shows an error toast instead of crashing when target message is missing or deleted', async () => {
    const rcInstance = {
      getSurroundingMessages: jest.fn(async () => ({
        success: false,
        messages: [],
      })),
    };
    mountHarness(rcInstance);

    let ok;
    await act(async () => {
      ok = await jumpFn({ _id: 'deleted-msg' });
    });

    expect(ok).toBe(false);
    expect(mockToastDispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
    expect(useMessageStore.getState().isViewingOlderHistory).toBe(false);
  });

  it('ignores stale jump response when a newer jump is triggered concurrently', async () => {
    const first = deferred();
    const second = deferred();
    const rcInstance = {
      getSurroundingMessages: jest
        .fn()
        .mockImplementationOnce(() => first.promise)
        .mockImplementationOnce(() => second.promise),
    };
    mountHarness(rcInstance);

    let p1;
    let p2;
    await act(async () => {
      p1 = jumpFn({ _id: 'first-target' });
      p2 = jumpFn({ _id: 'second-target' });
    });

    await act(async () => {
      second.resolve({
        success: true,
        messages: [
          { _id: 'second-target', ts: '2026-01-02T00:00:00.000Z', msg: '2' },
        ],
      });
    });
    expect(await p2).toBe(true);

    await act(async () => {
      first.resolve({
        success: true,
        messages: [
          { _id: 'first-target', ts: '2026-01-01T00:00:00.000Z', msg: '1' },
        ],
      });
    });
    expect(await p1).toBe(false);
    expect(useMessageStore.getState().messages.map((m) => m._id)).toEqual([
      'second-target',
    ]);
  });

  it('works under React.StrictMode double-mount when target message is unloaded', async () => {
    const rcInstance = {
      getSurroundingMessages: jest.fn(async () => ({
        success: true,
        messages: [
          { _id: 'strict-old', ts: '2026-01-01T00:00:00.000Z', msg: 'old' },
        ],
      })),
    };

    act(() => {
      root.render(
        <React.StrictMode>
          <RCContext.Provider
            value={{
              RCInstance: rcInstance,
              ECOptions: { anonymousMode: true },
            }}
          >
            <Harness
              rcInstance={rcInstance}
              anonymousMode
              onReady={(fn) => {
                jumpFn = fn;
              }}
            />
          </RCContext.Provider>
        </React.StrictMode>
      );
    });

    let ok;
    await act(async () => {
      ok = await jumpFn({ _id: 'strict-old' });
    });

    expect(ok).toBe(true);
    expect(useMessageStore.getState().messages.map((m) => m._id)).toEqual([
      'strict-old',
    ]);
  });

  it('opens parent thread and highlights reply when jumping to a thread reply (loaded and unloaded parent)', async () => {
    const loadedParent = {
      _id: 'parent-loaded',
      ts: '2026-01-05T00:00:00.000Z',
      msg: 'Parent',
    };
    const unloadedParent = {
      _id: 'parent-unloaded',
      ts: '2026-01-01T00:00:00.000Z',
      msg: 'Old Parent',
    };
    const getSurroundingMessages = jest.fn(async (id) =>
      id === 'parent-unloaded'
        ? { success: true, messages: [unloadedParent] }
        : { success: false, messages: [] }
    );

    useMessageStore.setState({
      messages: [loadedParent],
      isThreadOpen: false,
      threadMainMessage: null,
      highlightedMessageId: null,
    });

    mountHarness({ getSurroundingMessages });

    let ok;
    await act(async () => {
      ok = await jumpFn({ _id: 'reply-1', tmid: 'parent-loaded' });
    });
    expect(ok).toBe(true);
    expect(useMessageStore.getState().isThreadOpen).toBe(true);
    expect(useMessageStore.getState().threadMainMessage._id).toBe(
      'parent-loaded'
    );
    expect(useMessageStore.getState().highlightedMessageId).toBe('reply-1');

    await act(async () => {
      ok = await jumpFn({ _id: 'reply-2', tmid: 'parent-unloaded' });
    });
    expect(ok).toBe(true);
    expect(getSurroundingMessages).toHaveBeenCalledWith(
      'parent-unloaded',
      false,
      false
    );
    expect(useMessageStore.getState().threadMainMessage._id).toBe(
      'parent-unloaded'
    );
    expect(useMessageStore.getState().isViewingOlderHistory).toBe(true);
    expect(useMessageStore.getState().highlightedMessageId).toBe('reply-2');
  });

  it('preserves threadMessages when jumping to a reply in the already-open thread and falls back to parent when threads are disabled', async () => {
    const parent = {
      _id: 'parent-1',
      ts: '2026-01-05T00:00:00.000Z',
      msg: 'Parent',
    };
    const reply = {
      _id: 'reply-1',
      tmid: 'parent-1',
      ts: '2026-01-05T00:01:00.000Z',
      msg: 'Reply',
    };
    useMessageStore.setState({
      messages: [parent],
      isThreadOpen: true,
      threadMainMessage: parent,
      threadMessages: [reply],
      highlightedMessageId: null,
    });

    mountHarness({}, false, true);
    let ok;
    await act(async () => {
      ok = await jumpFn(reply);
    });
    expect(ok).toBe(true);
    expect(useMessageStore.getState().threadMessages).toEqual([reply]);
    expect(useMessageStore.getState().highlightedMessageId).toBe('reply-1');

    mountHarness({}, false, false);
    await act(async () => {
      ok = await jumpFn(reply);
    });
    expect(ok).toBe(true);
    expect(useMessageStore.getState().isThreadOpen).toBe(false);
    expect(useMessageStore.getState().highlightedMessageId).toBe('parent-1');
  });

  it('increments highlightSeq on repeat jump to same message and clears on triggerHighlight(null)', async () => {
    useMessageStore.setState({
      messages: [{ _id: 'm1', ts: '2026-01-05T00:00:00.000Z', msg: 'Hi' }],
      highlightedMessageId: null,
      highlightSeq: 0,
    });
    mountHarness();

    await act(async () => {
      await jumpFn({ _id: 'm1' });
    });
    const seq1 = useMessageStore.getState().highlightSeq;
    expect(useMessageStore.getState().highlightedMessageId).toBe('m1');

    await act(async () => {
      await jumpFn({ _id: 'm1' });
    });
    expect(useMessageStore.getState().highlightSeq).toBe(seq1 + 1);

    act(() => {
      useMessageStore.getState().triggerHighlight(null);
    });
    expect(useMessageStore.getState().highlightedMessageId).toBeNull();
  });

  it('keeps thread jump highlight active until scheduleHighlightClear is triggered after render', async () => {
    const parent = {
      _id: 'parent-slow',
      ts: '2026-01-05T00:00:00.000Z',
      msg: 'Parent',
    };
    useMessageStore.setState({
      messages: [parent],
      isThreadOpen: false,
      threadMainMessage: null,
      highlightedMessageId: null,
    });
    mountHarness({}, false, true);

    await act(async () => {
      await jumpFn({ _id: 'reply-slow', tmid: 'parent-slow' });
    });
    expect(useMessageStore.getState().highlightedMessageId).toBe('reply-slow');

    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(useMessageStore.getState().highlightedMessageId).toBe('reply-slow');

    act(() => {
      useMessageStore.getState().scheduleHighlightClear('reply-slow', 2000);
    });
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(useMessageStore.getState().highlightedMessageId).toBeNull();
  });

  it('clears thread jump highlight via safety timeout if scheduleHighlightClear is never called', async () => {
    const parent = {
      _id: 'parent-missing-reply',
      ts: '2026-01-05T00:00:00.000Z',
      msg: 'Parent',
    };
    useMessageStore.setState({
      messages: [parent],
      isThreadOpen: false,
      threadMainMessage: null,
      highlightedMessageId: null,
    });
    mountHarness({}, false, true);

    await act(async () => {
      await jumpFn({ _id: 'reply-deleted', tmid: 'parent-missing-reply' });
    });
    expect(useMessageStore.getState().highlightedMessageId).toBe(
      'reply-deleted'
    );

    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(useMessageStore.getState().highlightedMessageId).toBeNull();
  });

  it('ignores surrounding-messages response if roomId changes mid-flight', async () => {
    const pending = deferred();
    const rcInstance = {
      rid: 'ROOM_A',
      getSurroundingMessages: jest.fn(() => pending.promise),
    };
    useMessageStore.setState({
      messages: [
        { _id: 'current-a', ts: '2026-01-05T00:00:00.000Z', msg: 'A' },
      ],
      isViewingOlderHistory: false,
    });
    mountHarness(rcInstance);

    let promise;
    await act(async () => {
      promise = jumpFn({ _id: 'old-a' });
    });

    rcInstance.rid = 'ROOM_B';
    await act(async () => {
      pending.resolve({
        success: true,
        messages: [
          { _id: 'old-a', ts: '2026-01-01T00:00:00.000Z', msg: 'Old' },
        ],
      });
    });

    expect(await promise).toBe(false);
    expect(useMessageStore.getState().messages.map((m) => m._id)).toEqual([
      'current-a',
    ]);
    expect(useMessageStore.getState().isViewingOlderHistory).toBe(false);
  });
});

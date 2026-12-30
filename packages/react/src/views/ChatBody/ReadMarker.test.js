/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../../context/RCInstance';
import { useMessageStore, useUserStore } from '../../store';
import ReadMarker from './ReadMarker';

const message = (id, minute, extra = {}) => ({
  _id: id,
  rid: 'room-a',
  ts: new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString(),
  ...extra,
});

const createInstance = (rid = 'room-a') => ({
  rid,
  markRoomAsRead: jest.fn(async () => ({ success: true })),
});

describe('ReadMarker', () => {
  let root;
  let observers;
  let visibility;

  const render = (RCInstance) =>
    act(async () => {
      root.render(
        <RCContext.Provider value={{ RCInstance }}>
          <ReadMarker />
        </RCContext.Provider>
      );
    });

  const setMessages = (messages) =>
    act(async () => useMessageStore.setState({ messages }));

  // What the browser does: report the marker position to active observers.
  const scroll = (isIntersecting) =>
    act(async () => {
      observers.forEach((callback) => callback([{ isIntersecting }]));
      jest.advanceTimersByTime(0);
    });

  const setVisibility = (state) =>
    act(async () => {
      visibility = state;
      document.dispatchEvent(new Event('visibilitychange'));
      jest.advanceTimersByTime(0);
    });

  const wait = (ms) =>
    act(async () => {
      jest.advanceTimersByTime(ms);
    });

  beforeEach(() => {
    jest.useFakeTimers('modern');
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    observers = new Set();
    globalThis.IntersectionObserver = class {
      constructor(callback) {
        this.callback = callback;
      }

      observe() {
        observers.add(this.callback);
      }

      disconnect() {
        observers.delete(this.callback);
      }
    };
    visibility = 'visible';
    jest
      .spyOn(document, 'visibilityState', 'get')
      .mockImplementation(() => visibility);
    useUserStore.setState({ isUserAuthenticated: true });
    useMessageStore.setState({ messages: [message('m1', 1)] });
    root = createRoot(document.createElement('div'));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    jest.restoreAllMocks();
    jest.useRealTimers();
    delete globalThis.IntersectionObserver;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('marks the room as read once when the latest message is on screen', async () => {
    const rc = createInstance();
    await render(rc);
    expect(rc.markRoomAsRead).not.toHaveBeenCalled();

    await scroll(true);
    await scroll(false);
    await scroll(true);
    await wait(60000);
    expect(rc.markRoomAsRead).toHaveBeenCalledTimes(1);
  });

  test('waits until the user scrolls to the latest message', async () => {
    const rc = createInstance();
    await render(rc);
    await scroll(false);
    await wait(60000);
    expect(rc.markRoomAsRead).not.toHaveBeenCalled();

    await scroll(true);
    expect(rc.markRoomAsRead).toHaveBeenCalledTimes(1);
  });

  test('waits until the tab is visible', async () => {
    visibility = 'hidden';
    const rc = createInstance();
    await render(rc);
    await scroll(true);
    expect(rc.markRoomAsRead).not.toHaveBeenCalled();

    await setVisibility('visible');
    expect(rc.markRoomAsRead).toHaveBeenCalledTimes(1);
  });

  test('marks a new message as read only if it is on screen', async () => {
    const rc = createInstance();
    await render(rc);
    await scroll(true);
    await wait(6000);

    await setMessages([message('m2', 2), message('m1', 1)]);
    await scroll(false);
    await wait(6000);
    expect(rc.markRoomAsRead).toHaveBeenCalledTimes(1);

    await scroll(true);
    expect(rc.markRoomAsRead).toHaveBeenCalledTimes(2);
  });

  test('groups a burst of messages into one more call', async () => {
    const rc = createInstance();
    await render(rc);
    await scroll(true);

    const messages = [message('m1', 1)];
    for (let i = 2; i <= 20; i += 1) {
      messages.unshift(message(`m${i}`, i));
      // eslint-disable-next-line no-await-in-loop
      await setMessages([...messages]);
      // eslint-disable-next-line no-await-in-loop
      await scroll(true);
    }
    expect(rc.markRoomAsRead).toHaveBeenCalledTimes(1);

    await wait(6000);
    expect(rc.markRoomAsRead).toHaveBeenCalledTimes(2);
  });

  test('remembers a message that was seen just before leaving the tab', async () => {
    const rc = createInstance();
    await render(rc);
    await scroll(true);
    await setMessages([message('m2', 2), message('m1', 1)]);
    await scroll(true);
    await setVisibility('hidden');
    await wait(6000);
    expect(rc.markRoomAsRead).toHaveBeenCalledTimes(2);
  });

  test('keeps a message unread if it arrives after leaving the tab', async () => {
    const rc = createInstance();
    await render(rc);
    await scroll(true);
    await setMessages([message('m2', 2), message('m1', 1)]);
    await scroll(true);
    await setVisibility('hidden');
    await setMessages([message('m3', 3), message('m2', 2), message('m1', 1)]);
    await scroll(true);
    await wait(60000);
    expect(rc.markRoomAsRead).toHaveBeenCalledTimes(1);
  });

  test('ignores edits, deletions, pending messages and thread replies', async () => {
    const rc = createInstance();
    await setMessages([message('m2', 2), message('m1', 1)]);
    await render(rc);
    await scroll(true);
    await wait(6000);

    await setMessages([message('m2', 2, { msg: 'edited' }), message('m1', 1)]);
    await scroll(true);
    await setMessages([
      message('ec_1', 4, { isPending: true }),
      message('t1', 3, { tmid: 'm1' }),
      message('m1', 1),
    ]);
    await scroll(true);
    await wait(60000);
    expect(rc.markRoomAsRead).toHaveBeenCalledTimes(1);
  });

  test('tries again after a failed call', async () => {
    const rc = createInstance();
    rc.markRoomAsRead.mockResolvedValueOnce(new Error('offline'));
    await render(rc);
    await scroll(true);
    await wait(6000);

    await scroll(false);
    await scroll(true);
    expect(rc.markRoomAsRead).toHaveBeenCalledTimes(2);
  });

  test('does not mark a new room using messages of the previous one', async () => {
    const roomA = createInstance('room-a');
    const roomB = createInstance('room-b');
    await setMessages([message('m9', 9)]);
    await render(roomA);
    await scroll(true);
    await wait(6000);

    await render(roomB);
    await scroll(true);
    expect(roomB.markRoomAsRead).not.toHaveBeenCalled();

    // Older than the last message read in room A.
    await setMessages([message('b1', 1, { rid: 'room-b' })]);
    await scroll(true);
    expect(roomB.markRoomAsRead).toHaveBeenCalledTimes(1);
    expect(roomA.markRoomAsRead).toHaveBeenCalledTimes(1);
  });

  test('does nothing when the user is not logged in', async () => {
    useUserStore.setState({ isUserAuthenticated: false });
    const rc = createInstance();
    await render(rc);
    await scroll(true);
    expect(rc.markRoomAsRead).not.toHaveBeenCalled();
  });

  test('renders in browsers without IntersectionObserver', async () => {
    delete globalThis.IntersectionObserver;
    const rc = createInstance();
    await render(rc);
    expect(rc.markRoomAsRead).not.toHaveBeenCalled();
  });
});

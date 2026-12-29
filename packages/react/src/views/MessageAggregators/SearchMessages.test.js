/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useComponentOverrides } from '@embeddedchat/ui-elements';
import { RCInstanceProvider } from '../../context/RCInstance';
import { MessageAggregator } from './common/MessageAggregator';
import SearchMessages from './SearchMessages';

jest.mock('@embeddedchat/ui-elements', () => ({
  useComponentOverrides: jest.fn(),
}));
jest.mock('./common/MessageAggregator', () => ({
  MessageAggregator: jest.fn(),
}));

describe('Search Messages request ordering', () => {
  let root;
  let getSearchMessages;
  let pending;

  const props = () => MessageAggregator.mock.calls.at(-1)[0];
  const search = (text) =>
    act(async () =>
      props().searchProps.handleInputChange({ target: { value: text } })
    );

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    pending = {};
    getSearchMessages = jest.fn(
      (text) =>
        new Promise((resolve) => {
          pending[text] = resolve;
        })
    );
    useComponentOverrides.mockReturnValue({ variantOverrides: {} });
    MessageAggregator.mockReturnValue(null);
    root = createRoot(document.createElement('div'));
    await act(async () =>
      root.render(
        <RCInstanceProvider value={{ RCInstance: { getSearchMessages } }}>
          <SearchMessages />
        </RCInstanceProvider>
      )
    );
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    jest.useRealTimers();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('sends one request when the result count changes', async () => {
    await search('alpha');
    await act(async () => jest.advanceTimersByTime(500));
    expect(getSearchMessages).toHaveBeenCalledWith('alpha');

    const result = { _id: 'alpha', msg: 'alpha' };
    await act(async () => pending.alpha({ messages: [result] }));
    expect(props().searchFiltered).toEqual([result]);

    await act(async () => jest.advanceTimersByTime(500));
    expect(getSearchMessages).toHaveBeenCalledTimes(1);
  });

  test('keeps beta results when alpha finishes last', async () => {
    const alpha = { _id: 'alpha', msg: 'alpha' };
    const beta = { _id: 'beta', msg: 'beta' };

    await search('alpha');
    await act(async () => jest.advanceTimersByTime(500));
    expect(getSearchMessages).toHaveBeenCalledWith('alpha');

    await search('beta');
    await act(async () => jest.advanceTimersByTime(500));
    expect(getSearchMessages).toHaveBeenCalledWith('beta');

    await act(async () => pending.beta({ messages: [beta] }));
    expect(props().searchFiltered).toEqual([beta]);

    await act(async () => pending.alpha({ messages: [alpha] }));
    expect(props().searchFiltered).toEqual([beta]);
    expect(getSearchMessages).toHaveBeenCalledTimes(2);
  });

  test('ignores an old response as soon as the query changes', async () => {
    await search('alpha');
    await act(async () => jest.advanceTimersByTime(500));

    await search('beta');
    await act(async () => pending.alpha({ messages: [{ _id: 'alpha' }] }));
    expect(props().searchFiltered).toEqual([]);

    await act(async () => jest.advanceTimersByTime(500));
    await act(async () => pending.beta({ messages: [{ _id: 'beta' }] }));
    expect(props().searchFiltered).toEqual([{ _id: 'beta' }]);
  });

  test('clearing the query ignores an in-flight response', async () => {
    await search('alpha');
    await act(async () => jest.advanceTimersByTime(500));

    await search('');
    await act(async () => pending.alpha({ messages: [{ _id: 'alpha' }] }));
    expect(props().searchFiltered).toEqual([]);
  });

  test('resets results to an empty array when search returns an error payload', async () => {
    await search('alpha');
    await act(async () => jest.advanceTimersByTime(500));
    await act(async () => pending.alpha({ messages: [{ _id: 'alpha' }] }));
    expect(props().searchFiltered).toEqual([{ _id: 'alpha' }]);

    await search('broken');
    await act(async () => jest.advanceTimersByTime(500));
    await act(async () => pending.broken(new Error('Network error')));
    expect(props().searchFiltered).toEqual([]);
  });

  test('clears room A results immediately when switching to room B and shows room B results after delayed response', async () => {
    const roomAMsg = { _id: 'a1', msg: 'alpha from A' };
    const roomBMsg = { _id: 'b1', msg: 'alpha from B' };

    await search('alpha');
    await act(async () => jest.advanceTimersByTime(500));
    await act(async () => pending.alpha({ messages: [roomAMsg] }));
    expect(props().searchFiltered).toEqual([roomAMsg]);

    const pendingB = {};
    const getSearchMessagesB = jest.fn(
      (text) =>
        new Promise((resolve) => {
          pendingB[text] = resolve;
        })
    );

    MessageAggregator.mockClear();

    await act(async () =>
      root.render(
        <RCInstanceProvider
          value={{ RCInstance: { getSearchMessages: getSearchMessagesB } }}
        >
          <SearchMessages />
        </RCInstanceProvider>
      )
    );
    expect(
      MessageAggregator.mock.calls.map(
        ([callProps]) => callProps.searchFiltered
      )
    ).toEqual([[]]);
    expect(props().searchFiltered).toEqual([]);

    await act(async () => jest.advanceTimersByTime(500));
    expect(getSearchMessagesB).toHaveBeenCalledWith('alpha');
    expect(props().searchFiltered).toEqual([]);

    await act(async () => pendingB.alpha({ messages: [roomBMsg] }));
    expect(props().searchFiltered).toEqual([roomBMsg]);
  });

  test('ignores a stale in-flight response from room A after switching to room B', async () => {
    const roomAMsg = { _id: 'a1', msg: 'alpha from A' };
    const roomBMsg = { _id: 'b1', msg: 'alpha from B' };

    await search('alpha');
    await act(async () => jest.advanceTimersByTime(500));
    expect(getSearchMessages).toHaveBeenCalledWith('alpha');

    const pendingB = {};
    const getSearchMessagesB = jest.fn(
      (text) =>
        new Promise((resolve) => {
          pendingB[text] = resolve;
        })
    );

    MessageAggregator.mockClear();

    await act(async () =>
      root.render(
        <RCInstanceProvider
          value={{ RCInstance: { getSearchMessages: getSearchMessagesB } }}
        >
          <SearchMessages />
        </RCInstanceProvider>
      )
    );
    expect(
      MessageAggregator.mock.calls.map(
        ([callProps]) => callProps.searchFiltered
      )
    ).toEqual([[]]);
    expect(props().searchFiltered).toEqual([]);

    await act(async () => jest.advanceTimersByTime(500));
    await act(async () => pendingB.alpha({ messages: [roomBMsg] }));
    expect(props().searchFiltered).toEqual([roomBMsg]);

    await act(async () => pending.alpha({ messages: [roomAMsg] }));
    expect(props().searchFiltered).toEqual([roomBMsg]);
  });

  test('ignores a stale room A response arriving during room B debounce', async () => {
    const roomAMsg = { _id: 'a1', msg: 'alpha from A' };
    const roomBMsg = { _id: 'b1', msg: 'alpha from B' };

    await search('alpha');
    await act(async () => jest.advanceTimersByTime(500));
    expect(getSearchMessages).toHaveBeenCalledWith('alpha');

    const pendingB = {};
    const getSearchMessagesB = jest.fn(
      (text) =>
        new Promise((resolve) => {
          pendingB[text] = resolve;
        })
    );

    MessageAggregator.mockClear();

    await act(async () =>
      root.render(
        <RCInstanceProvider
          value={{ RCInstance: { getSearchMessages: getSearchMessagesB } }}
        >
          <SearchMessages />
        </RCInstanceProvider>
      )
    );
    expect(
      MessageAggregator.mock.calls.map(
        ([callProps]) => callProps.searchFiltered
      )
    ).toEqual([[]]);
    expect(props().searchFiltered).toEqual([]);

    await act(async () => pending.alpha({ messages: [roomAMsg] }));
    expect(props().searchFiltered).toEqual([]);

    await act(async () => jest.advanceTimersByTime(500));
    expect(getSearchMessagesB).toHaveBeenCalledWith('alpha');
    expect(props().searchFiltered).toEqual([]);

    await act(async () => pendingB.alpha({ messages: [roomBMsg] }));
    expect(props().searchFiltered).toEqual([roomBMsg]);
  });
});

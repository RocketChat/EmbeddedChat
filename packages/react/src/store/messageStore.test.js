/* eslint-env es2020, jest */
import useMessageStore from './messageStore';

describe('useMessageStore', () => {
  beforeEach(() => {
    useMessageStore.setState({
      messages: [],
      threadMessages: [],
      deletedMessage: {},
      quoteMessage: [],
    });
  });

  test('removeMessage removes a message present in both threadMessages and messages', () => {
    const shared = { _id: 'msg-1', msg: 'broadcast reply', tmid: 'root-1' };
    const otherMain = { _id: 'msg-2', msg: 'other main' };
    const otherThread = { _id: 'msg-3', msg: 'other thread', tmid: 'root-1' };

    useMessageStore.setState({
      messages: [shared, otherMain],
      threadMessages: [shared, otherThread],
    });

    useMessageStore.getState().removeMessage('msg-1');

    const state = useMessageStore.getState();
    expect(state.messages).toEqual([otherMain]);
    expect(state.threadMessages).toEqual([otherThread]);
    expect(state.deletedMessage).toEqual(shared);
  });

  test('replaceMessage replaces a message present in both threadMessages and messages', () => {
    const pending = { _id: 'tmp-1', msg: 'hello' };
    const confirmed = { _id: 'srv-1', msg: 'hello' };

    useMessageStore.setState({
      messages: [pending],
      threadMessages: [pending],
    });

    useMessageStore.getState().replaceMessage('tmp-1', confirmed);

    const state = useMessageStore.getState();
    expect(state.messages).toEqual([confirmed]);
    expect(state.threadMessages).toEqual([confirmed]);
  });

  test('removeQuoteMessage removes matching quote by _id even with a different object reference', () => {
    const original = { _id: 'q-1', msg: 'first' };
    const second = { _id: 'q-2', msg: 'second' };

    useMessageStore.getState().addQuoteMessage(original);
    useMessageStore.getState().addQuoteMessage(second);

    useMessageStore.getState().removeQuoteMessage({ ...original });

    expect(useMessageStore.getState().quoteMessage).toEqual([second]);
  });
});

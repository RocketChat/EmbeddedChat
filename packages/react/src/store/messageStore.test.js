import useMessageStore from './messageStore';

const parent = { _id: 'parent', ts: '2027-01-01T10:00:00.000Z' };
const normalReply = {
  _id: 'normal',
  tmid: 'parent',
  ts: '2027-01-01T10:01:00.000Z',
};
const sharedReply = {
  _id: 'shared',
  tmid: 'parent',
  tshow: true,
  ts: '2027-01-01T10:02:00.000Z',
};

const ids = (key) => useMessageStore.getState()[key].map((m) => m._id);

describe('messageStore thread replies', () => {
  beforeEach(() => {
    useMessageStore.getState().closeThread();
    useMessageStore.getState().setMessages([parent]);
  });

  it('adds only shared replies to the main chat', () => {
    const { upsertMessage } = useMessageStore.getState();
    upsertMessage(normalReply, true);
    upsertMessage(sharedReply, true);

    expect(ids('messages')).toEqual(['shared', 'parent']);
  });

  it('adds a shared reply to the open thread as well', () => {
    const { openThread, upsertMessage } = useMessageStore.getState();
    openThread(parent);
    upsertMessage(normalReply, true);
    upsertMessage(sharedReply, true);

    expect(ids('threadMessages')).toEqual(['shared', 'normal']);
    expect(ids('messages')).toEqual(['shared', 'parent']);
  });

  it('removes a deleted shared reply from both lists', () => {
    const { openThread, upsertMessage, removeMessage } =
      useMessageStore.getState();
    openThread(parent);
    upsertMessage(sharedReply, true);
    removeMessage('shared');

    expect(ids('threadMessages')).toEqual([]);
    expect(ids('messages')).toEqual(['parent']);
  });
});

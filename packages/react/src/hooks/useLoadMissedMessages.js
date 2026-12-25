import { useContext, useEffect } from 'react';
import RCContext from '../context/RCInstance';
import { useChannelStore, useMessageStore, useUserStore } from '../store';

/**
 * Merges a fetched page into the list, newest first. Messages in `liveIds` were
 * edited or deleted while the page was loading, so the list is already newer.
 */
const mergePage = (current, page, liveIds, keepOlder) => {
  if (!page.length) return current;
  const oldest = Math.min(...page.map((m) => new Date(m.ts)));
  const incoming = page.filter((m) => !m._hidden && !liveIds.has(m._id));
  const incomingIds = new Set(incoming.map((m) => m._id));
  const kept = current.filter(
    (m) => !incomingIds.has(m._id) && (keepOlder || new Date(m.ts) >= oldest)
  );
  return [...incoming, ...kept].sort((a, b) => new Date(b.ts) - new Date(a.ts));
};

/**
 * The live feed does not replay messages sent while the connection was down,
 * so fetch them for the room and the open thread once it is back.
 */
const useLoadMissedMessages = (setHasMoreMessages) => {
  const { RCInstance } = useContext(RCContext);
  const isUserAuthenticated = useUserStore(
    (state) => state.isUserAuthenticated
  );

  useEffect(() => {
    if (!isUserAuthenticated) return undefined;
    let requestSequence = 0;
    // What the list held before the gap. Kept until a fetch has closed it.
    let knownIds = null;

    const isRoomPrivate = async () => {
      const { channelInfo } = useChannelStore.getState();
      // The store can still hold the previous room during a room switch.
      if (channelInfo?._id === RCInstance.rid) return channelInfo.t === 'p';
      const res = await RCInstance.channelInfo();
      return res?.success ? res.room.t === 'p' : null;
    };

    const loadMissedMessages = async () => {
      requestSequence += 1;
      const requestId = requestSequence;
      const isStale = () => requestId !== requestSequence;

      const { messages, threadMainMessage } = useMessageStore.getState();
      const { userId } = useUserStore.getState();
      // Own messages are sent over REST, so they can be newer than the gap.
      knownIds =
        knownIds ??
        new Set(messages.filter((m) => m.u?._id !== userId).map((m) => m._id));

      const liveIds = new Set();
      const onMessage = (message) => liveIds.add(message._id);
      const onDelete = (messageId) => liveIds.add(messageId);
      RCInstance.addMessageListener(onMessage);
      RCInstance.addMessageDeleteListener(onDelete);

      try {
        const isPrivate = await isRoomPrivate();
        if (isStale() || isPrivate === null) return;

        const [room, thread] = await Promise.all([
          RCInstance.getMessages(false, undefined, isPrivate),
          threadMainMessage &&
            RCInstance.getThreadMessages(threadMainMessage._id),
        ]);
        if (isStale()) return;

        if (Array.isArray(room?.messages)) {
          // Without a known message in the page, more was missed than it holds.
          // Restart from this page, so the rest loads on scroll without a gap.
          const isContiguous = room.messages.some((m) => knownIds.has(m._id));
          useMessageStore.setState((state) => ({
            messages: mergePage(
              state.messages,
              room.messages,
              liveIds,
              isContiguous
            ),
          }));
          if (!isContiguous) {
            useMessageStore.getState().setMessagesOffset(room.messages.length);
            setHasMoreMessages(true);
          }
          knownIds = null;
        }

        if (
          Array.isArray(thread?.messages) &&
          useMessageStore.getState().threadMainMessage?._id ===
            threadMainMessage._id
        ) {
          useMessageStore.setState((state) => ({
            threadMessages: mergePage(
              state.threadMessages,
              thread.messages,
              liveIds,
              true
            ),
          }));
        }
      } catch (e) {
        console.error(e);
      } finally {
        RCInstance.removeMessageListener(onMessage);
        RCInstance.removeMessageDeleteListener(onDelete);
      }
    };

    RCInstance.addReconnectListener(loadMissedMessages);
    return () => {
      requestSequence += 1;
      RCInstance.removeReconnectListener(loadMissedMessages);
    };
  }, [RCInstance, isUserAuthenticated, setHasMoreMessages]);
};

export default useLoadMissedMessages;

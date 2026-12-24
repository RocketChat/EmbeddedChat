import { useContext, useEffect } from 'react';
import RCContext from '../context/RCInstance';
import { useChannelStore, useMessageStore, useUserStore } from '../store';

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
    let active = true;

    const loadMissedMessages = async () => {
      const { messages, threadMainMessage, upsertMessage } =
        useMessageStore.getState();
      const knownIds = new Set(messages.map((m) => m._id));
      const isPrivate = useChannelStore.getState().channelInfo?.t === 'p';

      const [room, thread] = await Promise.all([
        RCInstance.getMessages(false, undefined, isPrivate),
        threadMainMessage &&
          RCInstance.getThreadMessages(threadMainMessage._id),
      ]);
      if (!active) return;

      const latest = room?.messages?.filter((m) => !m._hidden) ?? [];
      if (latest.some((m) => knownIds.has(m._id))) {
        latest.forEach((m) => upsertMessage(m));
      } else if (latest.length) {
        // More was missed than one page holds. Restart from the latest page, so
        // the rest loads on scroll instead of leaving a gap in the list.
        const { setMessages, setMessagesOffset } = useMessageStore.getState();
        const arrivedMeanwhile = useMessageStore
          .getState()
          .messages.filter((m) => !knownIds.has(m._id));
        setMessages([...arrivedMeanwhile, ...latest]);
        setMessagesOffset(room.messages.length);
        setHasMoreMessages(true);
      }
      thread?.messages?.forEach((m) => upsertMessage(m, true));
    };

    RCInstance.addReconnectListener(loadMissedMessages);
    return () => {
      active = false;
      RCInstance.removeReconnectListener(loadMissedMessages);
    };
  }, [RCInstance, isUserAuthenticated, setHasMoreMessages]);
};

export default useLoadMissedMessages;

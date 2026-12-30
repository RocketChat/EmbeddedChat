import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import RCContext from '../context/RCInstance';
import { useMessageStore } from '../store';

export const THREAD_MESSAGES_PAGE_SIZE = 50;

/**
 * Loads replies of the open thread page by page, newest first.
 * threadMessages in the store stay ordered newest first, so older pages are
 * appended at the end.
 */
const useThreadMessages = ({ enabled = false, isChannelPrivate = false }) => {
  const { RCInstance } = useContext(RCContext);
  const tmid = useMessageStore((state) => state.threadMainMessage?._id);
  const setThreadMessages = useMessageStore((state) => state.setThreadMessages);
  const [hasMoreThreadMessages, setHasMoreThreadMessages] = useState(false);

  const tmidRef = useRef(tmid);
  const offsetRef = useRef(0);
  const loadingRef = useRef(false);

  useEffect(() => {
    tmidRef.current = tmid;
    offsetRef.current = 0;
    setHasMoreThreadMessages(false);
  }, [tmid]);

  const fetchThreadMessages = useCallback(async () => {
    if (!enabled || !tmid) {
      return;
    }
    try {
      const res = await RCInstance.getThreadMessages(tmid, isChannelPrivate, {
        count: THREAD_MESSAGES_PAGE_SIZE,
        offset: 0,
      });
      if (tmidRef.current !== tmid || !Array.isArray(res?.messages)) {
        return;
      }
      setThreadMessages(res.messages);
      offsetRef.current = res.messages.length;
      setHasMoreThreadMessages(offsetRef.current < (res.total ?? 0));
    } catch (e) {
      console.error(e);
    }
  }, [enabled, tmid, RCInstance, isChannelPrivate, setThreadMessages]);

  const loadOlderThreadMessages = useCallback(async () => {
    if (!enabled || !tmid || !hasMoreThreadMessages || loadingRef.current) {
      return false;
    }
    loadingRef.current = true;
    try {
      const offset = offsetRef.current;
      const res = await RCInstance.getThreadMessages(tmid, isChannelPrivate, {
        count: THREAD_MESSAGES_PAGE_SIZE,
        offset,
      });
      if (tmidRef.current !== tmid) {
        return false;
      }
      const older = Array.isArray(res?.messages) ? res.messages : [];
      if (!older.length) {
        setHasMoreThreadMessages(false);
        return false;
      }
      // Live replies shift server offsets, so skip anything already shown.
      const current = useMessageStore.getState().threadMessages;
      const known = new Set(current.map((m) => m._id));
      setThreadMessages([
        ...current,
        ...older.filter((m) => !known.has(m._id)),
      ]);
      offsetRef.current = offset + older.length;
      setHasMoreThreadMessages(offsetRef.current < (res.total ?? 0));
      return true;
    } catch (e) {
      console.error(e);
      setHasMoreThreadMessages(false);
      return false;
    } finally {
      loadingRef.current = false;
    }
  }, [
    enabled,
    tmid,
    hasMoreThreadMessages,
    RCInstance,
    isChannelPrivate,
    setThreadMessages,
  ]);

  return {
    fetchThreadMessages,
    loadOlderThreadMessages,
    hasMoreThreadMessages,
  };
};

export default useThreadMessages;

import { useCallback, useContext, useEffect, useRef } from 'react';
import { useToastBarDispatch } from '@embeddedchat/ui-elements';
import RCContext from '../context/RCInstance';
import {
  useChannelStore,
  useMessageStore,
  useSidebarStore,
  useUserStore,
} from '../store';

const HIGHLIGHT_DURATION_MS = 2000;

export const getMessageIdFromLink = (link) => {
  if (!link || typeof link !== 'string') return null;
  try {
    const query = link.includes('?') ? link.split('?')[1] : '';
    const params = new URLSearchParams(query);
    return params.get('msg');
  } catch {
    return null;
  }
};

export const useJumpToMessage = () => {
  const { RCInstance, ECOptions } = useContext(RCContext);
  const dispatchToastMessage = useToastBarDispatch();
  const messages = useMessageStore((state) => state.messages);
  const setMessages = useMessageStore((state) => state.setMessages);
  const setMessagesOffset = useMessageStore((state) => state.setMessagesOffset);
  const setIsViewingOlderHistory = useMessageStore(
    (state) => state.setIsViewingOlderHistory
  );
  const triggerHighlight = useMessageStore((state) => state.triggerHighlight);
  const isThreadOpen = useMessageStore((state) => state.isThreadOpen);
  const threadMainMessage = useMessageStore((state) => state.threadMainMessage);
  const openThread = useMessageStore((state) => state.openThread);
  const closeThread = useMessageStore((state) => state.closeThread);
  const setShowSidebar = useSidebarStore((state) => state.setShowSidebar);
  const isChannelPrivate = useChannelStore((state) => state.isChannelPrivate);
  const isUserAuthenticated = useUserStore(
    (state) => state.isUserAuthenticated
  );

  const jumpRequestIdRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    jumpRequestIdRef.current += 1;
  }, [RCInstance?.rid]);

  const findMessageElement = useCallback((msgId) => {
    const childElement = document.getElementById(`ec-message-body-${msgId}`);
    return childElement ? childElement.closest('.ec-message') : null;
  }, []);

  const jumpToMessage = useCallback(
    async (target) => {
      const msgId =
        typeof target === 'string'
          ? target
          : target?._id ||
            getMessageIdFromLink(target?.title_link || target?.message_link);

      if (!msgId) {
        dispatchToastMessage({
          type: 'error',
          message: 'Invalid message reference.',
        });
        return false;
      }

      jumpRequestIdRef.current += 1;
      const requestId = jumpRequestIdRef.current;
      const targetRoomId = RCInstance?.rid;

      const threadId = typeof target === 'object' ? target?.tmid : null;
      const canOpenThread = Boolean(
        threadId && ECOptions?.enableThreads && isUserAuthenticated
      );
      const effectiveMsgId = threadId && !canOpenThread ? threadId : msgId;

      if (canOpenThread) {
        if (isThreadOpen && threadMainMessage?._id === threadId) {
          setShowSidebar(false);
          triggerHighlight(msgId, HIGHLIGHT_DURATION_MS);
          return true;
        }

        let parentMessage = messages.find((m) => m?._id === threadId);
        if (
          !parentMessage &&
          typeof RCInstance?.getSurroundingMessages === 'function'
        ) {
          try {
            const parentRes = await RCInstance.getSurroundingMessages(
              threadId,
              Boolean(ECOptions?.anonymousMode),
              isChannelPrivate
            );
            if (
              !isMountedRef.current ||
              requestId !== jumpRequestIdRef.current ||
              RCInstance?.rid !== targetRoomId
            ) {
              return false;
            }
            const fetched = Array.isArray(parentRes?.messages)
              ? parentRes.messages
              : [];
            parentMessage = fetched.find((m) => m?._id === threadId);
            if (parentMessage) {
              const sorted = [...fetched].sort(
                (a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime()
              );
              setIsViewingOlderHistory(true);
              setMessagesOffset(sorted.length);
              setMessages(sorted);
            }
          } catch (error) {
            console.error('Error loading parent thread message:', error);
            if (
              isMountedRef.current &&
              requestId === jumpRequestIdRef.current
            ) {
              dispatchToastMessage({
                type: 'error',
                message: 'Failed to load parent thread message.',
              });
            }
            return false;
          }
        }

        if (!parentMessage) {
          dispatchToastMessage({
            type: 'error',
            message:
              'Could not load the parent thread message. It may have been deleted or you lack access.',
          });
          return false;
        }

        setShowSidebar(false);
        openThread(parentMessage);
        triggerHighlight(msgId, 10000);
        return true;
      }

      closeThread();
      setShowSidebar(false);

      const existingElement = findMessageElement(effectiveMsgId);
      if (existingElement) {
        triggerHighlight(effectiveMsgId, HIGHLIGHT_DURATION_MS);
        requestAnimationFrame(() => {
          if (existingElement.isConnected) {
            existingElement.scrollIntoView({
              behavior: 'auto',
              block: 'center',
            });
          }
        });
        return true;
      }

      const alreadyLoaded = messages.some((m) => m?._id === effectiveMsgId);
      if (alreadyLoaded) {
        triggerHighlight(effectiveMsgId, HIGHLIGHT_DURATION_MS);
        return true;
      }

      if (typeof RCInstance?.getSurroundingMessages !== 'function') {
        dispatchToastMessage({
          type: 'error',
          message: 'Unable to jump to unloaded message.',
        });
        return false;
      }

      try {
        const res = await RCInstance.getSurroundingMessages(
          effectiveMsgId,
          Boolean(ECOptions?.anonymousMode),
          isChannelPrivate
        );

        if (
          !isMountedRef.current ||
          requestId !== jumpRequestIdRef.current ||
          RCInstance?.rid !== targetRoomId
        ) {
          return false;
        }

        const fetched = Array.isArray(res?.messages) ? res.messages : [];
        const hasTarget = fetched.some((m) => m?._id === effectiveMsgId);
        if (!hasTarget) {
          dispatchToastMessage({
            type: 'error',
            message:
              'Could not load the target message. It may have been deleted or you lack access.',
          });
          return false;
        }

        const sorted = [...fetched].sort(
          (a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime()
        );
        triggerHighlight(effectiveMsgId, HIGHLIGHT_DURATION_MS);
        setIsViewingOlderHistory(true);
        setMessagesOffset(sorted.length);
        setMessages(sorted);
        return true;
      } catch (error) {
        console.error('Error jumping to message:', error);
        if (isMountedRef.current && requestId === jumpRequestIdRef.current) {
          dispatchToastMessage({
            type: 'error',
            message: 'Failed to load surrounding messages.',
          });
        }
        return false;
      }
    },
    [
      ECOptions?.anonymousMode,
      ECOptions?.enableThreads,
      RCInstance,
      closeThread,
      dispatchToastMessage,
      findMessageElement,
      isChannelPrivate,
      isThreadOpen,
      isUserAuthenticated,
      messages,
      openThread,
      setIsViewingOlderHistory,
      setMessages,
      setMessagesOffset,
      setShowSidebar,
      threadMainMessage?._id,
      triggerHighlight,
    ]
  );

  return { jumpToMessage };
};

export default useJumpToMessage;

import React, { useContext, useEffect, useRef } from 'react';
import RCContext from '../../context/RCInstance';
import { useMessageStore, useUserStore } from '../../store';

// Rocket.Chat allows 10 calls per minute to an endpoint by default.
const MIN_CALL_INTERVAL = 6000;

// Overlaps the end of the list without adding height. It is taller than the "New
// messages" button, which pushes the last few pixels of the list out of view.
const markerStyle = {
  flexShrink: 0,
  height: 40,
  marginTop: -40,
  pointerEvents: 'none',
};

/**
 * Sits at the end of the message list and marks the room as read on the server
 * while it is on screen, i.e. while the user can see the latest message.
 */
const ReadMarker = () => {
  const { RCInstance } = useContext(RCContext);
  const isUserAuthenticated = useUserStore(
    (state) => state.isUserAuthenticated
  );
  const latestMessage = useMessageStore((state) =>
    state.messages.find((message) => !message.tmid && !message.isPending)
  );
  // Right after a room change the store can still hold the previous room.
  const latestTs =
    latestMessage?.rid === RCInstance.rid
      ? new Date(latestMessage.ts).getTime()
      : 0;

  const markerRef = useRef(null);
  const readUpToRef = useRef(0);
  const nextCallAtRef = useRef(0);

  useEffect(() => {
    readUpToRef.current = 0;
  }, [RCInstance, isUserAuthenticated]);

  useEffect(() => {
    if (
      !isUserAuthenticated ||
      latestTs <= readUpToRef.current ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return undefined;
    }

    let isOnScreen = false;
    let isStale = false;
    let timer = null;

    const markAsReadIfSeen = () => {
      if (
        timer ||
        !isOnScreen ||
        document.visibilityState !== 'visible' ||
        latestTs <= readUpToRef.current
      ) {
        return;
      }
      // Once seen, the message counts as read even if the user leaves during
      // the wait. A newer message cancels the timer and is checked again.
      timer = setTimeout(async () => {
        nextCallAtRef.current = Date.now() + MIN_CALL_INTERVAL;
        const res = await RCInstance.markRoomAsRead();
        if (res?.success && !isStale) {
          readUpToRef.current = latestTs;
        }
        timer = null;
      }, Math.max(0, nextCallAtRef.current - Date.now()));
    };

    // A new observer always reports once, so every new message is checked
    // against where the list is after it was added.
    const observer = new IntersectionObserver((entries) => {
      isOnScreen = entries[entries.length - 1].isIntersecting;
      markAsReadIfSeen();
    });
    observer.observe(markerRef.current);
    document.addEventListener('visibilitychange', markAsReadIfSeen);

    return () => {
      isStale = true;
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', markAsReadIfSeen);
    };
  }, [RCInstance, isUserAuthenticated, latestTs]);

  return <div ref={markerRef} style={markerStyle} aria-hidden="true" />;
};

export default ReadMarker;

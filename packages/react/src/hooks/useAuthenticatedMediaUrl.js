import { useState, useEffect, useContext, useRef } from 'react';
import RCContext from '../context/RCInstance';

// Per-auth-instance session cache so entries are isolated to both the embed
// instance and the active auth session, and are cleared on logout even if no
// image components are currently mounted.
const authSessionTrackers = new WeakMap();
const MAX_CACHE_SIZE = 100;
const REDIRECT_EXPIRY_BUFFER_MS = 5000;
let globalCacheEpoch = 0;

const getCredentialsFromUser = (user, RCInstance) => {
  const token =
    user?.authToken || user?.data?.authToken || RCInstance?.token || null;
  const userId =
    user?.userId ||
    user?.data?.userId ||
    user?._id ||
    RCInstance?.userId ||
    null;
  return { token, userId };
};

const resetTrackerCache = (tracker) => {
  tracker.entries.clear();
  tracker.sessionId += 1;
};

const syncTrackerEpoch = (tracker) => {
  if (tracker.globalEpoch !== globalCacheEpoch) {
    resetTrackerCache(tracker);
    tracker.globalEpoch = globalCacheEpoch;
  }
};

const syncTrackerCredentials = (tracker, token, userId) => {
  syncTrackerEpoch(tracker);

  if (!token || !userId) {
    if (
      tracker.token !== null ||
      tracker.userId !== null ||
      tracker.entries.size
    ) {
      resetTrackerCache(tracker);
    }
    tracker.token = null;
    tracker.userId = null;
    return;
  }

  if (tracker.token !== token || tracker.userId !== userId) {
    resetTrackerCache(tracker);
    tracker.token = token;
    tracker.userId = userId;
  }
};

const getOrCreateAuthTracker = (auth, RCInstance) => {
  if (!auth || typeof auth !== 'object') {
    return null;
  }

  let tracker = authSessionTrackers.get(auth);
  if (tracker) {
    syncTrackerEpoch(tracker);
    return tracker;
  }

  const initialCreds = getCredentialsFromUser(auth.currentUser, RCInstance);
  tracker = {
    sessionId: 1,
    globalEpoch: globalCacheEpoch,
    token: initialCreds.token,
    userId: initialCreds.userId,
    entries: new Map(),
    listener: null,
  };

  tracker.listener = (user) => {
    const nextCreds = user
      ? getCredentialsFromUser(user, RCInstance)
      : { token: null, userId: null };
    syncTrackerCredentials(tracker, nextCreds.token, nextCreds.userId);
  };

  // Store tracker before registering listener in case onAuthChange fires synchronously.
  authSessionTrackers.set(auth, tracker);

  if (typeof auth.onAuthChange === 'function') {
    auth.onAuthChange(tracker.listener);
  }

  return tracker;
};

const getCacheKey = (tracker, userId, url) =>
  `${tracker.sessionId}:${userId}:${url}`;

const isCachedEntryFresh = (entry) => {
  if (!entry) {
    return false;
  }
  if (entry.kind === 'redirect') {
    return (
      typeof entry.expiresAt === 'number' &&
      Date.now() < entry.expiresAt - REDIRECT_EXPIRY_BUFFER_MS
    );
  }
  return entry.kind === 'blob' && Boolean(entry.blob);
};

const cacheEntry = (tracker, userId, url, entry) => {
  if (!tracker || !userId || !url || !entry) {
    return;
  }
  // Never cache signed redirect URLs without a valid future expiration timestamp.
  if (entry.kind === 'redirect' && !isCachedEntryFresh(entry)) {
    return;
  }
  syncTrackerEpoch(tracker);
  if (tracker.entries.size >= MAX_CACHE_SIZE) {
    const oldestKey = tracker.entries.keys().next().value;
    tracker.entries.delete(oldestKey);
  }
  tracker.entries.set(getCacheKey(tracker, userId, url), entry);
};

export const clearMediaBlobCache = (auth) => {
  if (auth && typeof auth === 'object') {
    const tracker = authSessionTrackers.get(auth);
    if (tracker) {
      resetTrackerCache(tracker);
      tracker.token = null;
      tracker.userId = null;
    }
    return;
  }
  globalCacheEpoch += 1;
};

/**
 * Resolves a media path relative to the host if needed.
 */
export const resolveMediaUrl = (mediaPath, host) => {
  if (!mediaPath || typeof mediaPath !== 'string') {
    return '';
  }

  const isHttpUrl = /^https?:\/\//i.test(mediaPath);
  if (!isHttpUrl && !host) {
    return mediaPath;
  }

  try {
    const targetUrl = isHttpUrl ? new URL(mediaPath) : new URL(mediaPath, host);
    return targetUrl.toString();
  } catch (e) {
    return isHttpUrl ? mediaPath : `${host || ''}${mediaPath}`;
  }
};

/**
 * Checks whether a media URL targets an internal Rocket.Chat /file-upload/ or /ufs/ path.
 */
export const isProtectedFileUpload = (mediaPath, host) => {
  if (!mediaPath || typeof mediaPath !== 'string') {
    return false;
  }

  const isHttpUrl = /^https?:\/\//i.test(mediaPath);
  if (!isHttpUrl && !host) {
    return false;
  }

  try {
    const targetUrl = isHttpUrl ? new URL(mediaPath) : new URL(mediaPath, host);
    const hostUrl = host ? new URL(host) : null;
    const isSameHost = hostUrl
      ? targetUrl.origin === hostUrl.origin
      : !isHttpUrl;

    return (
      isSameHost &&
      (targetUrl.pathname.startsWith('/file-upload/') ||
        targetUrl.pathname.startsWith('/ufs/'))
    );
  } catch (e) {
    return false;
  }
};

/**
 * Fetches a protected Rocket.Chat /file-upload/ asset using auth headers with
 * redirect: 'error' and replyWithRedirectUrl=true.
 *
 * Returns either:
 * - { kind: 'redirect', url, expiresAt } for S3/GCS signed redirects
 * - { kind: 'blob', blob } for direct binary responses (e.g. GridFS / local)
 */
export const fetchProtectedMediaResult = async ({
  url,
  token,
  userId,
  signal,
}) => {
  const requestUrl = new URL(url);
  requestUrl.searchParams.set('replyWithRedirectUrl', 'true');

  const response = await fetch(requestUrl.toString(), {
    method: 'GET',
    headers: {
      'X-Auth-Token': token,
      'X-User-Id': userId,
    },
    redirect: 'error',
    signal,
  });

  if (!response.ok) {
    const error = new Error(
      `Media fetch failed with status ${response.status}`
    );
    error.status = response.status;
    throw error;
  }

  const contentType = response.headers?.get?.('content-type') || '';
  if (contentType.includes('application/json')) {
    const payload = await response.json();
    const redirectUrl = payload?.redirectUrl ?? payload?.url;
    if (redirectUrl === false) {
      // Storage backend (e.g. GridFS or local filesystem) does not use signed
      // redirects; fetch the original URL without replyWithRedirectUrl=true.
      const directUrl = new URL(url);
      directUrl.searchParams.delete('replyWithRedirectUrl');
      const directResponse = await fetch(directUrl.toString(), {
        method: 'GET',
        headers: {
          'X-Auth-Token': token,
          'X-User-Id': userId,
        },
        redirect: 'error',
        signal,
      });

      if (!directResponse.ok) {
        const error = new Error(
          `Media fetch failed with status ${directResponse.status}`
        );
        error.status = directResponse.status;
        throw error;
      }

      return {
        kind: 'blob',
        blob: await directResponse.blob(),
      };
    }

    if (!redirectUrl || typeof redirectUrl !== 'string') {
      throw new Error('Missing redirect URL in media response');
    }

    const parsedRedirect = new URL(redirectUrl);
    if (
      parsedRedirect.protocol !== 'http:' &&
      parsedRedirect.protocol !== 'https:'
    ) {
      throw new Error('Unsupported redirect URL protocol');
    }

    let expiresAt = null;
    if (payload?.expires) {
      const parsedExpiry = Date.parse(payload.expires);
      if (Number.isFinite(parsedExpiry)) {
        if (parsedExpiry <= Date.now()) {
          throw new Error('Signed redirect URL has already expired');
        }
        expiresAt = parsedExpiry;
      }
    }

    return {
      kind: 'redirect',
      url: parsedRedirect.toString(),
      expiresAt,
    };
  }

  return {
    kind: 'blob',
    blob: await response.blob(),
  };
};

/**
 * Fetches a protected media asset as a Blob. For S3/GCS signed redirects, the
 * second request is made without Rocket.Chat authentication headers.
 */
export const fetchProtectedMediaBlob = async ({
  url,
  token,
  userId,
  signal,
}) => {
  const result = await fetchProtectedMediaResult({
    url,
    token,
    userId,
    signal,
  });

  if (result.kind === 'blob') {
    return result.blob;
  }

  const signedResponse = await fetch(result.url, {
    method: 'GET',
    signal,
  });

  if (!signedResponse.ok) {
    const error = new Error(
      `Signed media fetch failed with status ${signedResponse.status}`
    );
    error.status = signedResponse.status;
    throw error;
  }

  return signedResponse.blob();
};

const useAuthenticatedMediaUrl = (mediaPath, host) => {
  const { RCInstance } = useContext(RCContext);
  const effectiveHost = host || RCInstance?.getHost?.() || '';

  const [mediaUrl, setMediaUrl] = useState(() =>
    isProtectedFileUpload(mediaPath, effectiveHost)
      ? ''
      : resolveMediaUrl(mediaPath, effectiveHost)
  );

  const activeBlobUrlRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    let activeController = null;
    let lastSessionKey = null;

    const cleanupActiveBlobUrl = () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }
    };

    if (!mediaPath || typeof mediaPath !== 'string') {
      cleanupActiveBlobUrl();
      setMediaUrl('');
      return undefined;
    }

    const cleanUrl = resolveMediaUrl(mediaPath, effectiveHost);
    const isProtected = isProtectedFileUpload(mediaPath, effectiveHost);

    // External media or non-protected uploads are delivered directly with zero overhead
    if (!isProtected) {
      cleanupActiveBlobUrl();
      setMediaUrl(cleanUrl);
      return undefined;
    }

    const tracker = getOrCreateAuthTracker(RCInstance?.auth, RCInstance);

    const applyMediaResult = (result, signal) => {
      if (!isMounted || signal.aborted) {
        return;
      }
      if (result.kind === 'redirect') {
        // Use signed S3/GCS URL directly in <img> so rendering works even when
        // the storage bucket does not emit Access-Control-Allow-Origin headers.
        cleanupActiveBlobUrl();
        setMediaUrl(result.url);
        return;
      }
      const objectUrl = URL.createObjectURL(result.blob);
      if (isMounted && !signal.aborted) {
        cleanupActiveBlobUrl();
        activeBlobUrlRef.current = objectUrl;
        setMediaUrl(objectUrl);
      } else {
        URL.revokeObjectURL(objectUrl);
      }
    };

    const loadProtectedMedia = async (user) => {
      const { token, userId } = getCredentialsFromUser(user, RCInstance);

      if (tracker) {
        syncTrackerCredentials(tracker, token, userId);
      }

      if (!token || !userId) {
        lastSessionKey = null;
        if (activeController) {
          activeController.abort();
          activeController = null;
        }
        if (isMounted) {
          cleanupActiveBlobUrl();
          setMediaUrl(cleanUrl);
        }
        return;
      }

      const sessionKey = tracker
        ? getCacheKey(tracker, userId, cleanUrl)
        : `${userId}:${cleanUrl}`;

      // Avoid aborting or duplicating a fetch when the auth listener fires
      // with the same active session already loaded/loading.
      if (lastSessionKey === sessionKey) {
        return;
      }

      // Cancel previous in-flight fetch for this hook instance and immediately
      // revoke/clear any previous session's media URL before loading the new session.
      if (activeController) {
        activeController.abort();
      }
      if (isMounted) {
        cleanupActiveBlobUrl();
        setMediaUrl('');
      }
      activeController = new AbortController();
      const { signal } = activeController;
      lastSessionKey = sessionKey;

      // Check session-scoped in-memory cache first (evicting expired signed URLs)
      if (tracker && tracker.entries.has(sessionKey)) {
        const cached = tracker.entries.get(sessionKey);
        if (isCachedEntryFresh(cached)) {
          applyMediaResult(cached, signal);
          return;
        }
        tracker.entries.delete(sessionKey);
      }

      let targetUrl;
      let hostUrl;
      try {
        targetUrl = new URL(cleanUrl);
        hostUrl = effectiveHost ? new URL(effectiveHost) : null;
      } catch (_) {
        if (isMounted && !signal.aborted) {
          cleanupActiveBlobUrl();
          setMediaUrl(cleanUrl);
        }
        return;
      }

      // Strictly ensure target origin matches the configured Rocket.Chat host
      if (!hostUrl || targetUrl.origin !== hostUrl.origin) {
        if (isMounted && !signal.aborted) {
          cleanupActiveBlobUrl();
          setMediaUrl(cleanUrl);
        }
        return;
      }

      try {
        const requestSessionId = tracker ? tracker.sessionId : null;
        const result = await fetchProtectedMediaResult({
          url: cleanUrl,
          token,
          userId,
          signal,
        });

        // Prevent late response from populating cache or setting state after session change or unmount
        if (
          signal.aborted ||
          !isMounted ||
          (tracker && tracker.sessionId !== requestSessionId)
        ) {
          return;
        }

        cacheEntry(tracker, userId, cleanUrl, result);
        applyMediaResult(result, signal);
      } catch (err) {
        if (err.name !== 'AbortError' && isMounted && !signal.aborted) {
          cleanupActiveBlobUrl();
          // Gracefully fallback to cleanUrl on fetch error
          setMediaUrl(cleanUrl);
        }
      }
    };

    const currentUser = RCInstance?.auth?.currentUser;
    if (currentUser) {
      loadProtectedMedia(currentUser);
    } else if (RCInstance?.auth?.getCurrentUser) {
      RCInstance.auth
        .getCurrentUser()
        .then((user) => {
          if (isMounted) {
            loadProtectedMedia(user);
          }
        })
        .catch(() => {
          if (isMounted) {
            cleanupActiveBlobUrl();
            setMediaUrl(cleanUrl);
          }
        });
    } else {
      loadProtectedMedia(null);
    }

    const handleAuthChange = (user) => {
      if (!isMounted) {
        return;
      }
      if (!user) {
        if (tracker) {
          syncTrackerCredentials(tracker, null, null);
        }
        lastSessionKey = null;
        if (activeController) {
          activeController.abort();
          activeController = null;
        }
        cleanupActiveBlobUrl();
        setMediaUrl(cleanUrl);
        return;
      }
      loadProtectedMedia(user);
    };

    if (RCInstance?.auth?.onAuthChange) {
      RCInstance.auth.onAuthChange(handleAuthChange);
    }

    return () => {
      isMounted = false;
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
      cleanupActiveBlobUrl();
      if (RCInstance?.auth?.removeAuthListener) {
        RCInstance.auth.removeAuthListener(handleAuthChange);
      }
    };
  }, [RCInstance, mediaPath, effectiveHost]);

  return mediaUrl;
};

export default useAuthenticatedMediaUrl;

import { useState, useEffect, useContext, useRef } from 'react';
import RCContext from '../context/RCInstance';

// Per-auth-instance session cache so entries are isolated to both the embed
// instance and the active auth session, and are cleared on logout even if no
// image components are currently mounted.
const authSessionTrackers = new WeakMap();
const MAX_CACHE_SIZE = 100;
const REDIRECT_EXPIRY_BUFFER_MS = 5000;

export const getCredentialsFromUser = (user, RCInstance) => {
  if (!user) {
    return { token: null, userId: null };
  }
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

const syncTrackerCredentials = (tracker, token, userId) => {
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
    return tracker;
  }

  const initialCreds = getCredentialsFromUser(auth.currentUser, RCInstance);
  tracker = {
    sessionId: 1,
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
  }
};

const normalizeBasePath = (pathname) => pathname.replace(/\/+$/, '');

/**
 * Resolves a media path relative to the host (preserving any host subpath) if needed.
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
    if (isHttpUrl) {
      return new URL(mediaPath).toString();
    }

    const hostUrl = new URL(host);
    const basePath = normalizeBasePath(hostUrl.pathname);

    if (mediaPath.startsWith('/') && !mediaPath.startsWith('//')) {
      const hasBasePath =
        basePath &&
        (mediaPath === basePath || mediaPath.startsWith(`${basePath}/`));
      const fullPath = hasBasePath ? mediaPath : `${basePath}${mediaPath}`;
      return new URL(fullPath, hostUrl.origin).toString();
    }

    const baseHref = basePath
      ? `${hostUrl.origin}${basePath}/`
      : `${hostUrl.origin}/`;
    return new URL(mediaPath, baseHref).toString();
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
    const resolvedUrl = resolveMediaUrl(mediaPath, host);
    const targetUrl = new URL(resolvedUrl);
    const hostUrl = host ? new URL(host) : null;
    const isSameHost = hostUrl
      ? targetUrl.origin === hostUrl.origin
      : !isHttpUrl;

    if (!isSameHost) {
      return false;
    }

    const basePath = hostUrl ? normalizeBasePath(hostUrl.pathname) : '';
    const relativePathname =
      basePath &&
      (targetUrl.pathname === basePath ||
        targetUrl.pathname.startsWith(`${basePath}/`))
        ? targetUrl.pathname.slice(basePath.length) || '/'
        : targetUrl.pathname;

    return (
      relativePathname.startsWith('/file-upload/') ||
      relativePathname.startsWith('/ufs/')
    );
  } catch (e) {
    return false;
  }
};

const fetchWithAuth = async (targetUrl, { token, userId, signal }) => {
  const response = await fetch(targetUrl, {
    method: 'GET',
    headers: {
      'X-Auth-Token': token,
      'X-User-Id': userId,
    },
    redirect: 'error',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    const error = new Error(
      `Media fetch failed with status ${response.status}`
    );
    error.status = response.status;
    throw error;
  }

  return response;
};

/**
 * Fetches a protected Rocket.Chat /file-upload/ asset using auth headers with
 * redirect: 'error', cache: 'no-store', and replyWithRedirectUrl=true.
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

  const response = await fetchWithAuth(requestUrl.toString(), {
    token,
    userId,
    signal,
  });

  const contentType = response.headers?.get?.('content-type') || '';
  if (contentType.includes('application/json')) {
    const payload = await response.json();
    const redirectUrl = payload?.redirectUrl ?? payload?.url;
    if (redirectUrl === false) {
      // Storage backend (e.g. GridFS or local filesystem) does not use signed
      // redirects; fetch the original URL without replyWithRedirectUrl=true.
      const directUrl = new URL(url);
      directUrl.searchParams.delete('replyWithRedirectUrl');
      const directResponse = await fetchWithAuth(directUrl.toString(), {
        token,
        userId,
        signal,
      });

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

    const clearProtectedMedia = () => {
      if (isMounted) {
        cleanupActiveBlobUrl();
        setMediaUrl('');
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
        clearProtectedMedia();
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

      // Cancel previous in-flight fetch and clear any previous session's media URL
      // immediately before checking cache or starting the new session's request.
      if (activeController) {
        activeController.abort();
      }
      clearProtectedMedia();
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
        clearProtectedMedia();
        return;
      }

      // Strictly ensure target origin matches the configured Rocket.Chat host
      if (!hostUrl || targetUrl.origin !== hostUrl.origin) {
        clearProtectedMedia();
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
        if (err?.name !== 'AbortError' && isMounted && !signal.aborted) {
          lastSessionKey = null;
          if (err?.status === 401 || err?.status === 403) {
            clearProtectedMedia();
          } else {
            // Keep direct URL fallback for network/CORS preflight errors (e.g. when
            // Protect Uploaded Files is disabled and /file-upload lacks CORS headers).
            cleanupActiveBlobUrl();
            setMediaUrl(cleanUrl);
          }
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
          clearProtectedMedia();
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
        clearProtectedMedia();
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

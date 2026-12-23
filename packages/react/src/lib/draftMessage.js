const getDraftKey = (roomId, threadId, userId, host) => {
  const scope = `${host || ''}_${userId || ''}`;
  return threadId
    ? `ec_draft_${scope}_${roomId}_${threadId}`
    : `ec_draft_${scope}_${roomId}`;
};

export function getDraftMessage(roomId, threadId, userId, host) {
  try {
    if (typeof localStorage !== 'undefined' && roomId) {
      return localStorage.getItem(getDraftKey(roomId, threadId, userId, host));
    }
  } catch {
    return null;
  }
  return null;
}

export function saveDraftMessage(roomId, threadId, userId, host, message) {
  try {
    if (typeof localStorage === 'undefined' || !roomId) {
      return;
    }
    if (message && message.trim().length) {
      localStorage.setItem(getDraftKey(roomId, threadId, userId, host), message);
    } else {
      localStorage.removeItem(getDraftKey(roomId, threadId, userId, host));
    }
  } catch {
    // Ignore storage access or quota errors
  }
}

export function deleteDraftMessage(roomId, threadId, userId, host) {
  try {
    if (typeof localStorage !== 'undefined' && roomId) {
      localStorage.removeItem(getDraftKey(roomId, threadId, userId, host));
    }
  } catch {
    // Ignore storage access errors
  }
}

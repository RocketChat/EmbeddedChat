import { create } from 'zustand';
import cloneArray from '../lib/cloneArray';
import { upsertMessage } from '../lib/messageListHelpers';

let highlightClearTimer = null;

const useMessageStore = create((set, get) => ({
  messages: [],
  isMessageLoaded: false,
  threadMessages: [],
  filtered: false,
  editMessage: {},
  deletedMessage: {},
  messagesOffset: 0,
  isViewingOlderHistory: false,
  highlightedMessageId: null,
  highlightSeq: 0,
  quoteMessage: [],
  deleteMessageRoles: {},
  deleteOwnMessageRoles: {},
  forceDeleteMessageRoles: {},
  messageToReport: NaN,
  showReportMessage: false,
  isRecordingMessage: false,
  isThreadOpen: false,
  threadMainMessage: null,
  headerTitle: null,
  setFilter: (filter) => set(() => ({ filtered: filter })),
  setIsViewingOlderHistory: (isViewingOlderHistory) =>
    set(() => ({ isViewingOlderHistory: Boolean(isViewingOlderHistory) })),
  setHighlightedMessageId: (highlightedMessageId) =>
    set(() => ({ highlightedMessageId })),
  scheduleHighlightClear: (messageId, durationMs = 2000) => {
    if (highlightClearTimer) {
      clearTimeout(highlightClearTimer);
      highlightClearTimer = null;
    }
    if (messageId) {
      highlightClearTimer = setTimeout(() => {
        highlightClearTimer = null;
        if (get().highlightedMessageId === messageId) {
          set(() => ({ highlightedMessageId: null }));
        }
      }, durationMs);
    }
  },
  triggerHighlight: (messageId, durationMs = 2000) => {
    if (highlightClearTimer) {
      clearTimeout(highlightClearTimer);
      highlightClearTimer = null;
    }
    set((state) => ({
      highlightedMessageId: messageId,
      highlightSeq: messageId ? state.highlightSeq + 1 : state.highlightSeq,
    }));
    if (messageId && durationMs > 0) {
      highlightClearTimer = setTimeout(() => {
        highlightClearTimer = null;
        if (get().highlightedMessageId === messageId) {
          set(() => ({ highlightedMessageId: null }));
        }
      }, durationMs);
    }
  },
  setMessages: (newMessages, append = false) =>
    set((state) => {
      const allMessages = append
        ? [...state.messages, ...newMessages]
        : newMessages;
      const uniqueMessages = Array.from(
        new Map(allMessages.map((msg) => [msg._id, msg])).values()
      );
      return {
        messages: uniqueMessages,
        isMessageLoaded: true,
      };
    }),
  upsertMessage: (message, enableThreads = false) => {
    if (message.tmid && enableThreads) {
      if (get().threadMainMessage?._id === message.tmid) {
        set((state) => ({
          threadMessages: upsertMessage(state.threadMessages, message),
        }));
      }
    } else if (!get().isViewingOlderHistory) {
      set((state) => ({
        messages: upsertMessage(state.messages, message),
      }));
    }
  },
  removeMessage: (messageId) => {
    const threadMessage = get().threadMessages.find((m) => m._id === messageId);
    const message = get().messages.find((m) => m._id === messageId);
    if (threadMessage) {
      return set((state) => ({
        deletedMessage: threadMessage,
        threadMessages: cloneArray(state.threadMessages).filter(
          (m) => m._id !== messageId
        ),
      }));
    }
    if (message) {
      return set((state) => ({
        deletedMessage: message,
        messages: cloneArray(state.messages).filter((m) => m._id !== messageId),
      }));
    }
  },
  replaceMessage: (oldMessageId, newMessage) => {
    const threadMessage = get().threadMessages.find(
      (m) => m._id === oldMessageId
    );
    const message = get().messages.find((m) => m._id === oldMessageId);
    if (threadMessage) {
      return set((state) => ({
        threadMessages: cloneArray(state.threadMessages).map((m) =>
          m._id === oldMessageId ? newMessage : m
        ),
      }));
    }
    if (message) {
      return set((state) => ({
        messages: cloneArray(state.messages).map((m) =>
          m._id === oldMessageId ? newMessage : m
        ),
      }));
    }
  },
  setEditMessage: (editMessage) => set(() => ({ editMessage })),
  setMessagesOffset: (newOffset) => set(() => ({ messagesOffset: newOffset })),
  editMessagePermissions: {},
  setEditMessagePermissions: (editMessagePermissions) =>
    set((state) => ({ ...state, editMessagePermissions })),
  addQuoteMessage: (quoteMessage) =>
    set((state) => {
      const updatedQuoteMessages = state.quoteMessage.filter(
        (msg) => msg._id !== quoteMessage._id
      );
      return { quoteMessage: [...updatedQuoteMessages, quoteMessage] };
    }),
  removeQuoteMessage: (quoteMessage) =>
    set((state) => ({
      quoteMessage: state.quoteMessage.filter((i) => i !== quoteMessage),
    })),

  clearQuoteMessages: () => set({ quoteMessage: [] }),
  setMessageToReport: (messageId) =>
    set(() => ({ messageToReport: messageId })),
  toggleShowReportMessage: () => {
    set((state) => ({ showReportMessage: !state.showReportMessage }));
  },
  toogleRecordingMessage: () => {
    set((state) => ({
      isRecordingMessage: !state.isRecordingMessage,
    }));
  },
  openThread: (message) => {
    set(() => ({
      isThreadOpen: true,
      threadMainMessage: message,
      threadMessages: [],
    }));
  },
  closeThread: () => {
    set(() => ({
      isThreadOpen: false,
      threadMainMessage: null,
      threadMessages: [],
    }));
  },
  setDeleteMessageRoles: (deleteMessageRoles) =>
    set((state) => ({ ...state, deleteMessageRoles })),
  setDeleteOwnMessageRoles: (deleteOwnMessageRoles) =>
    set((state) => ({ ...state, deleteOwnMessageRoles })),
  setForceDeleteMessageRoles: (forceDeleteMessageRoles) =>
    set((state) => ({ ...state, forceDeleteMessageRoles })),
  setThreadMessages: (messages) => set(() => ({ threadMessages: messages })),
  setHeaderTitle: (title) => set(() => ({ headerTitle: title })),
}));

export default useMessageStore;

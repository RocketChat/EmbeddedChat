import { create } from 'zustand';

const useAttachmentWindowStore = create((set) => ({
  attachmentWindowOpen: false,
  data: null,
  onAttachmentSuccess: null,
  toggle: () =>
    set((state) => ({ attachmentWindowOpen: !state.attachmentWindowOpen })),
  setData: (file) => {
    set({ data: file });
  },
  setOnAttachmentSuccess: (callback) => {
    set({ onAttachmentSuccess: callback });
  },
}));

export default useAttachmentWindowStore;

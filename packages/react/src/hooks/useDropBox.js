import useAttachmentWindowStore from '../store/attachmentwindow';

const useDropBox = () => {
  const attachmentWindowOpen = useAttachmentWindowStore(
    (state) => state.attachmentWindowOpen
  );
  const data = useAttachmentWindowStore((state) => state.data);
  const setData = useAttachmentWindowStore((state) => state.setData);
  const toggle = useAttachmentWindowStore((state) => state.toggle);

  const handleDrag = (e) => {
    e.preventDefault();
  };

  const handleDragDrop = (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file) {
      return;
    }
    e.preventDefault();
    if (!attachmentWindowOpen) {
      toggle();
    }
    setData(file);
  };

  const handlePaste = (file) => {
    if (!file) {
      return;
    }
    if (!attachmentWindowOpen) {
      toggle();
    }
    setData(file);
  };

  return {
    data,
    handleDrag,
    handleDragDrop,
    handlePaste,
  };
};

export default useDropBox;

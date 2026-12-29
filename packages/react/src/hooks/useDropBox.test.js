/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import useAttachmentWindowStore from '../store/attachmentwindow';
import useDropBox from './useDropBox';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function renderUseDropBox() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  let latest;
  const Harness = () => {
    latest = useDropBox();
    return null;
  };

  act(() => {
    root.render(<Harness />);
  });

  return {
    getCurrent: () => latest,
    cleanup: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('useDropBox', () => {
  beforeEach(() => {
    useAttachmentWindowStore.setState({
      attachmentWindowOpen: false,
      data: null,
    });
  });

  test('ignores non-file drop events without opening the attachment preview', () => {
    const { getCurrent, cleanup } = renderUseDropBox();
    const preventDefault = jest.fn();

    try {
      act(() => {
        getCurrent().handleDragDrop({
          preventDefault,
          dataTransfer: { files: [] },
        });
      });

      expect(preventDefault).not.toHaveBeenCalled();
      expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(
        false
      );
      expect(useAttachmentWindowStore.getState().data).toBeNull();
    } finally {
      cleanup();
    }
  });

  test('opens attachment preview on file drop and keeps it open when replacing with another file', () => {
    const { getCurrent, cleanup } = renderUseDropBox();
    const file1 = new File(['hello'], 'a.txt', { type: 'text/plain' });
    const file2 = new File(['world'], 'b.txt', { type: 'text/plain' });
    const preventDefault = jest.fn();

    try {
      act(() => {
        getCurrent().handleDragDrop({
          preventDefault,
          dataTransfer: { files: [file1] },
        });
      });

      expect(preventDefault).toHaveBeenCalledTimes(1);
      expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(
        true
      );
      expect(useAttachmentWindowStore.getState().data).toBe(file1);

      act(() => {
        getCurrent().handleDragDrop({
          preventDefault,
          dataTransfer: { files: [file2] },
        });
      });

      expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(
        true
      );
      expect(useAttachmentWindowStore.getState().data).toBe(file2);
    } finally {
      cleanup();
    }
  });

  test('ignores empty paste and keeps attachment preview open when pasting another file', () => {
    const { getCurrent, cleanup } = renderUseDropBox();
    const file1 = new File(['img1'], '1.png', { type: 'image/png' });
    const file2 = new File(['img2'], '2.png', { type: 'image/png' });

    try {
      act(() => {
        getCurrent().handlePaste(undefined);
      });
      expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(
        false
      );

      act(() => {
        getCurrent().handlePaste(file1);
      });
      expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(
        true
      );
      expect(useAttachmentWindowStore.getState().data).toBe(file1);

      act(() => {
        getCurrent().handlePaste(file2);
      });
      expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(
        true
      );
      expect(useAttachmentWindowStore.getState().data).toBe(file2);
    } finally {
      cleanup();
    }
  });
});

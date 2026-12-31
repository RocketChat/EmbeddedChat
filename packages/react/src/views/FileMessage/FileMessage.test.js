/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Box,
  Menu,
  Modal,
  Button,
  Icon,
  useToastBarDispatch,
  useComponentOverrides,
  useTheme,
} from '@embeddedchat/ui-elements';
import FilePreviewContainer from './FilePreviewContainer';
import FileBodyContainer from '../Message/MessageBodyContainer';
import FilePreviewHeader from './FilePreviewHeader';
import { MessageBody } from '../Message/MessageBody';
import { FileMetrics } from './FileMetrics';
import { useRCContext } from '../../context/RCInstance';
import { useMessageStore } from '../../store';
import FileMessage from './FileMessage';

jest.mock('@embeddedchat/ui-elements', () => ({
  Box: jest.fn(),
  Menu: jest.fn(),
  Modal: Object.assign(jest.fn(), {
    Header: jest.fn(),
    Title: jest.fn(),
    Close: jest.fn(),
    Content: jest.fn(),
    Footer: jest.fn(),
  }),
  Button: jest.fn(),
  Icon: jest.fn(),
  useToastBarDispatch: jest.fn(),
  useComponentOverrides: jest.fn(),
  appendClassNames: (...names) => names.filter(Boolean).join(' '),
  useTheme: jest.fn(),
  lighten: () => '#ffffff',
  darken: () => '#000000',
}));

jest.mock('./FilePreviewContainer', () => jest.fn());
jest.mock('../Message/MessageBodyContainer', () => jest.fn());
jest.mock('./FilePreviewHeader', () => jest.fn());
jest.mock('../Message/MessageBody', () => ({ MessageBody: jest.fn() }));
jest.mock('./FileMetrics', () => ({ FileMetrics: jest.fn() }));
jest.mock('./Files.styles', () => ({ fileDisplayStyles: { message: {} } }));
jest.mock('../../context/RCInstance', () => ({ useRCContext: jest.fn() }));
jest.mock('../../store', () => ({ useMessageStore: jest.fn() }));

describe('FileMessage deletion handling', () => {
  let container;
  let root;
  let dispatchToastMessage;
  let removeMessage;
  let onDeleteFile;
  let deleteMessage;
  let deleteFile;
  let getAllFiles;
  let storeState;

  const fileMessage = {
    _id: 'file-1',
    name: 'report.pdf',
    title: 'report.pdf',
    url: 'https://example.com/file-upload/file-1/report.pdf',
    user: { username: 'alice' },
  };

  const renderFileMessage = (file = fileMessage) =>
    act(async () => {
      root.render(
        <FileMessage fileMessage={file} onDeleteFile={onDeleteFile} />
      );
    });

  const findButton = (label) =>
    Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent === label
    );

  const openDeleteAndConfirm = async () => {
    const deleteMenuBtn = findButton('Delete');
    await act(async () => {
      deleteMenuBtn.click();
    });
    const buttons = Array.from(container.querySelectorAll('button')).filter(
      (btn) => btn.textContent === 'Delete'
    );
    const confirmBtn = buttons.at(-1);
    await act(async () => {
      confirmBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    Box.mockImplementation(({ children }) => <div>{children}</div>);
    Menu.mockImplementation(({ options }) => (
      <div>
        {options.map((opt) => (
          <button key={opt.id} type="button" onClick={opt.action}>
            {opt.label}
          </button>
        ))}
      </div>
    ));
    Modal.mockImplementation(({ children }) => (
      <div data-testid="delete-modal">{children}</div>
    ));
    Modal.Header.mockImplementation(({ children }) => <div>{children}</div>);
    Modal.Title.mockImplementation(({ children }) => <div>{children}</div>);
    Modal.Close.mockImplementation(({ onClick }) => (
      <button type="button" onClick={onClick}>
        Close
      </button>
    ));
    Modal.Content.mockImplementation(({ children }) => <div>{children}</div>);
    Modal.Footer.mockImplementation(({ children }) => <div>{children}</div>);
    Button.mockImplementation(({ children, disabled, onClick }) => (
      <button type="button" disabled={disabled} onClick={onClick}>
        {children}
      </button>
    ));
    Icon.mockReturnValue(null);
    FilePreviewContainer.mockReturnValue(null);
    FileBodyContainer.mockImplementation(({ children }) => (
      <div>{children}</div>
    ));
    FilePreviewHeader.mockReturnValue(null);
    MessageBody.mockImplementation(({ children }) => <div>{children}</div>);
    FileMetrics.mockReturnValue(null);

    dispatchToastMessage = jest.fn();
    removeMessage = jest.fn();
    onDeleteFile = jest.fn();
    deleteMessage = jest.fn(async () => ({ success: true }));
    deleteFile = jest.fn(async () => ({
      success: true,
      message: { _id: 'msg-fallback' },
    }));
    getAllFiles = jest.fn(async () => ({ files: [] }));

    storeState = {
      messages: [{ _id: 'msg-1', file: { _id: 'file-1' } }],
      threadMessages: [],
      removeMessage,
    };

    useToastBarDispatch.mockReturnValue(dispatchToastMessage);
    useComponentOverrides.mockReturnValue({
      classNames: '',
      styleOverrides: {},
    });
    useTheme.mockReturnValue({
      mode: 'light',
      theme: { colors: { background: '#ffffff' } },
    });
    useRCContext.mockReturnValue({
      RCInstance: { deleteMessage, deleteFile, getAllFiles },
    });
    useMessageStore.mockImplementation((selector) => selector(storeState));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('deletes message and notifies onDeleteFile', async () => {
    await renderFileMessage();
    expect(getAllFiles).not.toHaveBeenCalled();

    await openDeleteAndConfirm();

    expect(deleteMessage).toHaveBeenCalledWith('msg-1');
    expect(removeMessage).toHaveBeenCalledWith('msg-1');
    expect(onDeleteFile).toHaveBeenCalledWith(fileMessage);
    expect(dispatchToastMessage).toHaveBeenCalledWith({
      type: 'success',
      message: 'File deleted',
    });
    expect(container.querySelector('[data-testid="delete-modal"]')).toBeNull();
  });

  test('deletes files belonging to loaded threadMessages', async () => {
    storeState = {
      messages: [],
      threadMessages: [{ _id: 'thread-msg-1', files: [{ _id: 'file-1' }] }],
      removeMessage,
    };

    await renderFileMessage();
    await openDeleteAndConfirm();

    expect(deleteMessage).toHaveBeenCalledWith('thread-msg-1');
    expect(removeMessage).toHaveBeenCalledWith('thread-msg-1');
    expect(onDeleteFile).toHaveBeenCalledWith(fileMessage);
  });

  test('falls back to deleteFile when message is missing', async () => {
    storeState = {
      messages: [],
      threadMessages: [],
      removeMessage,
    };

    await renderFileMessage();
    await openDeleteAndConfirm();

    expect(deleteMessage).not.toHaveBeenCalled();
    expect(deleteFile).toHaveBeenCalledWith('file-1');
    expect(removeMessage).toHaveBeenCalledWith('msg-fallback');
    expect(onDeleteFile).toHaveBeenCalledWith(fileMessage);
  });

  test('does not invoke onDeleteFile when deletion fails', async () => {
    deleteMessage.mockResolvedValueOnce({ success: false });

    await renderFileMessage();
    await openDeleteAndConfirm();

    expect(removeMessage).not.toHaveBeenCalled();
    expect(onDeleteFile).not.toHaveBeenCalled();
    expect(dispatchToastMessage).toHaveBeenCalledWith({
      type: 'error',
      message: 'Error in deleting file',
    });
    expect(container.querySelector('[data-testid="delete-modal"]')).toBeNull();
  });

  test('handles rejected deleteMessage without updating gallery', async () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    deleteMessage.mockRejectedValueOnce(new Error('Network error'));

    await renderFileMessage();
    await openDeleteAndConfirm();

    expect(removeMessage).not.toHaveBeenCalled();
    expect(onDeleteFile).not.toHaveBeenCalled();
    expect(dispatchToastMessage).toHaveBeenCalledWith({
      type: 'error',
      message: 'Error in deleting file',
    });
    expect(container.querySelector('[data-testid="delete-modal"]')).toBeNull();
    errSpy.mockRestore();
  });
});

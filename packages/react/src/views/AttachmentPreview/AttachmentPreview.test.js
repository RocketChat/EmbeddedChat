/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, useToastBarDispatch } from '@embeddedchat/ui-elements';
import { RCInstanceProvider } from '../../context/RCInstance';
import useAttachmentWindowStore from '../../store/attachmentwindow';
import DefaultTheme from '../../theme/DefaultTheme';
import AttachmentPreview from './AttachmentPreview';

jest.mock('./CheckPreviewType', () => () => null);
jest.mock('../TypingUsers/TypingUsers', () => () => null);
jest.mock('@embeddedchat/ui-elements', () => {
  const actual = jest.requireActual('@embeddedchat/ui-elements');
  const dispatchToast = jest.fn();
  const overrides = {
    configOverrides: {},
    variantOverrides: {},
    classNames: '',
    styleOverrides: {},
  };
  return {
    ...actual,
    useToastBarDispatch: () => dispatchToast,
    useComponentOverrides: () => overrides,
  };
});

describe('AttachmentPreview', () => {
  let container;
  let root;
  const file = { name: 'report.pdf', type: 'application/pdf' };

  const renderPreview = (sendAttachment) =>
    act(async () => {
      root.render(
        <ThemeProvider theme={DefaultTheme}>
          <RCInstanceProvider
            value={{ RCInstance: { sendAttachment }, ECOptions: {} }}
          >
            <AttachmentPreview />
          </RCInstanceProvider>
        </ThemeProvider>
      );
    });

  const clickSend = () =>
    act(async () => {
      [...document.querySelectorAll('button')]
        .find((button) => button.textContent === 'Send')
        .click();
    });

  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    useAttachmentWindowStore.setState({
      attachmentWindowOpen: true,
      data: file,
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('closes the preview after a successful upload', async () => {
    const sendAttachment = jest.fn(async () => ({ success: true }));
    await renderPreview(sendAttachment);

    await clickSend();

    expect(sendAttachment).toHaveBeenCalledWith(
      file,
      'report.pdf',
      '',
      undefined
    );
    expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(
      false
    );
    expect(useAttachmentWindowStore.getState().data).toBeNull();
    expect(useToastBarDispatch()).not.toHaveBeenCalled();
  });

  test('keeps the preview open and shows the server error when the upload fails', async () => {
    const sendAttachment = jest.fn(async () => ({
      success: false,
      error: 'File size exceeds allowed size of 100 kB',
    }));
    await renderPreview(sendAttachment);

    await clickSend();

    expect(useToastBarDispatch()).toHaveBeenCalledWith({
      type: 'error',
      message: 'File size exceeds allowed size of 100 kB',
    });
    expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(true);
    expect(useAttachmentWindowStore.getState().data).toBe(file);
  });

  test('keeps the preview open when the upload returns no result', async () => {
    const sendAttachment = jest.fn(async () => undefined);
    await renderPreview(sendAttachment);

    await clickSend();

    expect(useToastBarDispatch()).toHaveBeenCalledWith({
      type: 'error',
      message: 'Could not upload the file. Please try again.',
    });
    expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(true);
    expect(useAttachmentWindowStore.getState().data).toBe(file);
  });
});

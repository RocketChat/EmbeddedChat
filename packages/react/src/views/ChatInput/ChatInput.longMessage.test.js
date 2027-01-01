/** @jest-environment jsdom */
/* eslint-env es2020, jest */
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@embeddedchat/ui-elements';
import DefaultTheme from '../../theme/DefaultTheme';
import {
  useChannelStore,
  useMemberStore,
  useMessageStore,
  useUserStore,
} from '../../store';
import useSettingsStore from '../../store/settingsStore';
import useAttachmentWindowStore from '../../store/attachmentwindow';
import { getDraftMessage, saveDraftMessage } from '../../lib/draftMessage';
import ChatInput from './ChatInput';
import AttachmentPreview from '../AttachmentPreview/AttachmentPreview';
import RCContext from '../../context/RCInstance';

const mockSendAttachment = jest.fn();
const mockRCInstance = {
  getHost: () => 'https://rc.example.com',
  rid: 'GENERAL',
  getCommandsList: jest.fn(() => Promise.resolve({ commands: [] })),
  getChannelMembers: jest.fn(() => Promise.resolve({ members: [] })),
  sendTypingStatus: jest.fn(() => Promise.resolve()),
  sendAttachment: mockSendAttachment,
  channelInfo: jest.fn(() => Promise.resolve({ room: { name: 'general' } })),
};
const mockECOptions = {
  roomId: 'GENERAL',
  enableThreads: false,
};

jest.mock('../../context/RCInstance', () => {
  const ReactActual = require('react');
  const ctx = ReactActual.createContext({});
  return {
    __esModule: true,
    default: ctx,
    useRCContext: () => ReactActual.useContext(ctx),
  };
});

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

jest.mock('./ChatInputFormattingToolbar', () => () => null);
jest.mock('../Mentions/MembersList', () => () => null);
jest.mock('../TypingUsers', () => ({ TypingUsers: () => null }));
jest.mock('../TypingUsers/TypingUsers', () => () => null);
jest.mock('../CommandList', () => ({ CommandsList: () => null }));
jest.mock('../EmojiList', () => ({ EmojiList: () => null }));
jest.mock('../ChannelState/ChannelState', () => () => null);
jest.mock('../QuoteMessage/QuoteMessage', () => () => null);
jest.mock('../AIComposerToolbar', () => () => null);
jest.mock('../AttachmentPreview/CheckPreviewType', () => () => null);
jest.mock('../../hooks/useAIComposer', () => () => ({
  isActive: false,
  dismissActions: jest.fn(),
  handleKeyDown: jest.fn(() => false),
}));

const TestHarness = () => {
  const attachmentWindowOpen = useAttachmentWindowStore(
    (state) => state.attachmentWindowOpen
  );
  return (
    <RCContext.Provider
      value={{ RCInstance: mockRCInstance, ECOptions: mockECOptions }}
    >
      <ThemeProvider theme={DefaultTheme}>
        <ChatInput scrollToBottom={jest.fn()} />
        {attachmentWindowOpen && <AttachmentPreview />}
      </ThemeProvider>
    </RCContext.Provider>
  );
};

const findButtonByText = (container, label) =>
  Array.from(container.querySelectorAll('button')).find(
    (btn) => btn.textContent?.trim() === label
  );

describe('Long message attachment draft preservation (#1661)', () => {
  let container;
  let root;
  const longText = 'A'.repeat(120);

  beforeAll(() => {
    if (!('innerText' in HTMLElement.prototype)) {
      Object.defineProperty(HTMLElement.prototype, 'innerText', {
        configurable: true,
        get() {
          return this.textContent;
        },
        set(v) {
          this.textContent = v;
        },
      });
    }
  });

  beforeEach(() => {
    localStorage.clear();
    mockSendAttachment.mockReset();

    useUserStore.setState({
      isUserAuthenticated: true,
      canSendMsg: true,
      username: 'alice',
      userId: 'user-1',
      name: 'Alice',
    });
    useChannelStore.setState({
      isChannelReadOnly: false,
      isChannelArchived: false,
      channelInfo: { _id: 'GENERAL', t: 'c' },
    });
    useMemberStore.setState({ members: [] });
    useMessageStore.setState({
      editMessage: {},
      quoteMessage: [],
      isRecordingMessage: false,
      threadMainMessage: undefined,
      deletedMessage: {},
      messages: [],
    });
    useSettingsStore.setState({ messageLimit: 50 });
    useAttachmentWindowStore.setState({
      attachmentWindowOpen: false,
      data: null,
    });

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    localStorage.clear();
  });

  const renderHarness = async () => {
    await act(async () => {
      root.render(<TestHarness />);
    });
  };

  const triggerLongMessagePreview = async (text = longText) => {
    saveDraftMessage(
      'GENERAL',
      undefined,
      'user-1',
      'https://rc.example.com',
      text
    );
    await renderHarness();

    const composer = container.querySelector('[contenteditable="true"]');
    expect(composer).toBeTruthy();
    expect(composer.value).toBe(text);

    const sendBtn = container.querySelector('button');
    expect(sendBtn).toBeTruthy();

    await act(async () => {
      sendBtn.click();
    });

    const okBtn = findButtonByText(document.body, 'Ok');
    expect(okBtn).toBeTruthy();

    await act(async () => {
      okBtn.click();
    });

    expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(true);
    return composer;
  };

  it('preserves composer text and saved draft when cancelling File Upload preview', async () => {
    const composer = await triggerLongMessagePreview();

    const cancelBtn = findButtonByText(document.body, 'Cancel');
    expect(cancelBtn).toBeTruthy();

    await act(async () => {
      cancelBtn.click();
    });

    expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(
      false
    );
    expect(composer.value).toBe(longText);
    expect(
      getDraftMessage('GENERAL', undefined, 'user-1', 'https://rc.example.com')
    ).toBe(longText);
  });

  it('clears composer text and deletes saved draft only after upload succeeds', async () => {
    mockSendAttachment.mockResolvedValueOnce({ success: true });
    const composer = await triggerLongMessagePreview();

    const previewSendBtn = findButtonByText(document.body, 'Send');
    expect(previewSendBtn).toBeTruthy();

    await act(async () => {
      previewSendBtn.click();
    });

    expect(mockSendAttachment).toHaveBeenCalledTimes(1);
    expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(
      false
    );
    expect(composer.value).toBe('');
    expect(
      getDraftMessage('GENERAL', undefined, 'user-1', 'https://rc.example.com')
    ).toBeNull();
  });

  it('keeps composer text and draft if upload fails and user then cancels', async () => {
    mockSendAttachment.mockRejectedValueOnce(new Error('Upload failed'));
    const composer = await triggerLongMessagePreview();

    const previewSendBtn = findButtonByText(document.body, 'Send');
    await act(async () => {
      try {
        previewSendBtn.click();
      } catch (e) {
        // handled inside component
      }
    });

    expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(true);

    const cancelBtn = findButtonByText(document.body, 'Cancel');
    await act(async () => {
      cancelBtn.click();
    });

    expect(useAttachmentWindowStore.getState().attachmentWindowOpen).toBe(
      false
    );
    expect(composer.value).toBe(longText);
    expect(
      getDraftMessage('GENERAL', undefined, 'user-1', 'https://rc.example.com')
    ).toBe(longText);
  });

  it('does not clear unrelated composer text when sending a normal file attachment', async () => {
    mockSendAttachment.mockResolvedValueOnce({ success: true });
    await renderHarness();

    const composer = container.querySelector('[contenteditable="true"]');
    composer.value = 'Short draft';

    const file = new File(['hello'], 'note.txt', { type: 'text/plain' });
    await act(async () => {
      useAttachmentWindowStore.getState().toggle();
      useAttachmentWindowStore.getState().setData(file);
    });

    const previewSendBtn = findButtonByText(document.body, 'Send');
    await act(async () => {
      previewSendBtn.click();
    });

    expect(mockSendAttachment).toHaveBeenCalledTimes(1);
    expect(composer.value).toBe('Short draft');
  });
});

/** @jest-environment jsdom */
/* eslint-env jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AudioMessageRecorder from './AudioMessageRecorder';
import VideoMessageRecorder from './VideoMessageRecoder';

const mockToast = jest.fn();
const mockToggle = jest.fn();
jest.mock(
  '@embeddedchat/ui-elements',
  () => ({
    useTheme: () => ({ theme: { colors: {} } }),
    useToastBarDispatch: () => mockToast,
    ActionButton: ({ onClick, children }) => (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
    Button: 'button',
    Box: 'div',
    Icon: () => null,
    Tooltip: ({ children }) => children,
    Modal: ({ children }) => children,
    lighten: jest.fn(),
  }),
  { virtual: true }
);
jest.mock('./ChatInput.styles', () => ({
  getCommonRecorderStyles: () => ({}),
}));
jest.mock('../../store/messageStore', () => () => mockToggle);
jest.mock('../../store/attachmentwindow', () => () => ({}));

const getUserMedia = jest.fn();
const stop = jest.fn();
const stream = { getTracks: () => [{ stop }] };
const start = jest.fn();
let container;
let root;

beforeEach(() => {
  jest.resetAllMocks();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  navigator.mediaDevices = { getUserMedia };
  global.MediaRecorder = jest.fn(() => ({
    addEventListener: jest.fn(),
    stop: jest.fn(),
    start,
  }));
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  delete navigator.mediaDevices;
  delete global.MediaRecorder;
  delete global.IS_REACT_ACT_ENVIRONMENT;
});

function renderRecorder(Component) {
  act(() => root.render(<Component displayName="Record" />));
  return container.firstElementChild;
}

describe.each([
  ['audio', AudioMessageRecorder, /microphone/i],
  ['video', VideoMessageRecorder, /camera/i],
])('%s access', (kind, Component, message) => {
  it('stays idle until access succeeds and allows retry after denial', async () => {
    let deny;
    getUserMedia.mockReturnValueOnce(
      new Promise((resolve, reject) => {
        deny = reject;
      })
    );
    const button = renderRecorder(Component);
    await act(async () => button.click());
    await act(async () => button.click());
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe('Record');
    expect(container.querySelector('video')).toBeNull();
    expect(mockToggle).not.toHaveBeenCalled();

    await act(async () => deny(new Error('Permission denied')));
    expect(mockToast).toHaveBeenCalledWith({
      type: 'error',
      message: expect.stringMatching(message),
    });
    expect(container.textContent).toBe('Record');
    expect(mockToggle).not.toHaveBeenCalled();

    getUserMedia.mockResolvedValueOnce(stream);
    await act(async () => button.click());
    if (kind === 'video') {
      expect(container.querySelector('video').srcObject).toBe(stream);
      await act(async () =>
        Array.from(container.querySelectorAll('button'))
          .find((el) => el.textContent === 'Cancel')
          .click()
      );
    } else {
      expect(start).toHaveBeenCalledTimes(1);
      expect(mockToggle).toHaveBeenCalledTimes(1);
      expect(container.textContent).toContain('00:00');
      await act(async () => container.querySelector('button').click());
    }
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('releases active media on unmount', async () => {
    getUserMedia.mockResolvedValueOnce(stream);
    const button = renderRecorder(Component);
    await act(async () => button.click());
    act(() => root.render(null));
    expect(stop).toHaveBeenCalledTimes(1);
    if (kind === 'audio') expect(mockToggle).toHaveBeenCalledTimes(2);
  });

  it('releases late media if the recorder disappears during the prompt', async () => {
    let grant;
    getUserMedia.mockReturnValueOnce(
      new Promise((resolve) => {
        grant = resolve;
      })
    );
    const button = renderRecorder(Component);
    await act(async () => button.click());
    act(() => root.render(null));
    await act(async () => grant(stream));
    expect(stop).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
    expect(mockToggle).not.toHaveBeenCalled();
  });
});

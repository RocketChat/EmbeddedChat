/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@embeddedchat/ui-elements';
import DefaultTheme from '../../theme/DefaultTheme';
import { useMessageStore } from '../../store';
import AudioMessageRecorder from './AudioMessageRecorder';
import VideoMessageRecorder from './VideoMessageRecoder';

const mockDispatchToast = jest.fn();

jest.mock('@embeddedchat/ui-elements', () => ({
  ...jest.requireActual('@embeddedchat/ui-elements'),
  useToastBarDispatch: () => mockDispatchToast,
}));

describe('media recorders', () => {
  let container;
  let root;
  let getUserMedia;

  const render = (Recorder) =>
    act(async () => {
      root.render(
        <ThemeProvider theme={DefaultTheme}>
          <Recorder displayName="Record" popOverItemStyles={{}} />
        </ThemeProvider>
      );
    });

  const clickRecord = () =>
    act(async () => {
      [...container.querySelectorAll('span')]
        .find((el) => el.textContent === 'Record')
        .click();
    });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockDispatchToast.mockClear();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    globalThis.MediaRecorder = class {
      state = 'recording';

      addEventListener() {}

      removeEventListener() {}

      start() {}

      stop() {
        this.state = 'inactive';
      }
    };
    getUserMedia = jest.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    useMessageStore.setState({ isRecordingMessage: false });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each([
    ['audio', AudioMessageRecorder],
    ['video', VideoMessageRecorder],
  ])('stays idle and shows an error when %s is denied', async (_, Recorder) => {
    getUserMedia.mockRejectedValue(new Error('Permission denied'));
    await render(Recorder);
    await clickRecord();

    expect(container.textContent).toBe('Record');
    expect(document.querySelector('video')).toBeNull();
    expect(useMessageStore.getState().isRecordingMessage).toBe(false);
    expect(mockDispatchToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );
  });

  it('records audio only after access is granted', async () => {
    let grant;
    getUserMedia.mockReturnValue(
      new Promise((resolve) => {
        grant = resolve;
      })
    );
    await render(AudioMessageRecorder);
    await clickRecord();
    await clickRecord();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe('Record');

    await act(async () => grant({ getTracks: () => [] }));
    expect(container.textContent).toContain('00:00');
    expect(useMessageStore.getState().isRecordingMessage).toBe(true);
    expect(mockDispatchToast).not.toHaveBeenCalled();
  });

  it('keeps the video preview open when access is granted', async () => {
    getUserMedia.mockResolvedValue({ getTracks: () => [] });
    await render(VideoMessageRecorder);
    await clickRecord();
    expect(document.querySelector('video')).not.toBeNull();
    expect(mockDispatchToast).not.toHaveBeenCalled();
  });
});

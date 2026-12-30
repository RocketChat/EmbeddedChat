/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useMediaRecorder, useNewMediaRecorder } from './useMediaRecorder';

function createMockStream() {
  const track = { stop: jest.fn() };
  return {
    track,
    getTracks: jest.fn(() => [track]),
  };
}

function createMockMediaRecorder() {
  const listeners = new Map();
  let state = 'inactive';
  return {
    get state() {
      return state;
    },
    addEventListener: jest.fn((event, handler) => {
      listeners.set(event, handler);
    }),
    removeEventListener: jest.fn((event) => {
      listeners.delete(event);
    }),
    start: jest.fn(() => {
      state = 'recording';
    }),
    stop: jest.fn(() => {
      state = 'inactive';
      const stopHandler = listeners.get('stop');
      if (stopHandler) stopHandler();
    }),
  };
}

describe('useMediaRecorder', () => {
  let root;
  let latest;
  let originalMediaDevices;
  let originalMediaRecorder;
  let stream;
  let recorder;

  const Harness = ({ constraints, videoRef, onStop }) => {
    latest = useMediaRecorder({ constraints, videoRef, onStop });
    return null;
  };

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    root = createRoot(document.createElement('div'));
    stream = createMockStream();
    recorder = createMockMediaRecorder();
    originalMediaDevices = navigator.mediaDevices;
    originalMediaRecorder = globalThis.MediaRecorder;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: jest.fn(async () => stream) },
    });
    globalThis.MediaRecorder = jest.fn(() => recorder);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
    globalThis.MediaRecorder = originalMediaRecorder;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  it('stops active stream without re-opening media', async () => {
    const constraints = { audio: true, video: false };
    const onStop = jest.fn();

    await act(async () => {
      root.render(<Harness constraints={constraints} onStop={onStop} />);
    });

    await act(async () => {
      await latest[0]();
    });

    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith(
      constraints
    );
    expect(recorder.start).toHaveBeenCalledTimes(1);

    await act(async () => {
      await latest[1]();
    });

    expect(recorder.stop).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(stream.track.stop).toHaveBeenCalledTimes(1);
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);

    await act(async () => {
      await latest[1]();
    });

    expect(stream.track.stop).toHaveBeenCalledTimes(1);
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('assigns stream srcObject when videoRef is provided', async () => {
    const videoRef = { current: { srcObject: null } };

    await act(async () => {
      root.render(
        <Harness
          constraints={{ audio: true, video: false }}
          videoRef={videoRef}
        />
      );
    });

    await act(async () => {
      await latest[0]();
    });

    expect(videoRef.current.srcObject).toBe(stream);
  });
});

describe('useNewMediaRecorder', () => {
  let root;
  let latest;
  let originalMediaDevices;
  let stream;

  const Harness = ({ constraints, videoRef, onStop }) => {
    latest = useNewMediaRecorder({ constraints, videoRef, onStop });
    return null;
  };

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    root = createRoot(document.createElement('div'));
    stream = createMockStream();
    originalMediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: jest.fn(async () => stream) },
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  it('stops camera and mic tracks on unmount', async () => {
    await act(async () => {
      root.render(<Harness constraints={{ video: true, audio: true }} />);
    });

    await act(async () => {
      await latest.startCameraAndMic();
    });

    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
    expect(stream.track.stop).toHaveBeenCalledTimes(0);

    await act(async () => root.unmount());
    root = createRoot(document.createElement('div'));

    expect(stream.track.stop).toHaveBeenCalledTimes(1);
  });

  it('does not double-stop tracks after manual stop', async () => {
    await act(async () => {
      root.render(<Harness constraints={{ video: true, audio: true }} />);
    });

    await act(async () => {
      await latest.startCameraAndMic();
    });

    await act(async () => {
      latest.stopCameraAndMic();
    });

    expect(stream.track.stop).toHaveBeenCalledTimes(1);

    await act(async () => root.unmount());
    root = createRoot(document.createElement('div'));

    expect(stream.track.stop).toHaveBeenCalledTimes(1);
  });
});

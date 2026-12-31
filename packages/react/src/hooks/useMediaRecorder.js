import { useState, useRef, useEffect } from 'react';

function stopTracks(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

function useUserMedia(constraints) {
  const stream = useRef(null);
  const pending = useRef(false);

  function releaseStream() {
    pending.current = false;
    stopTracks(stream.current);
    stream.current = null;
  }

  useEffect(() => releaseStream, []);

  async function getStream() {
    if (pending.current || stream.current) return null;
    pending.current = true;
    try {
      const media = await navigator.mediaDevices.getUserMedia(constraints);
      // The recorder may have unmounted while the permission prompt was open.
      if (!pending.current) {
        stopTracks(media);
        return null;
      }
      stream.current = media;
      return media;
    } catch (error) {
      if (!pending.current) return null;
      throw error;
    } finally {
      pending.current = false;
    }
  }

  return { stream, getStream, releaseStream };
}

export function useMediaRecorder({ constraints, onStop }) {
  const [recorder, setRecorder] = useState();
  const { getStream, releaseStream } = useUserMedia(constraints);
  const chunks = useRef([]);

  async function start() {
    const stream = await getStream();
    if (!stream) return false;
    try {
      chunks.current = [];
      const _recorder = new MediaRecorder(stream);

      const handleDataAvailable = (event) => {
        chunks.current.push(event.data);
      };

      const handleStop = () => {
        onStop && onStop(chunks.current);
        _recorder.removeEventListener('dataavailable', handleDataAvailable);
        _recorder.removeEventListener('stop', handleStop);
      };

      _recorder.addEventListener('dataavailable', handleDataAvailable);
      _recorder.addEventListener('stop', handleStop);

      _recorder.start();
      setRecorder(_recorder);
      return true;
    } catch (error) {
      releaseStream();
      throw error;
    }
  }

  function stop() {
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    releaseStream();
  }

  return [start, stop];
}

export function useNewMediaRecorder({ constraints, onStop }) {
  const { stream, getStream, releaseStream } = useUserMedia(constraints);
  const [recorder, setRecorder] = useState();
  const [recordingData, setRecordingData] = useState(null);
  const chunks = useRef([]);

  async function startRecording() {
    if (!stream.current) {
      console.error('Camera and mic must be on to start recording.');
      return;
    }

    chunks.current = [];
    const _recorder = new MediaRecorder(stream.current);

    const handleDataAvailable = (event) => {
      chunks.current.push(event.data);
    };

    const handleStop = () => {
      setRecordingData(new Blob(chunks.current, { type: 'video/mp4' }));
      onStop && onStop(chunks.current);
      _recorder.removeEventListener('dataavailable', handleDataAvailable);
      _recorder.removeEventListener('stop', handleStop);
    };

    _recorder.addEventListener('dataavailable', handleDataAvailable);
    _recorder.addEventListener('stop', handleStop);

    _recorder.start();
    setRecorder(_recorder);
  }

  async function stopRecording() {
    if (recorder && recorder.state === 'recording') {
      recorder.stop();
    }
  }

  function getRecording() {
    return recordingData;
  }

  function deleteRecording() {
    setRecordingData(null);
    chunks.current = [];
  }

  return {
    startCameraAndMic: getStream,
    startRecording,
    stopRecording,
    getRecording,
    deleteRecording,
    stopCameraAndMic: releaseStream,
  };
}

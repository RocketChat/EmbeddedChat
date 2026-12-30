import { useState, useRef, useEffect, useCallback } from 'react';

function useUserMedia(constraints, videoRef) {
  const [stream, setStream] = useState();
  const streamRef = useRef(null);

  async function getStream(refresh = false) {
    if (streamRef.current && !refresh) {
      return streamRef.current;
    }
    const _stream = await navigator.mediaDevices.getUserMedia(constraints);
    streamRef.current = _stream;
    setStream(_stream);

    // Optionally, set the stream as the srcObject of the video element
    if (videoRef?.current) {
      videoRef.current.srcObject = _stream;
    }

    return _stream;
  }

  function stopStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStream(null);
    }
  }

  return { stream, getStream, stopStream };
}

export function useMediaRecorder({ constraints, onStop, videoRef }) {
  const [recorder, setRecorder] = useState();
  const { getStream, stopStream } = useUserMedia(constraints, videoRef);
  const chunks = useRef([]);

  async function start() {
    const stream = await getStream(true);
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
  }

  async function stop() {
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    stopStream();
  }

  return [start, stop];
}

export function useNewMediaRecorder({ constraints, videoRef, onStop }) {
  const streamRef = useRef(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [recorder, setRecorder] = useState();
  const [recordingData, setRecordingData] = useState(null);
  const chunks = useRef([]);

  async function startCameraAndMic() {
    if (isStreaming) return;
    try {
      const _stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = _stream;
      setIsStreaming(true);
      if (videoRef?.current) {
        videoRef.current.srcObject = _stream;
      }
    } catch (error) {
      console.error('Error starting camera and mic:', error);
    }
  }

  async function startRecording() {
    if (!isStreaming || !streamRef.current) {
      console.error('Camera and mic must be on to start recording.');
      return;
    }

    chunks.current = [];
    const _recorder = new MediaRecorder(streamRef.current);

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

  const stopCameraAndMic = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setIsStreaming(false);
    }
  }, []);

  useEffect(() => () => stopCameraAndMic(), [stopCameraAndMic]);

  return {
    startCameraAndMic,
    startRecording,
    stopRecording,
    getRecording,
    deleteRecording,
    stopCameraAndMic,
  };
}

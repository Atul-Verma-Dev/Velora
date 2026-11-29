// Speech-to-text for search and the support chat.
//
// Browsers' own Web Speech API is not dependable — some Chromium builds start
// recognition and never return a word — so the microphone is recorded here and
// the clip is transcribed by the backend. Only the resulting text is handed to
// callers; nothing is written to storage.
//
// Usage: click to start, click again to stop. Stopping uploads the clip and the
// transcript arrives via `onResult`.

import { useCallback, useEffect, useRef, useState } from "react";

import { transcribeAudio } from "./api/transcribe.js";

// A search brief or a chat question is short; this only stops a forgotten mic.
const MAX_RECORDING_MS = 60000;

// Silence still produces a container header, so this separates "a click" from
// "a sentence" without rejecting a very short word.
const MIN_CLIP_BYTES = 512;

// Peak level (RMS, 0–1) below which the clip is treated as silence. Whisper
// invents words on an empty clip, so an accidental click must never be uploaded
// and typed into the box. The bar is deliberately low (~-48 dBFS).
const MIN_SPEECH_PEAK = 0.004;

const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

function getRecorder() {
  if (typeof window === "undefined") return undefined;
  if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return undefined;
  return window.MediaRecorder;
}

function pickMimeType(Recorder) {
  if (typeof Recorder.isTypeSupported !== "function") return "";
  return MIME_CANDIDATES.find((type) => Recorder.isTypeSupported(type)) || "";
}

/** A user-facing message for a voice input failure code. */
export function voiceErrorMessage(t, code) {
  if (code === "denied") return t("voice.denied");
  if (code === "empty") return t("voice.noSpeech");
  return t("voice.error");
}

/**
 * @param {object} options
 * @param {(text: string) => void} options.onResult  the finished transcript
 * @param {(code: string) => void} [options.onError]  "denied" | "empty" | "unavailable"
 */
export default function useSpeechRecognition({ onResult, onError } = {}) {
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [supported] = useState(() => Boolean(getRecorder()));
  const sessionRef = useRef(null);
  // A start is pending between the click and the microphone being granted; it
  // has no session yet, so it needs its own flag to be stoppable.
  const startingRef = useRef(false);
  const cancelRef = useRef(false);
  const callbacks = useRef({ onResult, onError });

  // Always call the latest props without restarting a recording.
  callbacks.current = { onResult, onError };

  const releaseStream = useCallback((session) => {
    if (session.timer) clearTimeout(session.timer);
    session.timer = null;
    session.stream.getTracks().forEach((track) => track.stop());
    if (session.meter) {
      clearInterval(session.meter.timer);
      try { void session.meter.context.close(); } catch { /* already closed */ }
      session.meter = null;
    }
  }, []);

  // Best-effort level meter: it only decides whether anything was said.
  const attachMeter = useCallback((session) => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      session.peak = 1; // no meter: assume speech rather than dropping it
      return;
    }
    try {
      const context = new AudioContextClass();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(session.stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      session.meter = {
        context,
        timer: setInterval(() => {
          analyser.getFloatTimeDomainData(samples);
          let sum = 0;
          for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
          session.peak = Math.max(session.peak, Math.sqrt(sum / samples.length));
        }, 200),
      };
    } catch {
      session.peak = 1;
    }
  }, []);

  // Recording finished: upload the clip and hand back the transcript.
  const finish = useCallback(async (session) => {
    if (session.finished) return;
    session.finished = true;
    releaseStream(session);
    if (sessionRef.current === session) sessionRef.current = null;
    setListening(false);
    if (session.cancelled) return;

    const blob = new Blob(session.chunks, { type: session.mimeType || "audio/webm" });
    if (blob.size < MIN_CLIP_BYTES || session.peak < MIN_SPEECH_PEAK) {
      callbacks.current.onError?.("empty");
      return;
    }

    setTranscribing(true);
    try {
      const text = await transcribeAudio(blob);
      callbacks.current.onResult?.(text);
    } catch (error) {
      callbacks.current.onError?.(error?.code || "unavailable");
    } finally {
      setTranscribing(false);
    }
  }, [releaseStream]);

  const stop = useCallback(() => {
    // Stopping while the permission prompt is open cancels the start.
    if (startingRef.current) {
      cancelRef.current = true;
      setListening(false);
      return;
    }
    const session = sessionRef.current;
    if (!session) {
      setListening(false);
      return;
    }
    // Detach first so a second click can never stop the same session twice.
    sessionRef.current = null;
    setListening(false);
    if (session.timer) clearTimeout(session.timer);
    session.timer = null;
    try {
      if (session.recorder.state === "inactive") void finish(session);
      else session.recorder.stop(); // onstop → finish
    } catch {
      void finish(session);
    }
  }, [finish]);

  const start = useCallback(async () => {
    const Recorder = getRecorder();
    if (!Recorder || sessionRef.current || startingRef.current) return;

    startingRef.current = true;
    // Immediate feedback: the permission prompt can stay open for a moment, and
    // a button that looks dead until then invites a second click.
    setListening(true);

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      startingRef.current = false;
      setListening(false);
      callbacks.current.onError?.("denied");
      return;
    }

    startingRef.current = false;
    if (cancelRef.current) {
      cancelRef.current = false;
      stream.getTracks().forEach((track) => track.stop());
      setListening(false);
      return;
    }

    const mimeType = pickMimeType(Recorder);
    let recorder;
    try {
      recorder = new Recorder(stream, mimeType ? { mimeType } : undefined);
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      callbacks.current.onError?.("unavailable");
      return;
    }

    const session = {
      recorder, stream, chunks: [], mimeType, timer: null,
      finished: false, cancelled: false, meter: null, peak: 0,
    };
    attachMeter(session);
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) session.chunks.push(event.data);
    };
    recorder.onstop = () => { void finish(session); };
    recorder.onerror = () => { void finish(session); };

    sessionRef.current = session;
    setListening(true);
    try {
      recorder.start();
    } catch {
      sessionRef.current = null;
      setListening(false);
      void finish(session);
      callbacks.current.onError?.("unavailable");
      return;
    }
    session.timer = setTimeout(stop, MAX_RECORDING_MS);
  }, [attachMeter, finish, stop]);

  const toggle = useCallback(() => {
    if (sessionRef.current || startingRef.current) stop();
    else void start();
  }, [start, stop]);

  // Leaving the page mid-sentence must release the microphone, and must not
  // upload a clip nobody is waiting for.
  useEffect(() => () => {
    cancelRef.current = true;
    const session = sessionRef.current;
    sessionRef.current = null;
    if (!session) return;
    session.cancelled = true;
    if (session.timer) clearTimeout(session.timer);
    if (session.meter) {
      clearInterval(session.meter.timer);
      try { void session.meter.context.close(); } catch { /* already closed */ }
    }
    try {
      if (session.recorder.state !== "inactive") session.recorder.stop();
    } catch {
      // Already stopped.
    }
    session.stream.getTracks().forEach((track) => track.stop());
  }, []);

  return { supported, listening, transcribing, start, stop, toggle };
}

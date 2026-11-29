// Voice input client.
//
// The clip is recorded in the browser and transcribed by the backend (Groq
// Whisper), so voice works in browsers without a speech service of their own
// and understands Hindi and Hinglish as well as English.
import { API_BASE_URL } from "./client.js";

export class TranscribeError extends Error {
  constructor(code) {
    super(code);
    this.name = "TranscribeError";
    this.code = code;
  }
}

const CODE_BY_STATUS = {
  413: "tooLong",
  422: "empty",
  429: "rateLimited",
  503: "unavailable",
};

function filenameFor(type = "") {
  if (type.includes("ogg")) return "speech.ogg";
  if (type.includes("mp4") || type.includes("aac") || type.includes("m4a")) return "speech.m4a";
  if (type.includes("wav")) return "speech.wav";
  return "speech.webm";
}

export async function transcribeAudio(blob) {
  const form = new FormData();
  form.append("audio", blob, filenameFor(blob.type));

  let res;
  try {
    res = await fetch(`${API_BASE_URL}/api/v1/transcribe`, { method: "POST", body: form });
  } catch {
    throw new TranscribeError("unavailable");
  }

  if (!res.ok) {
    throw new TranscribeError(CODE_BY_STATUS[res.status] || "unavailable");
  }

  const data = await res.json().catch(() => null);
  if (!data || typeof data.text !== "string" || !data.text.trim()) {
    throw new TranscribeError("empty");
  }
  return data.text.trim();
}

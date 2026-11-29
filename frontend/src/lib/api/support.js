// Velora UI support chat client.
//
// Deliberately independent of VITE_API_BACKEND: the support widget is an
// isolated feature, so it talks to the backend whenever the backend (and its
// Groq key) is available. It shares the existing API base URL rather than
// introducing a second client configuration.
import { API_BASE_URL } from "./client.js";

export class SupportRequestError extends Error {
  constructor(code) {
    super(code);
    this.name = "SupportRequestError";
    this.code = code;
  }
}

const CODE_BY_STATUS = {
  400: "invalid",
  422: "invalid",
  429: "rate_limited",
  503: "unavailable",
  504: "timeout",
};

export async function sendSupportMessage(message, lang = "en") {
  let res;
  try {
    res = await fetch(`${API_BASE_URL}/api/v1/support/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, lang }),
    });
  } catch {
    throw new SupportRequestError("unreachable");
  }

  if (!res.ok) {
    throw new SupportRequestError(CODE_BY_STATUS[res.status] || "unavailable");
  }

  const data = await res.json().catch(() => null);
  if (!data || typeof data.reply !== "string" || !data.reply.trim()) {
    throw new SupportRequestError("unavailable");
  }
  return data;
}

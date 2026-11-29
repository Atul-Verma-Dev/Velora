// Runtime translation for text that is not in the static dictionary.
//
// Product titles, descriptions and reviews are written by sellers and shoppers
// after the build, so they cannot be shipped as keys. The browser asks the
// backend only for the strings it is about to render, once each, and caches the
// answer in localStorage so a repeat visit costs nothing.
//
// Everything here fails soft: if translation is unavailable the shopper simply
// sees the original text.

import { API_BASE_URL } from "../lib/api/client.js";

const STORAGE_PREFIX = "velora-auto-tr-";
const MAX_TEXTS_PER_REQUEST = 40;
const MAX_TEXT_CHARS = 600;
const FLUSH_DELAY_MS = 80;
const RETRY_AFTER_MS = 60_000;
const PERSIST_LIMIT = 800;

const cache = new Map(); // `${lang}\u0000${text}` -> translation
const hydrated = new Set();
const pending = new Map(); // same key -> { text, lang }
const failedAt = new Map();
const listeners = new Set();

let timer = null;
let flushing = false;

const keyOf = (lang, text) => `${lang}\u0000${text}`;

function hydrate(lang) {
  if (hydrated.has(lang)) return;
  hydrated.add(lang);
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${lang}`);
    if (!raw) return;
    const stored = JSON.parse(raw);
    if (!stored || typeof stored !== "object") return;
    Object.entries(stored).forEach(([text, value]) => {
      if (typeof value === "string" && value) cache.set(keyOf(lang, text), value);
    });
  } catch {
    // Storage can be blocked in private modes; the in-memory cache still works.
  }
}

function persist(lang) {
  try {
    const out = {};
    let count = 0;
    for (const [key, value] of cache) {
      if (!key.startsWith(`${lang}\u0000`)) continue;
      if (count >= PERSIST_LIMIT) break;
      out[key.slice(lang.length + 1)] = value;
      count += 1;
    }
    localStorage.setItem(`${STORAGE_PREFIX}${lang}`, JSON.stringify(out));
  } catch {
    // Persisting is a convenience; losing it must never break rendering.
  }
}

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Cached translation for `text`, or "" when it has not arrived yet. */
export function cachedTranslation(text, lang) {
  if (!text || lang === "en") return text || "";
  hydrate(lang);
  return cache.get(keyOf(lang, text)) || "";
}

function schedule() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    flush();
  }, FLUSH_DELAY_MS);
}

export function requestTranslation(text, lang) {
  if (!text || lang === "en") return;
  const value = String(text).trim();
  if (!value || value.length > MAX_TEXT_CHARS) return;
  hydrate(lang);
  if (cache.has(keyOf(lang, value))) return;

  const key = keyOf(lang, value);
  const lastFail = failedAt.get(key);
  if (lastFail && Date.now() - lastFail < RETRY_AFTER_MS) return;
  if (pending.has(key)) return;

  pending.set(key, { text: value, lang });
  schedule();
}

async function flush() {
  if (flushing || pending.size === 0) return;
  flushing = true;
  try {
    const batch = [...pending.entries()].slice(0, MAX_TEXTS_PER_REQUEST);
    batch.forEach(([key]) => pending.delete(key));
    const lang = batch[0][1].lang;
    const texts = batch.filter(([, item]) => item.lang === lang).map(([, item]) => item.text);

    if (!texts.length) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/i18n/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts, target: lang }),
      });
      if (!res.ok) throw new Error(`translate failed: ${res.status}`);
      const data = await res.json().catch(() => null);
      const translations = data?.translations;
      if (!translations || typeof translations !== "object") throw new Error("translate: empty body");

      let gained = false;
      Object.entries(translations).forEach(([source, value]) => {
        if (typeof value !== "string" || !value) return;
        cache.set(keyOf(lang, source), value);
        gained = true;
      });
      if (gained) {
        persist(lang);
        notify();
      }
    } catch {
      // Back off so a stopped backend is not hammered on every render.
      const now = Date.now();
      batch.forEach(([key]) => failedAt.set(key, now));
    }
    // Only one language is served per flush; keep singleton languages queued.
    if ([...pending.values()].some((item) => item.lang !== lang)) schedule();
    else if (pending.size > 0) schedule();
  } finally {
    flushing = false;
  }
}

/** Test helper: the module keeps state for the whole page life. */
export function __resetDynamicTranslation() {
  cache.clear();
  hydrated.clear();
  pending.clear();
  failedAt.clear();
  if (timer) clearTimeout(timer);
  timer = null;
  flushing = false;
}

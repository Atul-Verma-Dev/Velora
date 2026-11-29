import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { translations } from "./translations.js";
import { cachedTranslation, requestTranslation, subscribe } from "./dynamicTranslation.js";

const STORAGE_KEY = "velora-lang";
const SUPPORTED = new Set(Object.keys(translations));

const LanguageContext = createContext(null);

function readStoredLanguage() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && SUPPORTED.has(stored)) return stored;
  } catch {
    // Storage can be blocked in private modes — English stays the default.
  }
  return "en";
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(readStoredLanguage);
  // Bumped whenever a runtime translation arrives, so dependent views repaint.
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Persisting the preference is a nice-to-have; the session still works.
    }
  }, [lang]);

  useEffect(() => subscribe(() => setRevision((value) => value + 1)), []);

  const setLang = useCallback((next) => {
    if (SUPPORTED.has(next)) setLangState(next);
  }, []);

  // Missing keys fall back to English, then to the caller's literal.
  const t = useCallback(
    (key, fallback) => translations[lang]?.[key] ?? translations.en[key] ?? fallback ?? key,
    [lang],
  );

  // Runtime translation for text that cannot live in the dictionary: product
  // titles, descriptions and reviews written after this build. The original is
  // returned until the Hindi version is cached, so nothing ever renders blank.
  const tr = useCallback(
    (text) => {
      if (!text || typeof text !== "string") return text;
      if (lang === "en") return text;
      void revision; // re-created when a batch lands, so callers re-render
      const cached = cachedTranslation(text, lang);
      if (cached) return cached;
      requestTranslation(text, lang);
      return text;
    },
    [lang, revision],
  );

  const value = useMemo(() => ({ lang, setLang, t, tr }), [lang, setLang, t, tr]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used inside LanguageProvider");
  return ctx;
}

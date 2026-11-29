import React from "react";
import { Languages } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { LANGUAGES } from "../i18n/translations.js";

/**
 * Compact English/Hindi switch. A native <select> keeps it keyboard and
 * screen-reader accessible without any extra dependency.
 */
export default function LanguageSelector() {
  const { lang, setLang, t } = useLanguage();
  const label = t("header.language");

  return (
    <label className="lang-select" title={label}>
      <Languages size={15} aria-hidden="true" />
      <span className="visually-hidden">{label}</span>
      <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={label}>
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}

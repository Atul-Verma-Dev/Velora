import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, ArrowUp, Headphones, Mic, RotateCcw, X } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import RichText from "./RichText.jsx";
import { SupportRequestError, sendSupportMessage } from "../lib/api/support.js";
import useSpeechRecognition, { voiceErrorMessage } from "../lib/useSpeechRecognition.js";

let seq = 0;
const nextId = () => `m-${(seq += 1)}`;

/**
 * Isolated Velora UI support chat. It owns its own open/loading/message state
 * and shares nothing with search, Complete the Look or the app store.
 */
export default function SupportWidget() {
  const { t, lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [messages, setMessages] = useState([]);
  const [voiceError, setVoiceError] = useState("");
  const inputRef = useRef(null);
  const logRef = useRef(null);
  const panelId = useId().replace(/:/g, "");
  const titleId = `${panelId}-title`;

  // Keep the transcript pinned to the newest message.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, pending, open]);

  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const deliver = async (text) => {
    const message = text.trim();
    if (!message || pending) return;
    setPending(true);
    setMessages((m) => [...m, { id: nextId(), role: "user", text: message }]);
    try {
      const data = await sendSupportMessage(message, lang);
      setMessages((m) => [...m, { id: nextId(), role: "assistant", text: data.reply }]);
    } catch (err) {
      const code = err instanceof SupportRequestError ? err.code : "unavailable";
      setMessages((m) => [...m, { id: nextId(), role: "error", code, retryText: message }]);
    } finally {
      setPending(false);
    }
  };

  const submit = (e) => {
    e?.preventDefault();
    if (pending) return;
    const text = draft;
    setDraft("");
    deliver(text);
  };

  const retry = (entry) => {
    if (pending) return;
    setMessages((m) => m.filter((x) => x.id !== entry.id));
    deliver(entry.retryText);
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  // Speaking sends the question directly: the assistant is a conversation, so a
  // finished utterance is a finished message. Text stays editable before sending.
  const speech = useSpeechRecognition({
    onResult: (text) => {
      setVoiceError("");
      setDraft("");
      deliver(text);
    },
    onError: (code) => setVoiceError(voiceErrorMessage(t, code)),
  });

  const toggleVoice = () => {
    setVoiceError("");
    speech.toggle();
  };

  return (
    <>
      {open && (
        <section className="support-panel" id={panelId} role="dialog" aria-modal="false" aria-labelledby={titleId}>
          <header className="support-panel-head">
            <span className="support-mark" aria-hidden="true"><Headphones size={16} /></span>
            <div>
              <b id={titleId}>{t("support.title")}</b>
              <small>{t("support.subtitle")}</small>
            </div>
            <button type="button" className="support-close" aria-label={t("support.close")} onClick={() => setOpen(false)}>
              <X size={16} />
            </button>
          </header>

          <div className="support-log" role="log" aria-live="polite" ref={logRef}>
            <div className="support-msg bot">
              <span className="support-who">{t("support.assistant")}</span>
              <div className="support-bubble"><RichText text={t("support.greeting")} /></div>
            </div>

            {messages.map((m) =>
              m.role === "error" ? (
                <div className="support-msg error" key={m.id} role="alert">
                  <span className="support-who"><AlertCircle size={12} aria-hidden="true" /> {t("support.assistant")}</span>
                  <p>{t(`support.error.${m.code}`)}</p>
                  <button type="button" className="support-retry" onClick={() => retry(m)} disabled={pending}>
                    <RotateCcw size={12} aria-hidden="true" /> {t("support.retry")}
                  </button>
                </div>
              ) : (
                <div className={`support-msg ${m.role === "user" ? "user" : "bot"}`} key={m.id}>
                  <span className="support-who">{m.role === "user" ? t("support.you") : t("support.assistant")}</span>
                  {m.role === "user"
                    ? <p>{m.text}</p>
                    : <div className="support-bubble"><RichText text={m.text} /></div>}
                </div>
              ),
            )}

            {pending && (
              <div className="support-msg bot">
                <span className="support-who">{t("support.assistant")}</span>
                <p className="support-typing">{t("support.thinking")}<i /><i /><i /></p>
              </div>
            )}
          </div>

          {voiceError && <p className="support-voice-error" role="alert">{voiceError}</p>}
          <form className="support-compose" onSubmit={submit}>
            <label className="visually-hidden" htmlFor={`${panelId}-input`}>{t("support.placeholder")}</label>
            <textarea
              id={`${panelId}-input`}
              ref={inputRef}
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t("support.placeholder")}
              maxLength={500}
            />
            {speech.supported && (
              <button
                type="button"
                className={`support-mic${speech.listening ? " listening" : ""}`}
                aria-label={speech.transcribing ? t("voice.working") : speech.listening ? t("voice.stop") : t("voice.ask")}
                aria-pressed={speech.listening}
                disabled={speech.transcribing}
                title={speech.transcribing ? t("voice.working") : speech.listening ? t("voice.stop") : t("voice.ask")}
                onClick={toggleVoice}
              >
                <Mic size={16} />
              </button>
            )}
            <button type="submit" className="support-send" aria-label={t("support.send")} disabled={pending || !draft.trim()}>
              <ArrowUp size={16} aria-hidden="true" />
            </button>
          </form>
          <p className="support-note">{t("support.disclaimer")}</p>
        </section>
      )}

      <button
        type="button"
        className="support-fab"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? t("support.close") : t("support.open")}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <X size={19} aria-hidden="true" /> : <Headphones size={19} aria-hidden="true" />}
        <span>{t("support.title")}</span>
      </button>
    </>
  );
}

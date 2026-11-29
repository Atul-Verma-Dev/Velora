import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowRight, Camera, Check, ChevronRight, Mic, Pencil, ScanLine, Search as SearchIcon, SlidersHorizontal, Sparkles, Trash2, Upload, Wand2, X } from "lucide-react";
import { useApp } from "../store/AppStore.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { explainIntent, hardFilter, search as runSearch, textScore, threadA, threadB } from "../lib/search.js";
import { searchProducts, backendEnabled as searchBackendEnabled } from "../lib/api/search.js";
import { logSearchEvent } from "../lib/api/search.js";
import { categories } from "../data/catalog.js";
import { money } from "../lib/format.js";
import { applyFilters, buildFacets, emptyFilters, SORT_OPTIONS } from "../lib/filters.js";
import ProductCard from "../components/ProductCard.jsx";
import FilterPanel, { activeChips } from "../components/FilterPanel.jsx";
import { Breadcrumbs, Btn, Chip, Drawer, EmptyState, InfoNote, PageHead, Spinner } from "../components/ui.jsx";
import useSpeechRecognition, { voiceErrorMessage } from "../lib/useSpeechRecognition.js";

const EXAMPLES = [
  "A pastel green kurta for a daytime wedding under ₹2,000",
  "An outfit suitable for an outdoor haldi ceremony",
  "A relaxed cotton shirt for everyday wear",
  "Find dresses similar to this picture",
  "Something handloom for a festive dinner, not red",
];

const sumExcluded = (excluded = {}) => Object.values(excluded).reduce((n, v) => n + (Number(v) || 0), 0);

const ALL_OCCASIONS = ["Wedding", "Haldi", "Mehendi", "Festive", "Party", "Workwear", "Everyday", "Travel"];
const ALL_COLOURS = ["Yellow", "Green", "Ivory", "White", "Blue", "Pink", "Rust", "Black", "Grey", "Beige", "Brown", "Gold", "Silver"];

// Map a backend product row to the frontend product shape used by ProductCard.
// Backend and frontend schemas are intentionally not merged — this is a one-way
// adaptation for display only. Fields the backend does not provide (rating,
// reviewCount, per-size stock) get safe defaults.
function toFrontendProduct(row) {
  return {
    id: row.sku,
    name: row.name,
    brand: row.brand,
    category: row.category,
    subcategory: row.subcategory,
    gender: row.gender || "",
    color: row.colour || "",
    colorFamily: row.colour_family || null,
    image: row.image_url || "",
    price: Number(row.price || 0),
    mrp: Number(row.mrp || 0),
    stock: Number(row.stock || 0),
    status: row.status || "live",
    sellerId: row.seller_id || "",
    sellerName: row.brand || "",
    sizes: ["One size"],
    occasion: row.occasion || [],
    fabric: row.fabric || "",
    pattern: row.pattern || "",
    fit: row.fit || "",
    length: row.length || "",
    description: row.description || "",
    tags: row.tags || [],
    rating: 0,
    reviewCount: 0,
    addedDaysAgo: Number(row.added_days_ago || 0),
    stockAgeDays: Number(row.days_in_inventory || 0),
    unitsSold30d: Number(row.units_sold_30d || 0),
    cogs: Number(row.cogs || 0),
    marginalShipping: Number(row.marginal_shipping || 45),
    colorHex: row.colour_hex || "#cccccc",
    images: row.images || [row.image_url],
  };
}

export default function Search() {
  const { products, recordSearch, fitProfile, notify } = useApp();
  const { t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const fileRef = useRef(null);
  const briefRef = useRef(null);

  const [query, setQuery] = useState(params.get("q") || "");
  const [file, setFile] = useState(null);
  const [visual, setVisual] = useState(null);
  const [imageError, setImageError] = useState("");
  const [phase, setPhase] = useState("idle"); // idle | reading | analysing | ranking | done
  const [result, setResult] = useState(null);
  const [duration, setDuration] = useState(0);
  const [interpretation, setInterpretation] = useState(null);
  const [editing, setEditing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [extraFilters, setExtraFilters] = useState(emptyFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sort, setSort] = useState("recommended");

  const autoRan = useRef(false);

  // Dictating a brief fills the textarea so the shopper can edit it before searching.
  const speech = useSpeechRecognition({
    onResult: (text) => {
      setQuery(text);
      briefRef.current?.focus();
    },
    onError: (code) => notify(voiceErrorMessage(t, code)),
  });

  const analyse = async (imageFile) => {
    try {
      const signals = await threadB(imageFile);
      setVisual(signals);
      setImageError("");
      return signals;
    } catch (err) {
      setImageError(err.message);
      return null;
    }
  };

  const run = async (imageFile = file) => {
    if (!query.trim() && !imageFile) return;
    const useBackend = searchBackendEnabled() && !imageFile;
    setPhase("reading");
    setResult(null);
    const started = performance.now();
    let signals = visual;
    if (imageFile && !signals) {
      setPhase("analysing");
      signals = await analyse(imageFile);
      if (!signals) {
        setPhase("idle");
        return;
      }
    }
    setPhase("ranking");
    await new Promise((r) => setTimeout(r, 260));

    let res;
    // The deterministic parser stays the single source of structured intent.
    // The backend is only asked when it can express the strict constraints as
    // SQL; colour, occasion and fabric stay ranking signals, exactly as they
    // are in the local engine. Raw query text is never sent as a filter: the
    // parser has already resolved it into catalogue taxonomy, and a substring
    // match would wrongly drop "Kurta" for the query "kurtas".
    const intent = threadA(query);
    const backendConstraints = Boolean(
      intent.category || intent.subcategory || intent.gender || intent.maxPrice || intent.minPrice,
    );

    if (useBackend && backendConstraints) {
      try {
        const backendRes = await searchProducts({
          category: intent.category || undefined,
          subcategory: intent.subcategory || undefined,
          gender: intent.gender || undefined,
          maxPrice: intent.maxPrice ?? undefined,
          minPrice: intent.minPrice ?? undefined,
          inStock: true,
          limit: 100,
        });
        if (!backendRes || !Array.isArray(backendRes.results)) {
          throw new Error("Backend search returned no data");
        }
        // Hard filters run again locally so both paths enforce one contract,
        // then the same deterministic ranker orders the surviving rows.
        const { kept, excluded } = hardFilter(backendRes.results.map(toFrontendProduct), intent);
        const ranked = kept
          .map((p) => {
            const { score, signals } = textScore(p, intent);
            return { product: p, score, signals, colourFromImage: false };
          })
          .sort((a, b) => b.score - a.score);
        res = {
          results: ranked,
          intent,
          excluded,
          weights: { text: 1, image: 0 },
          noResults: ranked.length === 0,
        };
      } catch {
        // Backend unavailable or rejected the request: the deterministic local
        // engine stays authoritative so search never dead-ends.
        res = runSearch(products, { query, visual: null, overrides: {} });
      }
    } else {
      res = runSearch(products, { query, visual: signals, overrides: {} });
    }
    const ms = Math.round(performance.now() - started);
    setDuration(ms);
    setInterpretation(res.intent);
    setResult(res);
    setPhase("done");
    setExtraFilters(emptyFilters);
    recordSearch({
      id: `s-${Date.now()}`,
      at: new Date().toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }),
      query: query.trim() || "(image only)",
      hasImage: Boolean(imageFile),
      resultCount: res.results.length,
      excluded: res.excluded,
      durationMs: ms,
    });
    // Also log to backend when the flag is enabled — non-blocking, local log is authoritative.
    try {
      await logSearchEvent({
        query: query.trim() || "(image only)",
        hasImage: Boolean(imageFile),
        resultCount: res.results.length,
        excluded: res.excluded,
        durationMs: ms,
      });
    } catch {
      // Backend unavailable — local search log remains the source of truth.
    }
  };

  useEffect(() => {
    const stateFile = location.state?.imageFile;
    if (stateFile && !autoRan.current) {
      autoRan.current = true;
      setFile(stateFile);
      analyse(stateFile).then(async (signals) => {
        if (params.get("q")) run(stateFile);
        else if (signals) {
          // Nothing typed: search straight from the reference image.
          setQuery("");
          const res = runSearch(products, { query: "", visual: signals, overrides: {} });
          setInterpretation(res.intent);
          setResult(res);
          setPhase("done");
          recordSearch({
            id: `s-${Date.now()}`, at: new Date().toLocaleString(), query: "(image only)",
            hasImage: true, resultCount: res.results.length, excluded: res.excluded, durationMs: 0,
          });
          try {
            await logSearchEvent({
              query: "(image only)",
              hasImage: true,
              resultCount: res.results.length,
              excluded: res.excluded,
              durationMs: 0,
            });
          } catch {
            // Backend unavailable — local search log remains the source of truth.
          }
        }
      });
    } else if (params.get("q") && !autoRan.current) {
      autoRan.current = true;
      run(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onFile = async (f) => {
    if (!f) return;
    setFile(f);
    setImageError("");
    setVisual(null);
    await analyse(f);
  };

  const updateInterpretation = (patch) => {
    const next = {
      ...interpretation,
      ...patch,
      exclusions: { ...(interpretation.exclusions || { colours: [], terms: [] }), ...(patch.exclusions || {}) },
    };
    setInterpretation(next);
    const res = runSearch(products, { query, visual, overrides: next });
    setResult(res);
  };

  const removeChip = (chip) => {
    const [kind, value] = chip.key.split(":");
    if (kind === "colour") updateInterpretation({ colours: interpretation.colours.filter((c) => c !== value) });
    else if (kind === "occasion") updateInterpretation({ occasions: interpretation.occasions.filter((o) => o !== value) });
    else if (kind === "fabric") updateInterpretation({ fabrics: interpretation.fabrics.filter((f) => f !== value) });
    else if (kind === "fit") updateInterpretation({ fits: interpretation.fits.filter((f) => f !== value) });
    else if (kind === "exclude") updateInterpretation({ exclusions: { colours: (interpretation.exclusions?.colours || []).filter((c) => c !== value), terms: interpretation.exclusions?.terms || [] } });
    else if (kind === "splitPrice" && chip.key === "maxPrice") updateInterpretation({ maxPrice: null });
    else if (chip.key === "maxPrice") updateInterpretation({ maxPrice: null });
    else if (chip.key === "minPrice") updateInterpretation({ minPrice: null });
    else if (chip.key === "subcategory") updateInterpretation({ subcategory: null, category: null });
    else if (chip.key === "category") updateInterpretation({ category: null, subcategory: null });
    else if (chip.key === "gender") updateInterpretation({ gender: null });
  };

  const chips = interpretation ? explainIntent(interpretation) : [];
  // Stable identity: facets and filtered results below depend on this array.
  const matched = useMemo(() => result?.results.map((r) => r.product) || [], [result]);
  const signalMap = useMemo(
    () => Object.fromEntries((result?.results || []).map((r) => [r.product.id, r.signals])),
    [result]
  );

  const filteredResults = useMemo(() => {
    if (!result) return [];
    const ids = new Set(applyFilters(matched, { ...extraFilters, sort }).map((p) => p.id));
    return result.results.filter((r) => ids.has(r.product.id));
  }, [result, matched, extraFilters, sort]);

  const displayList = useMemo(() => {
    const arr = filteredResults.map((r) => r.product);
    if (sort === "price-low") return [...arr].sort((a, b) => a.price - b.price);
    if (sort === "price-high") return [...arr].sort((a, b) => b.price - a.price);
    if (sort === "rating") return [...arr].sort((a, b) => b.rating - a.rating);
    if (sort === "new") return [...arr].sort((a, b) => a.addedDaysAgo - b.addedDaysAgo);
    return arr;
  }, [filteredResults, sort]);

  const facets = useMemo(() => buildFacets(matched), [matched]);
  const extraChips = activeChips(extraFilters, setExtraFilters, facets, t);
  const reset = () => {
    setQuery("");
    setFile(null);
    setVisual(null);
    setResult(null);
    setInterpretation(null);
    setPhase("idle");
    setExtraFilters(emptyFilters);
  };
  const busy = phase === "reading" || phase === "analysing" || phase === "ranking";

  return (
    <main id="main" className="page-shell search-page">
      <Breadcrumbs items={[{ label: t("bottomNav.home"), to: "/" }, { label: t("search.breadcrumbSearch") }]} />

      <PageHead
        eyebrow={t("search.eyebrow")}
        title={<>{t("search.title")}<br /><em>{t("search.titleAccent")}</em></>}
        caption={t("search.caption")}
      />

      <div className="search-shell">
        <section className="search-input-card">
          <label className="visually-hidden" htmlFor="search-brief">{t("search.briefAria")}</label>
          <textarea
            id="search-brief"
            ref={briefRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run();
            }}
            placeholder={t("search.placeholder")}
            rows={3}
          />
          <div className="search-input-tools">
            <span className="search-hint">{t("search.hint")}</span>
            <div className="search-input-actions">
              {speech.supported && (
                <button
                  type="button"
                  className={`tool-btn${speech.listening ? " listening" : ""}`}
                  aria-pressed={speech.listening}
                  disabled={speech.transcribing}
                  onClick={speech.toggle}
                >
                  <Mic size={16} />
                  {speech.transcribing ? t("voice.working") : speech.listening ? t("voice.stop") : t("voice.search")}
                </button>
              )}
              <button type="button" className="tool-btn" onClick={() => fileRef.current?.click()}>
                <Camera size={16} /> {file ? t("search.replaceImage") : t("search.addImage")}
              </button>
              {file && (
                <button type="button" className="tool-btn subtle" onClick={() => { setFile(null); setVisual(null); }}>
                  <Trash2 size={14} /> {t("search.remove")}
                </button>
              )}
              <button type="button" className="btn btn-dark" onClick={() => run()} disabled={busy || (!query.trim() && !file)}>
                {busy ? <><Spinner /> {t("search.reading")}</> : <><Wand2 size={15} /> {t("search.findMyLook")}</>}
              </button>
            </div>
          </div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />

          <div
            className={`drop-zone${dragOver ? " over" : ""}${visual ? " has-image" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); onFile(e.dataTransfer.files?.[0]); }}
            onClick={() => !visual && fileRef.current?.click()}
            role={!visual ? "button" : undefined}
            tabIndex={!visual ? 0 : undefined}
            onKeyDown={(e) => { if (!visual && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); fileRef.current?.click(); } }}
          >
            {visual ? (
              <>
                <img src={visual.previewUrl} alt={t("search.referenceAdded")} />
                <div className="drop-meta">
                  <b>{t("search.referenceAdded")}</b>
                  <small>{file?.name}</small>
                  <div className="visual-read">
                    <span>{t("search.palette")}</span>
                    {visual.palette.map((c) => (
                      <i key={c.hex} style={{ background: c.hex }} title={c.hex} />
                    ))}
                    <span>{visual.tone} {t("search.tone")} · {visual.patternHint.toLowerCase()}</span>
                  </div>
                </div>
                <button type="button" className="drop-remove" aria-label={t("search.removeRef")} onClick={(e) => { e.stopPropagation(); setFile(null); setVisual(null); }}>
                  <X size={15} />
                </button>
              </>
            ) : (
              <>
                <span className="drop-icon"><Upload size={18} /></span>
                <b>{t("search.dropTitle")}</b>
                <small>{t("search.dropNote")}</small>
              </>
            )}
          </div>
          {imageError && <p className="inline-error" role="alert"><AlertCircle size={14} /> {imageError}</p>}

          <div className="example-row">
            <span className="eyebrow">{t("search.try")}</span>
            {EXAMPLES.slice(0, 4).map((q) => (
              <button type="button" key={q} onClick={() => { setQuery(q); }}>{q}</button>
            ))}
          </div>
        </section>

        <aside className="search-aside">
          <span className="eyebrow">{t("search.howReads")}</span>
          <div className="thread-card">
            <span className="thread-no">01</span>
            <div>
              <b>{t("search.thread1Title")}</b>
              <p>{t("search.thread1Body")}</p>
            </div>
          </div>
          <div className="thread-card">
            <span className="thread-no">02</span>
            <div>
              <b>{t("search.thread2Title")}</b>
              <p>{t("search.thread2Body")}</p>
            </div>
          </div>
          <div className="thread-card thread-merge">
            <span className="thread-no">03</span>
            <div>
              <b>{t("search.thread3Title")}</b>
              <p>{t("search.thread3Body")}</p>
            </div>
          </div>
          <InfoNote tone="soft" icon={<Sparkles size={14} />} title={t("search.demoEngine")}>
            {t("search.demoEngineBody")}
          </InfoNote>
        </aside>
      </div>

      {busy && (
        <section className="search-progress" aria-live="polite">
          <div className="search-progress-head">
            <Spinner size={18} />
            <b>
              {phase === "reading" ? t("search.understanding") : phase === "analysing" ? t("search.analysing") : t("search.checking")}
            </b>
          </div>
          <div className="progress-steps">
            <span className={phase !== "reading" ? "done" : "active"}>
              {phase !== "reading" ? <Check size={12} /> : <span className="dot-live" />} {t("search.stageWords")}
            </span>
            <ChevronRight size={13} />
            <span className={phase === "analysing" ? "active" : phase === "ranking" ? "done" : ""}>
              {phase === "ranking" ? <Check size={12} /> : <ScanLine size={12} />} {t("search.stageReference")}
            </span>
            <ChevronRight size={13} />
            <span className={phase === "ranking" ? "active" : ""}>
              <SearchIcon size={12} /> {t("search.stageRanking")}
            </span>
          </div>
          <p className="progress-note">{t("search.progressNote")}</p>
        </section>
      )}

      {phase === "done" && result && (
        <section className="search-results" aria-live="polite">
          <div className="interpretation-card">
            <div className="interp-head">
              <div>
                <span className="eyebrow"><Sparkles size={11} /> {t("search.understood")}</span>
                <p>{t("search.correct")}</p>
              </div>
              <button type="button" className="text-link" onClick={() => setEditing((e) => !e)}>
                <Pencil size={13} /> {editing ? t("search.done") : t("search.editPrefs")}
              </button>
            </div>
            <div className="interp-chips">
              {chips.length === 0 && <span className="muted">{t("search.noConstraints")}</span>}
              {chips.map((c) => (
                <Chip key={c.key} active onRemove={() => removeChip(c)}>
                  {c.key === "maxPrice" ? `Under ${money(c.label.replace("Under ", ""))}` : c.label}
                </Chip>
              ))}
            </div>

            {editing && (
              <div className="interp-editor">
                <div className="form-row">
                  <label className="field">
                    <span className="field-label">{t("search.category")}</span>
                    <select
                      value={interpretation.category || ""}
                      onChange={(e) => updateInterpretation({ category: e.target.value || null, subcategory: null })}
                    >
                      <option value="">{t("search.anyCategory")}</option>
                      {categories.map((c) => <option key={c.label} value={c.label}>{c.label}</option>)}
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">{t("search.ceiling")}</span>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={interpretation.maxPrice ?? ""}
                      placeholder={t("search.noCeiling")}
                      onChange={(e) => updateInterpretation({ maxPrice: e.target.value ? Number(e.target.value) : null })}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">{t("search.occasion")}</span>
                    <select
                      value={interpretation.occasions?.[0] || ""}
                      onChange={(e) => updateInterpretation({ occasions: e.target.value ? [e.target.value] : [] })}
                    >
                      <option value="">{t("search.anyOccasion")}</option>
                      {ALL_OCCASIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </label>
                </div>
                <div className="interp-add-row">
                  <span className="eyebrow">{t("search.addColour")}</span>
                  {ALL_COLOURS.slice(0, 8).map((c) => (
                    <Chip
                      key={c}
                      active={interpretation.colours?.includes(c)}
                      onClick={() =>
                        updateInterpretation({
                          colours: interpretation.colours?.includes(c)
                            ? interpretation.colours.filter((x) => x !== c)
                            : [...(interpretation.colours || []), c],
                        })
                      }
                    >
                      {c}
                    </Chip>
                  ))}
                </div>
                <div className="interp-add-row">
                  <span className="eyebrow">{t("search.exclude")}</span>
                  {["Red", "Pink", "Yellow", "Green", "Black"].map((c) => (
                    <Chip
                      key={c}
                      tone="danger"
                      active={interpretation.exclusions?.colours?.includes(c)}
                      onClick={() =>
                        updateInterpretation({
                          exclusions: {
                            colours: interpretation.exclusions?.colours?.includes(c)
                              ? interpretation.exclusions.colours.filter((x) => x !== c)
                              : [...(interpretation.exclusions?.colours || []), c],
                            terms: interpretation.exclusions?.terms || [],
                          },
                        })
                      }
                    >
                      {t("search.no")} {c}
                    </Chip>
                  ))}
                  {!["Red", "Pink", "Yellow", "Green", "Black"].includes(interpretation.exclusions?.colours?.[0]) && interpretation.exclusions?.colours?.length > 0 && (
                    <span className="muted small">{t("search.exclusionApplied")} {interpretation.exclusions.colours.join(", ")}</span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="results-toolbar">
            <div>
              <b>{t("search.piecesPattern").replace("{n}", String(displayList.length)).replace("{q}", query || t("search.yourReference"))}</b>
              <span>
                {t("search.rankedPattern")
                  .replace("{a}", result.weights.image > 0 ? t("search.rankedVisual") : t("search.rankedBrief"))
                  .replace("{ms}", String(duration))
                  .replace("{n}", String(sumExcluded(result.excluded)))}
              </span>
            </div>
            <div className="results-toolbar-actions">
              <button type="button" className="filter-trigger mobile-only" onClick={() => setFilterOpen(true)}>
                <SlidersHorizontal size={15} /> {t("search.filters")}
              </button>
              <label className="sort-control">
                <span>{t("search.sort")}</span>
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  {SORT_OPTIONS.filter((s) => ["recommended", "price-low", "price-high", "rating", "new"].includes(s.id)).map((s) => (
                    <option key={s.id} value={s.id}>{t(`sort.${s.id}`, s.label)}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {extraChips.length > 0 && (
            <div className="active-chips">
              {extraChips.map((c) => <Chip key={c.key} active onRemove={c.onRemove}>{c.label}</Chip>)}
              <button type="button" className="clear-all" onClick={() => setExtraFilters(emptyFilters)}>{t("search.clearAll")}</button>
            </div>
          )}

          <div className="search-results-layout">
            <aside className="listing-sidebar desktop-only">
              <div className="filter-head"><b>{t("search.refine")}</b></div>
              <FilterPanel facets={facets} filters={extraFilters} setFilters={setExtraFilters} hide={["fabric"]} />
            </aside>
            <div>
              {displayList.length === 0 ? (
                <div className="no-results">
                  <EmptyState
                    icon={<SearchIcon size={20} />}
                    title={t("search.emptyTitle")}
                    body={t("search.emptyBody")}
                    action={<Btn variant="dark" onClick={() => updateInterpretation({ maxPrice: null, category: null, subcategory: null, exclusions: { colours: [], terms: [] } })}>{t("search.widen")}</Btn>}
                  />
                  <div className="exclusion-breakdown">
                    <span className="eyebrow">{t("search.whyExcluded")}</span>
                    <div>
                      <span><b>{result.excluded.price}</b> {t("search.overBudget")}</span>
                      <span><b>{result.excluded.category}</b> {t("search.anotherCategory")}</span>
                      <span><b>{result.excluded.gender || 0}</b> {t("search.anotherDepartment")}</span>
                      <span><b>{result.excluded.colour}</b> {t("search.excludedColour")}</span>
                      <span><b>{result.excluded.stock}</b> {t("search.outOfStock")}</span>
                    </div>
                  </div>
                  {result.excluded.price > 0 && interpretation.maxPrice && (
                    <div className="budget-nudge">
                      <p>{t("search.closestPattern").replace("{amount}", money(interpretation.maxPrice))}</p>
                      <div className="product-grid cols-3">
                        {products
                          .filter((p) => p.status === "live" && p.price > interpretation.maxPrice)
                          .sort((a, b) => a.price - b.price)
                          .slice(0, 3)
                          .map((p) => <ProductCard key={p.id} product={p} />)}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="match-signals">
                    {displayList.slice(0, 1).map((p) => (
                      <p key={p.id}>
                        <Sparkles size={13} /> {t("search.strongest")} {signalMap[p.id]?.join(", ") || t("search.yourConstraints")}.
                        {interpretation.coloursFromImage ? ` ${t("search.colourFromImage")}` : ""}
                      </p>
                    ))}
                  </div>
                  <div className="product-grid cols-3 search-grid">
                    {displayList.map((p) => (
                      <div className="search-card-wrap" key={p.id}>
                        <ProductCard product={p} />
                        {signalMap[p.id]?.length > 0 && (
                          <div className="card-signals">
                            {signalMap[p.id].map((s) => <span key={s}>{s}</span>)}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
              <div className="search-trust-note">
                <InfoNote tone="soft" icon={<Sparkles size={14} />} title={t("search.aboutResults")}>
                  {t("search.aboutResultsBody")}
                </InfoNote>
              </div>
            </div>
          </div>

          <div className="search-again">
            <p>{t("search.notQuite")}</p>
            <div>
              <button type="button" className="btn btn-outline" onClick={() => { setQuery("a relaxed linen co-ord under ₹3,000"); }}>
                {t("search.relatedBrief")}
              </button>
              <button type="button" className="btn btn-ghost" onClick={reset}>{t("search.startOver")}</button>
            </div>
          </div>
        </section>
      )}

      {phase === "idle" && !result && (
        <section className="zero-state-search">
          <div className="zero-art">
            <img src="/images/velora-reference.jpg" alt="" loading="lazy" />
            <span>{t("search.refImage")}</span>
          </div>
          <div>
            <span className="eyebrow">{t("search.notSure")}</span>
            <h2>{t("search.zeroTitle")}<br /><em>{t("search.zeroAccent")}</em></h2>
            <p>{t("search.zeroBody")}</p>
            <div className="zero-actions">
              <button type="button" className="btn btn-dark" onClick={() => fileRef.current?.click()}><Camera size={16} /> {t("search.uploadRef")}</button>
              <Link to="/shop" className="btn btn-outline">{t("search.browseInstead")} <ArrowRight size={15} /></Link>
            </div>
            {fitProfile && (
              <p className="fit-on-note"><Check size={13} /> {t("search.fitActive")}</p>
            )}
          </div>
        </section>
      )}

      <Drawer open={filterOpen} onClose={() => setFilterOpen(false)} title={t("search.refine")} side="bottom">
        <FilterPanel facets={facets} filters={extraFilters} setFilters={setExtraFilters} hide={["fabric"]} />
        <div className="drawer-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setExtraFilters(emptyFilters)}>{t("search.clearAll")}</button>
          <button type="button" className="btn btn-dark" onClick={() => setFilterOpen(false)}>{t("search.showPiecesPattern").replace("{n}", String(displayList.length))}</button>
        </div>
      </Drawer>
    </main>
  );
}

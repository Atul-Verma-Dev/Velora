import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowRight, SlidersHorizontal, X } from "lucide-react";
import { useApp } from "../store/AppStore.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { categories } from "../data/catalog.js";
import { activeFilterCount, applyFilters, buildFacets, emptyFilters, SORT_OPTIONS } from "../lib/filters.js";
import FilterPanel, { activeChips } from "../components/FilterPanel.jsx";
import ProductCard from "../components/ProductCard.jsx";
import { Breadcrumbs, Btn, Chip, Drawer, EmptyState } from "../components/ui.jsx";

// The URL is the single source of truth for filters, so Back from a product restores the
// exact view and any filtered list is shareable. Short keys keep links readable.
const ARRAY_KEYS = { gender: "gender", category: "category", subcategory: "subcategory", brands: "brand", sizes: "size", colours: "colour", occasions: "occasion", fabrics: "fabric", fits: "fit" };
const SCALAR_KEYS = { priceMin: "min", priceMax: "max", rating: "rating", discount: "discount" };

const defaultSort = (mode) => (mode === "new" ? "new" : "recommended");

const fromParams = (params, mode) => {
  const f = { ...emptyFilters };
  Object.entries(ARRAY_KEYS).forEach(([key, param]) => { f[key] = params.getAll(param).filter(Boolean); });
  Object.entries(SCALAR_KEYS).forEach(([key, param]) => { f[key] = params.get(param) || ""; });
  f.inStock = params.get("instock") === "1";
  const sort = params.get("sort");
  f.sort = SORT_OPTIONS.some((s) => s.id === sort) ? sort : defaultSort(mode);
  return f;
};

const toParams = (f, mode) => {
  const p = new URLSearchParams();
  Object.entries(ARRAY_KEYS).forEach(([key, param]) => (f[key] || []).forEach((v) => p.append(param, v)));
  Object.entries(SCALAR_KEYS).forEach(([key, param]) => { if (f[key]) p.set(param, f[key]); });
  if (f.inStock) p.set("instock", "1");
  if (f.sort && f.sort !== defaultSort(mode)) p.set("sort", f.sort);
  return p;
};

const TITLE_KEYS = {
  "Ethnic Wear": "listing.titleEthnic",
  "Western Wear": "listing.titleWestern",
  Footwear: "listing.titleFootwear",
  Accessories: "listing.titleAccessories",
};
const LEDE_KEYS = {
  "Ethnic Wear": "listing.ledeEthnic",
  "Western Wear": "listing.ledeWestern",
  Footwear: "listing.ledeFootwear",
  Accessories: "listing.ledeAccessories",
};

export default function Listing({ mode = "shop" }) {
  const { products, fitProfile } = useApp();
  const { t } = useLanguage();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => fromParams(params, mode), [params, mode]);
  const setFilters = useCallback(
    (next) => {
      const value = typeof next === "function" ? next(filters) : next;
      setParams(toParams({ ...emptyFilters, ...value }, mode), { replace: true, state: { keep: true } });
    },
    [filters, mode, setParams]
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [visible, setVisible] = useState(12);

  const live = useMemo(() => products.filter((p) => p.status === "live"), [products]);
  const isNew = mode === "new";
  const base = useMemo(
    () => (isNew ? live.filter((p) => p.addedDaysAgo <= 21) : live),
    [live, isNew]
  );
  const facets = useMemo(() => buildFacets(base), [base]);
  const results = useMemo(() => applyFilters(base, filters), [base, filters]);
  const count = activeFilterCount(filters);

  const paramKey = params.toString();
  useEffect(() => { setVisible(12); }, [paramKey]);

  const primary = isNew ? null : filters.category[0] || null;
  const gender = filters.gender.length === 1 ? filters.gender[0] : null;
  const heading = isNew
    ? t("listing.headingNew")
    : filters.subcategory.length === 1
    ? t(`filterSub.${filters.subcategory[0]}`, filters.subcategory[0])
    : gender && !primary
    ? t(`listing.heading${gender}`, `${gender}’s edit`)
    : primary
    ? t(TITLE_KEYS[primary], primary)
    : t("listing.headingAll");
  const lede = isNew
    ? t("listing.ledeNew")
    : LEDE_KEYS[primary]
    ? t(LEDE_KEYS[primary])
    : gender
    ? t("listing.ledeGender").replace("{gender}", t(`gender.${gender}`, gender).toLowerCase())
    : t("listing.ledeAll");
  const dept = categories.find((c) => c.label === primary);
  const subcategoryLinks = dept?.children || [];

  const toggleArray = (key, value) =>
    setFilters((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value] }));
  const clearAll = () => setFilters({ ...emptyFilters, sort: filters.sort });
  const chips = activeChips(filters, setFilters, facets, t);
  const styleLabel = results.length === 1 ? t("common.style") : t("common.styles");

  return (
    <main id="main" className="page-shell listing-page">
      <Breadcrumbs items={[{ label: t("bottomNav.home"), to: "/" }, { label: t("bottomNav.shop"), to: "/shop" }, { label: heading }]} />

      <header className="listing-head">
        <div>
          <span className="eyebrow">{isNew ? t("listing.justIn") : primary ? t("listing.collection") : t("listing.allProducts")}</span>
          <h1>{heading}</h1>
          <p>{lede}</p>
        </div>
        <div className="listing-head-meta">
          <span>{results.length} {t("common.styles")}</span>
          {fitProfile && <span className="fit-on">{t("listing.fitOn")}</span>}
        </div>
      </header>

      {(subcategoryLinks.length > 0 || filters.gender.length > 0) && (
        <div className="subcat-strip" aria-label={t("listing.browseTypes")}>
          {filters.gender.length === 1 && (
            <Chip active={!filters.category.length} onClick={() => setFilters((f) => ({ ...f, category: [], subcategory: [] }))}>
              {t("listing.all")} {t(`gender.${filters.gender[0]}`, filters.gender[0])}
            </Chip>
          )}
          {(subcategoryLinks.length ? subcategoryLinks : facets.subcategories.map((s) => s.value)).map((link) => (
            <Chip
              key={link}
              active={filters.subcategory.includes(link)}
              onClick={() => toggleArray("subcategory", link)}
            >
              {t(`filterSub.${link}`, link)}
            </Chip>
          ))}
        </div>
      )}

      <div className="listing-toolbar">
        <button type="button" className="filter-trigger mobile-only" onClick={() => setDrawerOpen(true)}>
          <SlidersHorizontal size={16} /> {t("listing.filters")} {count > 0 && <i>{count}</i>}
        </button>
        <span className="toolbar-count">
          {results.length} {styleLabel}
          {filters.subcategory.length
            ? ` ${t("listing.of")} ${filters.subcategory.map((s) => t(`filterSub.${s}`, s)).join(", ")}`
            : ""}
        </span>
        <label className="sort-control">
          <span>{t("listing.sortBy")}</span>
          <select value={filters.sort} onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))} aria-label={t("listing.sortAria")}>
            {SORT_OPTIONS.map((s) => <option key={s.id} value={s.id}>{t(`sort.${s.id}`, s.label)}</option>)}
          </select>
        </label>
      </div>

      {chips.length > 0 && (
        <div className="active-chips">
          {chips.map((c) => <Chip key={c.key} active onRemove={c.onRemove}>{c.label}</Chip>)}
          <button type="button" className="clear-all" onClick={clearAll}>{t("listing.clearAll")}</button>
        </div>
      )}

      <div className="listing-layout">
        <aside className="listing-sidebar desktop-only" aria-label={t("filters.aria")}>
          <div className="filter-head">
            <b>{t("listing.filters")}</b>
            {count > 0 && <button type="button" onClick={clearAll}>{t("listing.clearAll")} ({count})</button>}
          </div>
          <FilterPanel facets={facets} filters={filters} setFilters={setFilters} />
        </aside>

        <div className="listing-results">
          {results.length === 0 ? (
            <EmptyState
              icon={<X size={22} />}
              title={t("listing.emptyTitle")}
              body={t("listing.emptyBody")}
              action={<Btn variant="dark" onClick={clearAll}>{t("listing.clearFilters")}</Btn>}
            />
          ) : (
            <>
              <div className="product-grid cols-4 listing-grid">
                {results.slice(0, visible).map((p) => <ProductCard key={p.id} product={p} />)}
              </div>
              {visible < results.length && (
                <div className="load-more">
                  <p>{t("listing.showing")} {Math.min(visible, results.length)} {t("listing.of")} {results.length}</p>
                  <Btn variant="outline" onClick={() => setVisible((v) => v + 12)} iconRight={<ArrowRight size={15} />}>
                    {t("listing.loadMore")}
                  </Btn>
                </div>
              )}
            </>
          )}

          {!isNew && results.length > 0 && (
            <div className="listing-note">
              <span className="eyebrow">{t("listing.buyingNote")}</span>
              <p>{t("listing.buyingNoteBody")}</p>
            </div>
          )}
        </div>
      </div>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={t("listing.drawerTitle")}
        side="bottom"
        footer={
          <div className="drawer-actions">
            <button type="button" className="btn btn-ghost" onClick={clearAll}>{t("listing.clearAll")}</button>
            <button type="button" className="btn btn-dark" onClick={() => setDrawerOpen(false)}>
              {t("listing.show")} {results.length} {t("common.styles")}
            </button>
          </div>
        }
      >
        <label className="sort-control mobile-sort">
          <span>{t("listing.sortBy")}</span>
          <select value={filters.sort} onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))}>
            {SORT_OPTIONS.map((s) => <option key={s.id} value={s.id}>{t(`sort.${s.id}`, s.label)}</option>)}
          </select>
        </label>
        <FilterPanel facets={facets} filters={filters} setFilters={setFilters} />
      </Drawer>
    </main>
  );
}

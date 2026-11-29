import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle, ArrowRight, ArrowUpRight, BadgeCheck, Camera, Check, ChevronDown, Heart,
  Maximize2, Minus, Package, Plus, Ruler, ScanFace, Send, ShieldCheck, ShoppingBag, Sparkles,
  Star, Store, ThumbsUp, Truck, ZoomIn,
} from "lucide-react";
import { useApp } from "../store/AppStore.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { stockForSize } from "../data/catalog.js";
import { discountPct, findProduct, money, pincodeEta, productPath } from "../lib/format.js";
import { fitProfileFor, garmentSpec, sizeChart } from "../lib/fit.js";
import { fitRecommend, backendEnabled as fitBackendEnabled } from "../lib/api/fit.js";
import { reviewSummary } from "../data/reviews.js";
import { createReview, listReviews, reviewsBackendEnabled } from "../lib/api/reviews.js";
import ProductCard from "../components/ProductCard.jsx";
import {
  Accordion, Badge, Breadcrumbs, Btn, Chip, EmptyState, Field, InfoNote, Modal, RatingPill,
  SectionHead, Stars, StatusPill,
} from "../components/ui.jsx";

const firstAvailableSize = (product) =>
  product?.sizes?.find((s) => stockForSize(product, s) > 0) || product?.sizes?.[0] || "";

// Stored values stay English (they are the review data contract); only the
// labels shown to the shopper are translated.
const FIT_OPTIONS = [
  ["Very tight", "pdp.veryTight"],
  ["Slightly tight", "pdp.slightlyTight"],
  ["Just right", "pdp.justRight"],
  ["Slightly loose", "pdp.slightlyLoose"],
  ["Very loose", "pdp.veryLoose"],
];

function ReviewForm({ product, onSaved }) {
  const { addReview, notify, user } = useApp();
  const { t } = useLanguage();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [fit, setFit] = useState("Just right");
  const [sizeWorn, setSizeWorn] = useState(product.sizes[0]);
  const [anonymous, setAnonymous] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const clearPhoto = () => {
    setPhoto(null);
    setPreview("");
  };

  const pickPhoto = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError(t("pdp.photoType"));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError(t("pdp.photoSize"));
      return;
    }
    setError("");
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (body.trim().length < 12) {
      setError(t("pdp.reviewTooShort"));
      return;
    }
    setError("");
    setSaving(true);
    try {
      let saved = null;
      if (reviewsBackendEnabled()) {
        saved = await createReview(
          {
            sku: product.id,
            rating,
            title,
            body,
            user_id: user.id,
            author_name: user.name,
            fit,
            size_worn: sizeWorn,
            anonymous,
          },
          photo,
        );
      }
      // Mirror into the local store so "Your reviews" in the account lists it too.
      addReview(product.id, {
        id: saved?.id,
        rating,
        title,
        body,
        fit,
        sizeWorn,
        anonymous,
        photo: saved?.photo || "",
        status: saved ? "approved" : "pending",
        silent: true,
      });
      notify(t(saved ? "pdp.reviewSaved" : "pdp.reviewPending"));
      setTitle("");
      setBody("");
      clearPhoto();
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="review-form" onSubmit={submit}>
      <div className="review-form-head">
        <b>{t("pdp.writeHead")}</b>
        <span>{t("pdp.publishedAfterModeration")}</span>
      </div>
      <div className="rating-picker" role="group" aria-label={t("pdp.yourRating")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} aria-label={`${n} ${n > 1 ? t("pdp.starsPlural") : t("pdp.stars")}`} aria-pressed={rating >= n} onClick={() => setRating(n)}>
            <Star size={20} fill={rating >= n ? "currentColor" : "none"} />
          </button>
        ))}
        <span>{rating} / 5</span>
      </div>
      <div className="form-row">
        <Field label={t("pdp.sizeWorn")}>
          <select value={sizeWorn} onChange={(e) => setSizeWorn(e.target.value)}>
            {product.sizes.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label={t("pdp.howFit")}>
          <select value={fit} onChange={(e) => setFit(e.target.value)}>
            {FIT_OPTIONS.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
          </select>
        </Field>
      </div>
      <Field label={t("pdp.reviewTitle")}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("pdp.reviewTitlePlaceholder")} maxLength={80} />
      </Field>
      <Field label={t("pdp.yourReview")} required error={error} hint={t("pdp.reviewHint")}>
        <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("pdp.reviewPlaceholder")} maxLength={1200} />
      </Field>
      <div className="review-photo-field">
        <div className="review-photo-head">
          <b>{t("pdp.attachPhoto")}</b>
          <small>{t("pdp.attachPhotoHint")}</small>
        </div>
        {preview ? (
          <div className="review-photo-preview">
            <img src={preview} alt={t("pdp.attachPhoto")} />
            <button type="button" className="review-photo-remove" onClick={clearPhoto}>
              {t("pdp.removePhoto")}
            </button>
          </div>
        ) : (
          <label className="review-photo-drop">
            <Camera size={16} />
            <span>{t("pdp.attachPhoto")}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={pickPhoto}
            />
          </label>
        )}
      </div>
      <label className="check-inline">
        <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
        <span>{t("pdp.postAnon")}</span>
      </label>
      <button type="submit" className="btn btn-dark" disabled={saving}>
        {saving ? t("pdp.saving") : t("pdp.submitReview")} <Send size={14} />
      </button>
    </form>
  );
}

export default function Product() {
  const { id } = useParams();
  const nav = useNavigate();
  const {
    products, reviews, addToCart, toggleWish, wishlist, fitProfile, markViewed,
    flagReview, sellerRespond, notify, user,
  } = useApp();
  const { t, tr } = useLanguage();
  const product = findProduct(products, id);

  const [size, setSize] = useState(() => firstAvailableSize(product));
  const [activeView, setActiveView] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [sizeGuide, setSizeGuide] = useState(false);
  const [pincode, setPincode] = useState("");
  const [eta, setEta] = useState("");
  const [qty, setQty] = useState(1);
  const [reviewFilter, setReviewFilter] = useState("all");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [flagOpen, setFlagOpen] = useState(false);
  const [flagReason, setFlagReason] = useState("Spam or promotional content");
  const [backendFitLoading, setBackendFitLoading] = useState(false);
  const [backendFitError, setBackendFitError] = useState(null);
  const [backendFitResult, setBackendFitResult] = useState(null);
  const [remoteReviews, setRemoteReviews] = useState([]);
  const [reviewReload, setReviewReload] = useState(0);

  const productId = product?.id;
  useEffect(() => {
    // Only when the shopper lands on a different piece — a stock or price update must not reset their size.
    setSize(firstAvailableSize(product));
    setActiveView(0);
    setQty(1);
    setEta("");
    setZoom(false);
    if (productId) markViewed(productId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, markViewed]);

  // Published reviews live in the backend. Seeded demo reviews stay in the local
  // store, and a review this shopper just posted is mirrored into it too.
  useEffect(() => {
    if (!productId || !reviewsBackendEnabled()) {
      setRemoteReviews([]);
      return;
    }
    let cancelled = false;
    listReviews(productId)
      .then((items) => { if (!cancelled) setRemoteReviews(items); })
      .catch(() => { if (!cancelled) setRemoteReviews([]); });
    return () => { cancelled = true; };
  }, [productId, reviewReload]);

  // Fetch a backend fit recommendation when backend mode is explicitly enabled.
  useEffect(() => {
    if (!fitBackendEnabled() || !fitProfile || !product) {
      setBackendFitResult(null);
      setBackendFitError(null);
      return;
    }
    let cancelled = false;
    setBackendFitLoading(true);
    setBackendFitError(null);
    const profile = {
      height: Number(fitProfile.height) || 170,
      weight: Number(fitProfile.weight) || 68,
      shape: fitProfile.shape,
      anchor_brand: fitProfile.anchorBrand,
      usual_size: fitProfile.usualSize,
      fit_preference: fitProfile.fitPreference,
      mode: fitProfile.mode || "fast",
      measurements: fitProfile.measurements || null,
    };
    fitRecommend(product.id, profile)
      .then((data) => {
        if (!cancelled) {
          setBackendFitResult(data?.recommendation || null);
          setBackendFitLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setBackendFitError(err.message);
          setBackendFitLoading(false);
        }
      });
    return () => { cancelled = true; };
  }, [fitBackendEnabled(), fitProfile, product]);

  if (!product) {
    return (
      <main id="main" className="page-shell">
        <EmptyState
          icon={<Package size={22} />}
          title={t("pdp.notFoundTitle")}
          body={t("pdp.notFoundBody")}
          action={<Btn to="/shop" variant="dark">{t("pdp.browseCatalogue")}</Btn>}
        />
      </main>
    );
  }

  const localReviews = reviews[product.id] || [];
  const remoteUserIds = new Set(remoteReviews.map((r) => r.userId).filter(Boolean));
  // Remote copies win over the local mirror of the same shopper's review.
  const approved = [
    ...remoteReviews,
    ...localReviews.filter(
      (r) => r.status === "approved" && !(r.userId && remoteUserIds.has(r.userId)),
    ),
  ];
  const summary = reviewSummary(approved);
  // Use the computed review average as the display rating when the catalogue
  // rating is a placeholder (backend-loaded products have no rating column).
  const displayRating = product.rating > 0 ? product.rating : summary?.average || product.rating;
  const off = discountPct(product.price, product.mrp);
  const wished = wishlist.includes(product.id);
  const sizeStock = stockForSize(product, size);
  const fit = fitBackendEnabled() ? backendFitResult : fitProfileFor(product, fitProfile);
  const chart = sizeChart(product);
  const seller = product.sellerName;
  const alreadyReviewed =
    remoteReviews.some((r) => r.userId === user.id) ||
    localReviews.some((r) => r.userId === user.id || (!r.userId && r.name === user.name));
  const ratingBuckets = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: approved.filter((r) => r.rating === star).length,
  }));
  const fitConsensus = approved.reduce((acc, r) => {
    acc[r.fit] = (acc[r.fit] || 0) + 1;
    return acc;
  }, {});
  const related = products
    .filter((p) => p.status === "live" && p.id !== product.id && (p.category === product.category || p.brand === product.brand))
    .slice(0, 4);

  const views = [
    { label: t("pdp.front"), style: {} },
    { label: t("pdp.detail"), style: { transform: "scale(1.7)", transformOrigin: "50% 35%" } },
    { label: t("pdp.fabricView"), style: { transform: "scale(2.1)", transformOrigin: "65% 65%" } },
  ];

  const runPincode = (e) => {
    e.preventDefault();
    const result = pincodeEta(pincode);
    setEta(result || t("pdp.invalidPincode"));
  };

  const add = () => {
    if (!sizeStock) {
      notify(t("pdp.selectSizeShort"), "error");
      return;
    }
    addToCart(product, size, qty);
  };
  const buyNow = () => {
    if (!sizeStock) {
      notify(t("pdp.selectSizeShort"), "error");
      return;
    }
    if (addToCart(product, size, qty)) nav("/checkout");
  };

  const filterReviews = approved.filter((r) => {
    if (reviewFilter === "all") return true;
    if (reviewFilter === "photos") return Boolean(r.photo);
    if (reviewFilter === "critical") return r.rating <= 3;
    return true;
  });

  return (
    <main id="main" className="page-shell product-page">
      <Breadcrumbs
        items={[
          { label: t("bottomNav.home"), to: "/" },
          { label: product.gender === "Men" ? t("gender.Men") : product.gender === "Women" ? t("gender.Women") : t("bottomNav.shop"), to: `/shop?gender=${product.gender}` },
          { label: product.category, to: `/shop?category=${encodeURIComponent(product.category)}` },
          { label: tr(product.name) },
        ]}
      />

      <div className="product-layout">
        <section className="gallery" aria-label={t("pdp.imagesAria")}>
          <div className={`gallery-main${zoom ? " zoomed" : ""}`}>
            <button type="button" className="gallery-image-btn" onClick={() => setLightbox(true)} aria-label={t("pdp.openImage")}>
              <img
                src={product.image}
                alt={`${product.name} — ${views[activeView].label}`}
                style={views[activeView].style}
                width="800"
                height="1066"
              />
            </button>
            <div className="gallery-tools">
              <button type="button" onClick={() => setZoom((z) => !z)} aria-pressed={zoom} title={t("pdp.toggleZoom")}>
                <ZoomIn size={16} /> {t("pdp.zoom")}
              </button>
              <button type="button" onClick={() => setLightbox(true)} title={t("pdp.expand")}>
                <Maximize2 size={15} />
              </button>
            </div>
            <div className="gallery-thumbs">
              {views.map((v, i) => (
                <button
                  key={v.label}
                  type="button"
                  className={activeView === i ? "active" : ""}
                  onClick={() => setActiveView(i)}
                  aria-label={`${t("pdp.show")} ${v.label} ${t("pdp.view")}`}
                  aria-pressed={activeView === i}
                >
                  <img src={product.image} alt="" style={v.style} />
                  <span>{v.label}</span>
                </button>
              ))}
            </div>
            <p className="gallery-caption">{t("pdp.reference")} {product.id} · {seller}</p>
          </div>
        </section>

        <section className="product-info">
          <div className="product-brand-line">
            <Link to={`/shop?brand=${encodeURIComponent(product.brand)}`} className="product-brand">{product.brand}</Link>
            <span className="product-sku">SKU {product.id}</span>
          </div>
          <h1>{tr(product.name)}</h1>
          <div className="product-rating-line">
            <RatingPill value={displayRating} count={product.reviewCount} />
            <a href="#reviews">{t("pdp.ratingsPattern").replace("{n}", String(product.reviewCount)).replace("{m}", String(reviewSummary(reviews[product.id])?.count || 0))}</a>
            <span className="product-gender">{t(`gender.${product.gender}`, product.gender)}</span>
          </div>

          <div className="price-block">
            <div className="price-line">
              <b>{money(product.price)}</b>
              {product.mrp > product.price && <del>{money(product.mrp)}</del>}
              {off > 0 && <span className="off">{off}{t("card.off")}</span>}
            </div>
            <p className="tax-line">{t("pdp.inclusive")}</p>
            <div className="offer-line">
              <Sparkles size={13} />
              <span>{t("pdp.offerPre")} <b>VELORA10</b> {t("pdp.offerPost")}</span>
            </div>
          </div>

          <div className="variant-block">
            <div className="variant-head">
              <b>{t("pdp.colour")}</b>
              <span>{tr(product.color)}</span>
            </div>
            <div className="colour-swatches">
              <button type="button" className="swatch active" title={product.color} aria-label={product.color} aria-pressed="true">
                <span style={{ background: product.colorHex }} />
              </button>
              <small>{t("pdp.oneColourway")}</small>
            </div>

            <div className="variant-head size-head">
              <b>{t("pdp.selectSize")}</b>
              <button type="button" className="text-link" onClick={() => setSizeGuide(true)}>
                <Ruler size={13} /> {t("pdp.sizeGuide")}
              </button>
            </div>
            <div className="size-options">
              {product.sizes.map((s) => {
                const out = stockForSize(product, s) === 0;
                return (
                  <button
                    key={s}
                    type="button"
                    className={`${size === s ? "selected" : ""}${out ? " sold-out" : ""}`}
                    onClick={() => {
                      setSize(s);
                      setQty((q) => Math.min(q, Math.max(1, stockForSize(product, s))));
                    }}
                    aria-pressed={size === s}
                    aria-label={`${t("pdp.size")} ${s}${out ? ` (${t("card.outOfStock")})` : ""}`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
            {fitProfile && fit?.ranked?.length > 0 && (
              <p className="fit-hint-inline">
                <Ruler size={13} /> {t("pdp.fitSuggests")} <b>{fit.size}</b>.{" "}
                {size !== fit.size && <button type="button" onClick={() => setSize(fit.size)}>{t("pdp.use")} {fit.size}</button>}
              </p>
            )}
            {fitBackendEnabled() && backendFitLoading && (
              <p className="fit-hint-inline"><Ruler size={13} /> {t("pdp.fetchingFit")}</p>
            )}
            {fitBackendEnabled() && backendFitError && !backendFitLoading && (
              <p className="fit-hint-inline is-error"><Ruler size={13} /> {t("pdp.fitUnavailable")}: {backendFitError}</p>
            )}
            <div className="stock-line">
              {sizeStock > 0 ? (
                <span className={sizeStock <= 3 ? "stock-low" : "stock-good"}><i />{sizeStock <= 3
                  ? t("pdp.onlyLeftInPattern").replace("{n}", String(sizeStock)).replace("{size}", size)
                  : t("pdp.inStockPattern").replace("{n}", String(sizeStock)).replace("{size}", size)}</span>
              ) : (
                <span className="stock-out"><i />{t("pdp.outOfStockPattern").replace("{size}", size)}</span>
              )}
              <span>{t("pdp.shipsFrom")} {product.sellerName.split(" ")[0]}</span>
            </div>
          </div>

          <div className="fit-card">
            <div className="fit-card-head">
              <span className="fit-card-icon"><Ruler size={17} /></span>
              <div>
                <b>{t("pdp.fitTitle")}</b>
                <small>{fit
                  ? `${t(`confidence.${fit.confidence}`, fit.confidence)} · ${t("pdp.fitBasedOn")} ${fitProfile.mode === "precision" ? t("pdp.measurements") : t("pdp.fastPathProfile")}`
                  : t("pdp.seeHowSits")}</small>
              </div>
              <Badge tone="soft">{t("pdp.beta")}</Badge>
            </div>
            {fit ? (
              <>
                <div className="fit-zone-row">
                  {fit.zones.map((z) => (
                    <span key={z.zone} className={`fit-zone tone-${z.tone}`}>
                      <small>{z.zone}</small><b>{z.fit}</b>
                    </span>
                  ))}
                </div>
                <p className="fit-explain">{fit.explanation}</p>
                <div className="fit-actions">
                  <Link to="/fit" className="text-link">{t("pdp.editFit")} <ArrowUpRight size={13} /></Link>
                  <span className="fit-disclaimer">{t("pdp.estimate")}</span>
                </div>
              </>
            ) : (
              <>
                <p className="fit-explain">{t("pdp.fitExplain")}</p>
                <div className="fit-actions">
                  <Btn to="/fit" variant="outline" size="sm" icon={<Ruler size={14} />}>{t("pdp.findMyFit")}</Btn>
                  <button type="button" className="text-link" onClick={() => setSizeGuide(true)}>{t("pdp.compare")}</button>
                </div>
              </>
            )}
          </div>

          <div className="quantity-line">
            <div className="qty-control" aria-label={t("pdp.quantity")}>
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label={t("pdp.decrease")}><Minus size={14} /></button>
              <span aria-live="polite">{qty}</span>
              <button type="button" onClick={() => setQty((q) => Math.min(sizeStock || 1, q + 1))} aria-label={t("pdp.increase")}><Plus size={14} /></button>
            </div>
            <span className="qty-note">{t("pdp.maxPerOrderPattern").replace("{n}", String(Math.max(1, sizeStock)))}</span>
          </div>

          <div className="product-actions">
            <button type="button" className="btn btn-dark btn-wide" onClick={add} disabled={!sizeStock}>
              <ShoppingBag size={17} /> {t("product.addToBag")}
            </button>
            <button type="button" className="btn btn-accent" onClick={buyNow} disabled={!sizeStock}>
              {t("product.buyNow")}
            </button>
            <button
              type="button"
              className={`wish-large${wished ? " active" : ""}`}
              onClick={() => toggleWish(product.id)}
              aria-label={wished ? t("product.removeFromWishlist") : t("product.saveToWishlist")}
              aria-pressed={wished}
            >
              <Heart size={18} fill={wished ? "currentColor" : "none"} />
            </button>
          </div>

          <div className="delivery-check">
            <div className="delivery-check-head"><Truck size={16} /><b>{t("pdp.deliveryTitle")}</b></div>
            <form onSubmit={runPincode} className="pincode-form">
              <label htmlFor="pincode">{t("pdp.pincode")}</label>
              <input
                id="pincode"
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder={t("pdp.pincodePlaceholder")}
                inputMode="numeric"
                maxLength={6}
              />
              <button type="submit">{t("pdp.check")}</button>
            </form>
            {eta && <p className={`pincode-result${eta.includes("valid") ? " error" : ""}`}>{eta}</p>}
            <ul className="delivery-facts">
              <li><Truck size={14} /> {t("pdp.freeDelivery")}</li>
              <li><ShieldCheck size={14} /> {t("pdp.returns")}</li>
              <li><Store size={14} /> {t("pdp.soldBy")} <Link to={`/shop?brand=${encodeURIComponent(product.brand)}`}>{seller}</Link> · {t("pdp.kyc")}</li>
            </ul>
          </div>

          <div className="trust-inline">
            <span><BadgeCheck size={15} /> {t("pdp.authentic")}</span>
            <span><Package size={15} /> {t("pdp.packaging")}</span>
            <span><Check size={15} /> {t("pdp.quality")}</span>
          </div>
        </section>
      </div>

      <section className="product-details">
        <Accordion
          items={[
            {
              id: "details",
              title: t("pdp.specTitle"),
              content: (
                <div className="spec-layout">
                  <p className="spec-description">{tr(product.description)}</p>
                  <dl className="spec-table">
                    {[
                      [t("spec.fabric"), tr(product.fabric)],
                      [t("spec.pattern"), tr(product.pattern)],
                      [t("spec.neckline"), tr(product.neckline)],
                      [t("spec.sleeve"), tr(product.sleeve)],
                      [t("spec.fit"), tr(product.fit)],
                      [t("spec.length"), tr(product.length)],
                      [t("spec.occasion"), product.occasion.map((o) => tr(o)).join(", ")],
                      [t("spec.colour"), tr(product.color)],
                      [t("spec.care"), tr(product.care)],
                      [t("spec.origin"), tr(product.origin)],
                      [t("spec.seller"), seller],
                    ].map(([k, v]) => (
                      <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                    ))}
                  </dl>
                </div>
              ),
            },
            {
              id: "size",
              title: t("pdp.sizeChartTitle"),
              content: (
                <div className="size-chart-block">
                  <div className="measure-table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>{chart.headers.map((h) => <th key={h}>{h}</th>)}</tr>
                      </thead>
                      <tbody>
                        {chart.rows.map((row, i) => (
                          <tr key={i} className={row[0] === size ? "selected-row" : ""}>
                            {row.map((cell, j) => <td key={j}>{cell}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="chart-note">{chart.note} {t("pdp.chartNotePattern").replace("{size}", product.sizes[Math.min(2, product.sizes.length - 1)])} {garmentSpec(product, size).note}</p>
                </div>
              ),
            },
            {
              id: "delivery",
              title: t("pdp.deliveryAccordion"),
              content: (
                <div className="policy-copy">
                  <p>{t("pdp.deliveryP1")}</p>
                  <p>{t("pdp.deliveryP2")}</p>
                  <p>{t("pdp.deliveryP3")}</p>
                </div>
              ),
            },
            {
              id: "seller",
              title: t("pdp.aboutSeller"),
              content: (
                <div className="seller-block">
                  <span className="seller-mark">{seller.slice(0, 1)}</span>
                  <div>
                    <b>{seller}</b>
                    <small>{t("pdp.partnerSince")} · {product.origin}</small>
                    <p>{product.brand} {t("pdp.sellerBody")}</p>
                  </div>
                </div>
              ),
            },
          ]}
        />
      </section>

      <section id="reviews" className="reviews-section">
        <SectionHead eyebrow={t("pdp.reviewsEyebrow")} title={<>{t("pdp.reviewsTitle")} <em>{t("pdp.reviewsAccent")}</em></>} />
        <div className="reviews-layout">
          <aside className="review-summary-card">
            <div className="review-score">
              <b>{displayRating?.toFixed(1) || "—"}</b>
              <span><Stars value={displayRating} size={15} /><small>{t("pdp.ratingsShortPattern").replace("{n}", String(product.reviewCount)).replace("{m}", String(approved.length))}</small></span>
            </div>
            <div className="rating-bars">
              {ratingBuckets.map((b) => (
                <div key={b.star}>
                  <span>{b.star}★</span>
                  <div><i style={{ width: `${approved.length ? (b.count / approved.length) * 100 : 0}%` }} /></div>
                  <small>{b.count}</small>
                </div>
              ))}
            </div>
            {Object.keys(fitConsensus).length > 0 && (
              <div className="fit-consensus">
                <span className="eyebrow">{t("pdp.fitFeedback")}</span>
                <div className="consensus-row">
                  {Object.entries(fitConsensus).sort((a, b) => b[1] - a[1]).map(([label, n]) => (
                    <span key={label}><b>{n}</b>{label}</span>
                  ))}
                </div>
              </div>
            )}
            <div className="verified-share">
              <BadgeCheck size={14} />
              <span>{t("pdp.verifiedPattern").replace("{a}", String(approved.filter((r) => r.verified).length)).replace("{b}", String(approved.length))}</span>
            </div>
          </aside>

          <div className="reviews-main">
            <div className="ai-summary">
              <div className="ai-summary-head">
                <span className="ai-badge"><Sparkles size={12} /> {t("pdp.aiSummary")}</span>
                <Badge tone="neutral">{t("pdp.demo")}</Badge>
              </div>
              {summary ? (
                <>
                  <p className="ai-summary-lede">
                    {t("pdp.aiLedePattern")
                      .replace("{n}", String(summary.count))
                      .replace("{range}", summary.range)
                      .replace("{desc}", summary.average >= 4.4 ? t("pdp.aiWellMade") : t("pdp.aiWellReceived"))
                      .replace("{fit}", Object.entries(fitConsensus).sort((a, b) => b[1] - a[1])[0]?.[0]?.toLowerCase() || t("pdp.justRight").toLowerCase())}
                  </p>
                  <div className="ai-themes">
                    {summary.praises.map((p) => <span key={p.label}><Check size={12} /> {p.label} ({p.count} {t("pdp.aiThemes")})</span>)}
                    {summary.concerns.map((c) => <span key={c} className="concern"><AlertCircle size={12} /> {c}</span>)}
                  </div>
                  <small className="ai-grounding">{t("pdp.aiGrounding")}</small>
                </>
              ) : (
                <p className="ai-summary-lede">{t("pdp.noSummary")}</p>
              )}
            </div>

            <div className="review-toolbar">
              <div className="review-filters">
                {[["all", "pdp.allReviews"], ["photos", "pdp.withPhotos"], ["critical", "pdp.critical"]].map(([k, labelKey]) => (
                  <Chip key={k} active={reviewFilter === k} onClick={() => setReviewFilter(k)}>{t(labelKey)}</Chip>
                ))}
              </div>
              {alreadyReviewed ? (
                <span className="review-eligibility">{t("pdp.reviewed")}</span>
              ) : (
                <Btn size="sm" variant="dark" onClick={() => setReviewOpen((o) => !o)} icon={<Star size={14} />}>
                  {t("pdp.writeReview")}
                </Btn>
              )}
            </div>

            {reviewOpen && !alreadyReviewed && (
              <ReviewForm
                product={product}
                onSaved={() => {
                  setReviewOpen(false);
                  setReviewReload((n) => n + 1);
                }}
              />
            )}

            {filterReviews.length === 0 ? (
              <EmptyState
                compact
                icon={<Star size={20} />}
                title={approved.length ? t("pdp.noReviewsMatch") : t("pdp.noReviews")}
                body={approved.length ? t("pdp.tryAll") : t("pdp.verifiedOnly")}
              />
            ) : (
              <div className="review-list">
                {filterReviews.map((r) => (
                  <article className="review-card" key={r.id}>
                    <div className="review-head">
                      <span className="review-avatar">{r.name.slice(0, 1)}</span>
                      <div>
                        <b>{r.name}</b>
                        <small>{r.date} · {t("pdp.sizeWornLower")} {r.sizeWorn || product.sizes[0]} · {t("pdp.fitLabel")} {r.fit}</small>
                      </div>
                      <span className="review-stars"><Stars value={r.rating} size={12} /></span>
                    </div>
                    <h3>{tr(r.title)}</h3>
                    <p>{tr(r.body)}</p>
                    {r.photo && <img className="review-photo" src={r.photo} alt={`Customer photo for ${product.name}`} loading="lazy" />}
                    <div className="review-foot">
                      {r.verified && <span className="verified"><BadgeCheck size={13} /> {t("pdp.verifiedPurchase")}</span>}
                      <button type="button" className="helpful"><ThumbsUp size={12} /> {t("pdp.helpful")} ({r.helpful})</button>
                      <button type="button" className="report" onClick={() => setFlagOpen(true)}>{t("pdp.report")}</button>
                    </div>
                    {r.response && <div className="seller-response"><b>{seller} {t("pdp.responded")}</b><p>{r.response}</p></div>}
                  </article>
                ))}
              </div>
            )}

            <div className="review-policy">
              <ShieldCheck size={15} />
              <p>{t("pdp.reviewPolicy")}</p>
            </div>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="related-section">
          <SectionHead
            eyebrow={t("pdp.keepExploring")}
            title={<>{t("pdp.similar")} <em>{t("pdp.similarAccent")}</em></>}
            action={<Link to={`/shop?category=${encodeURIComponent(product.category)}`} className="text-link">{t("pdp.shop")} {product.category.toLowerCase()} <ArrowRight size={14} /></Link>}
          />
          <div className="product-grid cols-4">
            {related.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      <div className="mobile-buy-bar">
        <div>
          <b>{money(product.price)}</b>
          <small>{sizeStock ? `${size} ${t("pdp.inStock")}` : t("pdp.selectSizeShort")}</small>
        </div>
        <button type="button" className="btn btn-dark" onClick={add} disabled={!sizeStock}>{t("product.addToBag")}</button>
        <button type="button" className={`wish-large${wished ? " active" : ""}`} onClick={() => toggleWish(product.id)} aria-label={t("header.wishlist")}>
          <Heart size={17} fill={wished ? "currentColor" : "none"} />
        </button>
      </div>

      <Modal open={sizeGuide} onClose={() => setSizeGuide(false)} title={`${t("pdp.sizeGuide")} — ${product.name}`}>
        <div className="measure-table-wrap">
          <table className="data-table">
            <thead><tr>{chart.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {chart.rows.map((row, i) => (
                <tr key={i} className={row[0] === size ? "selected-row" : ""}>
                  {row.map((cell, j) => <td key={j}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <InfoNote title={t("pdp.measureTitle")} tone="soft">
          <ul>
            <li>{t("pdp.measure1")}</li>
            <li>{t("pdp.measure2")}</li>
            <li>{t("pdp.measure3")}</li>
          </ul>
        </InfoNote>
        <p className="chart-note">{chart.note}</p>
        <Btn to="/fit" variant="dark" icon={<ScanFace size={15} />} className="mt-12">{t("pdp.personalised")}</Btn>
      </Modal>

      <Modal open={lightbox} onClose={() => setLightbox(false)} title={`${product.name} — ${views[activeView].label}`} wide>
        <div className="lightbox-image">
          <img src={product.image} alt={`${product.name}, enlarged ${views[activeView].label} view`} style={views[activeView].style} />
        </div>
        <div className="lightbox-thumbs">
          {views.map((v, i) => (
            <button key={v.label} type="button" className={activeView === i ? "active" : ""} onClick={() => setActiveView(i)}>{v.label}</button>
          ))}
        </div>
      </Modal>

      <Modal open={flagOpen} onClose={() => setFlagOpen(false)} title={t("pdp.reportTitle")}>
        <p className="modal-lede">{t("pdp.reportLede")}</p>
        <Field label={t("pdp.reason")}>
          <select value={flagReason} onChange={(e) => setFlagReason(e.target.value)}>
            {["Spam or promotional content", "Abusive or discriminatory language", "Shares personal information", "Not about this product", "Suspected fake review"].map((r, i) => <option key={r} value={r}>{t(`pdp.reason${i + 1}`)}</option>)}
          </select>
        </Field>
        <div className="modal-actions">
          <Btn variant="ghost" onClick={() => setFlagOpen(false)}>{t("pdp.cancel")}</Btn>
          <Btn
            variant="dark"
            onClick={() => {
              flagReview(product.id, approved[0]?.id, flagReason);
              setFlagOpen(false);
            }}
          >
            {t("pdp.sendReport")}
          </Btn>
        </div>
      </Modal>
    </main>
  );
}

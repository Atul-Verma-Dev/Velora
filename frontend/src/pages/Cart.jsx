import React, { useMemo, useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, Check, Heart, Minus, Package, Plus, ShieldCheck, ShoppingBag, Sparkles,
  Tag, Trash2, Truck, X,
} from "lucide-react";
import { useApp } from "../store/AppStore.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { stockForSize } from "../data/catalog.js";
import { completeTheLook } from "../lib/ctl.js";
import { shippingFor, FREE_SHIPPING_THRESHOLD, COUPON_MIN_BAG, couponValue, linePrice, money } from "../lib/format.js";
import { backendEnabled, fetchBundleRecommendations, acceptBundle } from "../lib/api/bundles.js";
import { Badge, Breadcrumbs, Btn, EmptyState, InfoNote, PageHead } from "../components/ui.jsx";

export default function Cart() {
  const { cart, products, updateQty, removeLine, moveToWishlist, addToCart, fitProfile, config, notify, coupon, setCoupon } = useApp();
  const { t, tr } = useLanguage();
  const nav = useNavigate();
  const [couponInput, setCouponInput] = useState("");
  const [dismissed, setDismissed] = useState([]);
  const [backendRecs, setBackendRecs] = useState(null);
  const [backendLoading, setBackendLoading] = useState(false);
  const [backendFailed, setBackendFailed] = useState(false);

  const lines = cart
    .map((l) => {
      const product = products.find((p) => p.id === l.productId);
      return product ? { ...l, product, unit: linePrice(l, product) } : null;
    })
    .filter(Boolean);
  const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);
  const itemCount = lines.reduce((s, l) => s + l.qty, 0);
  const couponDiscount = couponValue(coupon, subtotal);
  const blocked = lines.some((l) => l.product.status !== "live" || Math.min(l.product.stock, stockForSize(l.product, l.size)) < l.qty);
  const shipping = shippingFor(subtotal);
  const total = Math.max(0, subtotal - couponDiscount) + shipping;
  const savings = lines.reduce((s, l) => s + (l.product.mrp - l.unit) * l.qty, 0) + couponDiscount;

  // Fetch backend recommendations when the flag is enabled.
  useEffect(() => {
    if (!backendEnabled() || !lines.length) return;
    setBackendLoading(true);
    setBackendFailed(false);
    const cartItems = lines.map((l) => ({
      productId: l.productId,
      size: l.size,
      qty: l.qty,
    }));
    fetchBundleRecommendations(cartItems, subtotal, 3)
      .then((recs) => {
        setBackendRecs(recs || []);
        setBackendFailed(false);
      })
      .catch((err) => {
        console.warn("Backend recommendations unavailable, falling back to local logic:", err.message);
        setBackendFailed(true);
        // Do NOT replace valid local recommendations with an empty array.
        // Keep backendRecs null so the ctl memo falls back to local ctl.js.
      })
      .finally(() => setBackendLoading(false));
  }, [subtotal, lines]);

  const ctl = useMemo(() => {
    if (backendEnabled() && !backendFailed) {
      // Backend recommendations: merge with local product data for addToCart compatibility.
      return (backendRecs || [])
        .map((c) => {
          const localProduct = products.find((p) => p.id === c.product.id);
          const product = localProduct
            ? { ...localProduct, price: c.price, mrp: c.mrp }
            : c.product;
          return {
            product,
            size: c.size,
            compat: c.compat,
            price: c.price,
            mrp: c.mrp,
            saving: c.saving,
            reason: c.reason,
            tierLabel: c.tierLabel,
            stockAvailable: c.stockAvailable,
            recommendationId: c.recommendationId,
            _source: "backend",
          };
        })
        .filter((c) => !dismissed.includes(c.product.id));
    }
    return completeTheLook(products, cart, config, fitProfile).filter((c) => !dismissed.includes(c.product.id));
  }, [backendEnabled(), backendFailed, backendRecs, dismissed, products, cart, config, fitProfile]);

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      notify(t("cart.enterCode"), "error");
    } else if (code === "VELORA10" && subtotal >= COUPON_MIN_BAG) {
      setCoupon({ code });
      setCouponInput("");
      notify(t("cart.couponAppliedPattern").replace("{code}", code));
    } else if (code === "VELORA10") {
      notify(t("cart.couponNeedsValuePattern").replace("{code}", code).replace("{amount}", money(COUPON_MIN_BAG)), "error");
    } else {
      notify(t("cart.invalidCode"), "error");
    }
  };

  const addSuggestion = async (c) => {
    if (c._source === "backend") {
      const key = `${c.product.id}::${c.size}`;
      if (cart.some((l) => `${l.productId}::${l.size}` === key)) {
        notify(t("cart.alreadyInBag"), "error");
        return;
      }
      // Confirm the backend offer before adding it to the bag: this is the link
      // between the shopper UI and the stored Complete the Look event.
      if (c.recommendationId != null) {
        try {
          await acceptBundle(c.recommendationId);
        } catch (err) {
          notify(t("cart.confirmFailed"), "error");
          return;
        }
      }
      // Add through the store so stock, floor and one-per-order rules are enforced
      // in one place (its offer price is the same tier price the backend quoted).
      // The recommendation id must live on the cart line so checkout can send
      // offer_references and the order can redeem the acceptance.
      if (!addToCart(c.product, c.size, 1, { offer: true, recommendationId: c.recommendationId })) return;
      setDismissed((d) => [...d, c.product.id]);
      return;
    }
    if (!addToCart(c.product, c.size, 1, { offer: true })) return;
    setDismissed((d) => [...d, c.product.id]);
  };

  if (!lines.length) {
    return (
      <main id="main" className="page-shell cart-page">
        <Breadcrumbs items={[{ label: t("bottomNav.home"), to: "/" }, { label: t("cart.breadcrumbBag") }]} />
        <PageHead eyebrow={t("cart.selection")} title={t("cart.emptyTitle")} />
        <EmptyState
          icon={<ShoppingBag size={22} />}
          title={t("cart.emptyStateTitle")}
          body={t("cart.emptyStateBody")}
          action={<div className="empty-actions"><Btn to="/new" variant="dark">{t("cart.shopNew")}</Btn><Btn to="/search" variant="outline">{t("cart.visualSearch")}</Btn></div>}
        />
      </main>
    );
  }

  return (
    <main id="main" className="page-shell cart-page">
      <Breadcrumbs items={[{ label: t("bottomNav.home"), to: "/" }, { label: t("cart.breadcrumbBag") }]} />
      <PageHead
        eyebrow={t("cart.selection")}
        title={<>{t("cart.titleStart")} <em>{t("cart.titleAccent")}</em></>}
        caption={t("cart.piecesPattern").replace("{n}", String(itemCount)).replace("{lines}", String(lines.length))}
      />

      <div className="cart-layout">
        <div className="cart-main">
          <div className="cart-items">
            {lines.map((l) => {
              const key = `${l.productId}::${l.size}`;
              const available = Math.min(l.product.stock, stockForSize(l.product, l.size));
              const low = available <= 4 && available >= l.qty;
              const unavailable = l.product.status !== "live" || available < l.qty;
              return (
                <article className="cart-row" key={key}>
                  <Link to={`/product/${l.product.id}`} className="cart-thumb">
                    <img src={l.product.image} alt={l.product.name} />
                  </Link>
                  <div className="cart-info">
                    <span className="cart-brand">{l.product.brand}</span>
                    <Link to={`/product/${l.product.id}`} className="cart-name">{tr(l.product.name)}</Link>
                    <div className="cart-variants">
                      <span>{t("cart.size")} <b>{l.size}</b></span>
                      <span>{t("cart.colour")} <b>{l.product.color}</b></span>
                      <span>{t("cart.seller")} <b>{l.product.sellerName}</b></span>
                    </div>
                    <div className="cart-controls">
                      <div className="qty-control" aria-label={t("cart.qtyAriaPattern").replace("{name}", l.product.name)}>
                        <button type="button" onClick={() => updateQty(key, l.qty - 1)} disabled={l.qty <= 1} aria-label={t("cart.decrease")}><Minus size={13} /></button>
                        <span>{l.qty}</span>
                        <button type="button" onClick={() => updateQty(key, l.qty + 1)} disabled={l.qty >= available || l.offer} aria-label={t("cart.increase")}><Plus size={13} /></button>
                      </div>
                      <button type="button" className="cart-link" onClick={() => moveToWishlist(key)}><Heart size={13} /> {t("cart.moveToWishlist")}</button>
                      <button type="button" className="cart-link danger" onClick={() => removeLine(key)}><Trash2 size={13} /> {t("cart.remove")}</button>
                    </div>
                    {l.offer && <p className="cart-offer-tag"><Sparkles size={12} /> {t("cart.offerTag")}</p>}
                    {unavailable && <p className="cart-stock-warning is-error" role="alert"><Package size={12} /> {available > 0
                      ? t("cart.onlyLeftPattern").replace("{n}", String(available)).replace("{size}", l.size)
                      : t("cart.sizeGonePattern").replace("{size}", l.size)}</p>}
                    {low && <p className="cart-stock-warning"><Package size={12} /> {t("cart.qtyCappedPattern").replace("{n}", String(available)).replace("{size}", l.size)}</p>}
                  </div>
                  <div className="cart-price">
                    <b>{money(l.unit * l.qty)}</b>
                    {l.product.mrp > l.unit && (
                      <>
                        <del>{money(l.product.mrp * l.qty)}</del>
                        <span className="cart-saving">{t("cart.save")} {money((l.product.mrp - l.unit) * l.qty)}</span>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {ctl.length > 0 && (
            <section className="ctl-section">
              <div className="ctl-head">
                <div>
                  <span className="eyebrow"><Sparkles size={11} /> {t("cart.ctlEyebrow")}</span>
                  <h2>{ctl[0].occasion ? t("cart.finishLookPattern").replace("{occasion}", ctl[0].occasion) : t("cart.onePieceAway")}</h2>
                  <p>{t("cart.ctlBody")}</p>
                </div>
                <Badge tone="accent">{t("cart.inStockYourSize")}</Badge>
              </div>
              <div className="ctl-offers">
                {ctl.map((c) => (
                  <div className="ctl-offer" key={c.product.id}>
                    <Link to={`/product/${c.product.id}`} className="ctl-offer-img">
                      <img src={c.product.image} alt={c.product.name} />
                    </Link>
                    <div className="ctl-offer-copy">
                      <span className="ctl-brand">{c.product.brand}</span>
                      <b>{tr(c.product.name)}</b>
                      <small>{t("cart.size")} {c.size} · {tr(c.product.color)}</small>
                      <p>{tr(c.reason)}</p>
                      <div className="ctl-offer-price">
                        <b>{money(c.price)}</b>
                        <del>{money(c.mrp)}</del>
                        <span>Save {money(c.saving)}</span>
                      </div>
                      <div className="ctl-offer-actions">
                        <button type="button" className="btn btn-dark btn-sm" onClick={() => addSuggestion(c)}>
                          <Plus size={14} /> {t("product.addToBag")}
                        </button>
                        <button type="button" className="icon-btn" aria-label={`${t("cart.dismiss")} — ${c.product.name}`} onClick={() => setDismissed((d) => [...d, c.product.id])}>
                          <X size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <p className="ctl-note">{t("cart.ctlNote")}</p>
            </section>
          )}

          <InfoNote tone="soft" icon={<ShieldCheck size={15} />} title={t("cart.stockTitle")}>
            {t("cart.stockBody")}
          </InfoNote>
        </div>

        <aside className="summary-card">
          <span className="eyebrow">{t("cart.orderSummary")}</span>
          <h3>{t("cart.piecesSelectedPattern").replace("{n}", String(itemCount))}</h3>
          <div className="summary-line"><span>{t("cart.subtotal")}</span><b>{money(subtotal)}</b></div>
          <div className="summary-line"><span>{t("cart.itemSavings")}</span><b className="green">− {money(savings - couponDiscount)}</b></div>
          {couponDiscount > 0 && <div className="summary-line"><span>{t("cart.coupon")} {coupon.code}</span><b className="green">− {money(couponDiscount)}</b></div>}
          <div className="summary-line"><span>{t("cart.delivery")}</span><b>{shipping === 0 ? t("common.free") : money(shipping)}</b></div>
          <div className="summary-line"><span>{t("cart.taxes")}</span><b>{t("common.included")}</b></div>
          {shipping > 0 && (
            <p className="free-ship-nudge">
              <Truck size={13} /> {t("cart.freeShipPattern").replace("{amount}", money(Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal)))}
            </p>
          )}
          <div className="summary-total"><span>{t("cart.total")}</span><b>{money(total)}</b></div>
          <p className="summary-note">{t("cart.summaryNote")}</p>

          <div className="coupon-box">
            <label htmlFor="coupon">{t("cart.haveCode")}</label>
            <div>
              <Tag size={14} />
              <input id="coupon" value={couponInput} onChange={(e) => setCouponInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyCoupon(); } }} placeholder="VELORA10" autoComplete="off" />
              <button type="button" onClick={applyCoupon}>{t("cart.apply")}</button>
            </div>
            {coupon && couponDiscount > 0 && (
              <small className="coupon-ok"><Check size={12} /> {t("cart.appliedPattern").replace("{code}", coupon.code)} <button type="button" className="coupon-remove" onClick={() => { setCoupon(null); notify(t("cart.codeRemoved")); }}>{t("cart.remove")}</button></small>
            )}
            {coupon && couponDiscount === 0 && (
              <small className="coupon-warn">{t("cart.couponNeedsPattern").replace("{code}", coupon.code).replace("{amount}", money(COUPON_MIN_BAG))} <button type="button" className="coupon-remove" onClick={() => setCoupon(null)}>{t("cart.remove")}</button></small>
            )}
          </div>

          <Btn variant="dark" className="btn-wide" disabled={blocked} onClick={() => nav("/checkout")} iconRight={<ArrowRight size={16} />}>
            {t("cart.proceedToCheckout")}
          </Btn>
          <Link to="/shop" className="continue-link">{t("cart.continueShopping")}</Link>
          <div className="summary-trust">
            <span><ShieldCheck size={13} /> {t("cart.secureDemo")}</span>
            <span><Package size={13} /> {t("cart.returns7")}</span>
          </div>
        </aside>
      </div>
    </main>
  );
}

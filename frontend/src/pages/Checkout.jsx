import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, Check, CreditCard, Landmark, Lock, MapPin, Package, Plus,
  ShieldCheck, Smartphone, Truck, Wallet,
} from "lucide-react";
import { useApp } from "../store/AppStore.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { couponValue, linePrice, money, shippingFor, FREE_SHIPPING_THRESHOLD } from "../lib/format.js";
import { isBackendEnabled } from "../lib/api/client.js";
import { offerReferencesFromCart } from "../lib/api/offerRefs.js";
import { Badge, Breadcrumbs, Btn, EmptyState, Field, InfoNote, PageHead } from "../components/ui.jsx";

const STEPS = [
  { id: 1, key: "checkout.address" },
  { id: 2, key: "checkout.delivery" },
  { id: 3, key: "checkout.paymentStep" },
  { id: 4, key: "checkout.reviewStep" },
];

const DELIVERY_OPTIONS = [
  { id: "standard", labelKey: "checkout.standard", etaKey: "checkout.standardEta", price: 0, noteKey: "checkout.standardNote" },
  { id: "express", labelKey: "checkout.express", etaKey: "checkout.expressEta", price: 99, noteKey: "checkout.expressNote" },
];

export default function Checkout() {
  const {
    cart, products, addresses, saveAddress, placeOrder, coupon, setCoupon, config, notify,
  } = useApp();
  const { t, tr } = useLanguage();
  const nav = useNavigate();
  const backendMode = isBackendEnabled();
  const [step, setStep] = useState(1);
  const [addressId, setAddressId] = useState(addresses.find((a) => a.isDefault)?.id || addresses[0]?.id || "");
  const [newAddress, setNewAddress] = useState({
    label: "Home", name: "", phone: "", line1: "", line2: "", city: "", state: "", pincode: "", isDefault: false,
  });
  const [showNew, setShowNew] = useState(addresses.length === 0);
  const [addressErrors, setAddressErrors] = useState({});
  const [delivery, setDelivery] = useState("standard");
  const [payment, setPayment] = useState("upi");
  const [upiId, setUpiId] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [placing, setPlacing] = useState(false);

  const lines = cart.map((l) => ({ ...l, product: products.find((p) => p.id === l.productId) })).filter((l) => l.product);
  const subtotal = lines.reduce((s, l) => s + linePrice(l, l.product) * l.qty, 0);
  const discount = couponValue(coupon, subtotal);
  const deliveryOption = DELIVERY_OPTIONS.find((d) => d.id === delivery);
  const shipping = delivery === "express" ? 99 : shippingFor(subtotal);
  const total = Math.max(0, subtotal - discount) + shipping;
  const selectedAddress = addresses.find((a) => a.id === addressId);
  const bySeller = useMemo(() => {
    const map = new Map();
    lines.forEach((l) => {
      const key = l.product.sellerName;
      map.set(key, [...(map.get(key) || []), l]);
    });
    return [...map.entries()];
  }, [lines]);

  if (!lines.length) {
    return (
      <main id="main" className="page-shell">
        <EmptyState
          icon={<Package size={22} />}
          title={t("checkout.emptyTitle")}
          body={t("checkout.emptyBody")}
          action={<Btn to="/shop" variant="dark">{t("checkout.browseCatalogue")}</Btn>}
        />
      </main>
    );
  }

  const validateAddress = () => {
    const e = {};
    if (!newAddress.name.trim()) e.name = t("checkout.nameRequired");
    if (!/^\d{10}$/.test(newAddress.phone.replace(/\D/g, ""))) e.phone = t("checkout.phoneInvalid");
    if (!newAddress.line1.trim()) e.line1 = t("checkout.line1Required");
    if (!newAddress.city.trim()) e.city = t("checkout.cityRequired");
    if (!newAddress.state.trim()) e.state = t("checkout.stateRequired");
    if (!/^\d{6}$/.test(newAddress.pincode)) e.pincode = t("checkout.pincodeInvalid");
    setAddressErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => {
    if (step === 1) {
      if (showNew) {
        if (!validateAddress()) return;
        const id = `addr-${Date.now()}`;
        saveAddress({ ...newAddress, id });
        setAddressId(id);
        setShowNew(false);
      }
      if (!addressId && !showNew) {
        notify(t("checkout.chooseAddress"), "error");
        return;
      }
    }
    if (step === 3) {
      if (payment === "upi" && upiId && !/^[\w.-]{2,}@[\w.-]{2,}$/.test(upiId)) {
        setPaymentError(t("checkout.upiInvalid"));
        return;
      }
      setPaymentError("");
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const submitOrder = async () => {
  if (placing) return;

  setPlacing(true);

  try {
    const addr = selectedAddress || {
      ...newAddress,
      id: "addr-new",
    };

    const paymentLabel =
      payment === "cod"
        ? t("checkout.paymentCod")
        : payment === "upi"
          ? `${t("checkout.paymentUpi")}${upiId ? ` · ${upiId}` : ""}`
          : t("checkout.paymentCard");

    // Preserve the existing AppStore contract:
    // address is an object, delivery is an object,
    // and coupon is the selected coupon object.
    const deliveryPayload = {
      id: delivery,
      label: `${t(deliveryOption.labelKey)} · ${
        shipping === 0 ? t("common.free") : money(shipping)
      }`,
      price: shipping,
    };

    // If backend mode is on, forward the Complete the Look offers the cart
    // accepted earlier via the backend acceptBundle call. Only lines that still
    // carry a valid persisted recommendation id are sent.
    let backendOfferReferences = null;
    if (backendMode) {
      backendOfferReferences = offerReferencesFromCart(cart);
    }

    const result = await placeOrder({
      address: addr,
      contact: addr.phone,
      payment: paymentLabel,
      delivery: deliveryPayload,
      coupon: coupon || null,
      offerReferences: backendOfferReferences,
    });

    // Never navigate before a real order ID is returned.
    if (!result?.id) {
      return;
    }

    setCoupon(null);
    nav(`/order-confirmation/${result.id}`);

  } catch (error) {
    console.error("Checkout failed:", error);

    const isBackend = backendMode;
    const prefix = isBackend ? t("checkout.orderFailedBackend") : t("checkout.orderFailed");
    notify(
      `${prefix} ${error?.message || t("checkout.orderFailedFallback")}`,
      "error"
    );

  } finally {
    setPlacing(false);
  }
};

  return (
    <main id="main" className="page-shell checkout-page">
      <Breadcrumbs items={[{ label: t("bottomNav.home"), to: "/" }, { label: t("cart.breadcrumbBag"), to: "/cart" }, { label: t("checkout.checkout") }]} />
      <PageHead eyebrow={t("checkout.eyebrow")} title={t("checkout.title")} caption={backendMode ? t("checkout.captionBackend") : t("checkout.captionDemo")} />

      <ol className="checkout-steps" aria-label={t("checkout.stepsAria")}>
        {STEPS.map((s) => (
          <li key={s.id} className={step === s.id ? "active" : step > s.id ? "done" : ""}>
            <span>{step > s.id ? <Check size={13} /> : s.id}</span>
            <b>{t(s.key)}</b>
          </li>
        ))}
      </ol>

      <div className="checkout-layout">
        <div className="checkout-main">
          {step === 1 && (
            <section className="checkout-card">
              <div className="checkout-card-head">
                <span className="checkout-icon"><MapPin size={18} /></span>
                <div><h2>{t("checkout.deliveryAddress")}</h2><p>{t("checkout.whereGo")}</p></div>
              </div>
              <div className="address-options">
                {addresses.map((a) => (
                  <label key={a.id} className={`address-option${addressId === a.id ? " selected" : ""}`}>
                    <input type="radio" name="address" checked={addressId === a.id} onChange={() => { setAddressId(a.id); setShowNew(false); }} />
                    <div>
                      <b>{a.name} <Badge tone="neutral">{a.label}</Badge>{a.isDefault && <Badge tone="soft">{t("checkout.default")}</Badge>}</b>
                      <p>{a.line1}{a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} — {a.pincode}</p>
                      <small>{a.phone}</small>
                    </div>
                  </label>
                ))}
                <button type="button" className="add-address-btn" onClick={() => setShowNew((s) => !s)}>
                  <Plus size={15} /> {showNew ? t("checkout.cancelNew") : t("checkout.addNew")}
                </button>
              </div>

              {showNew && (
                <div className="new-address-form">
                  <div className="form-row">
                    <Field label={t("checkout.fullName")} required error={addressErrors.name}>
                      <input value={newAddress.name} onChange={(e) => setNewAddress({ ...newAddress, name: e.target.value })} autoComplete="name" />
                    </Field>
                    <Field label={t("checkout.mobile")} required error={addressErrors.phone}>
                      <input value={newAddress.phone} onChange={(e) => setNewAddress({ ...newAddress, phone: e.target.value.replace(/[^\d+\s]/g, "").slice(0, 14) })} inputMode="tel" autoComplete="tel" />
                    </Field>
                  </div>
                  <Field label={t("checkout.line1")} required error={addressErrors.line1}>
                    <input value={newAddress.line1} onChange={(e) => setNewAddress({ ...newAddress, line1: e.target.value })} placeholder={t("checkout.line1Placeholder")} autoComplete="address-line1" />
                  </Field>
                  <Field label={t("checkout.line2")}>
                    <input value={newAddress.line2} onChange={(e) => setNewAddress({ ...newAddress, line2: e.target.value })} placeholder={t("checkout.line2Placeholder")} autoComplete="address-line2" />
                  </Field>
                  <div className="form-row three">
                    <Field label={t("checkout.city")} required error={addressErrors.city}>
                      <input value={newAddress.city} onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })} autoComplete="address-level2" />
                    </Field>
                    <Field label={t("checkout.state")} required error={addressErrors.state}>
                      <input value={newAddress.state} onChange={(e) => setNewAddress({ ...newAddress, state: e.target.value })} autoComplete="address-level1" />
                    </Field>
                    <Field label={t("checkout.pincode")} required error={addressErrors.pincode}>
                      <input value={newAddress.pincode} onChange={(e) => setNewAddress({ ...newAddress, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) })} inputMode="numeric" autoComplete="postal-code" />
                    </Field>
                  </div>
                  <label className="check-inline">
                    <input type="checkbox" checked={newAddress.isDefault} onChange={(e) => setNewAddress({ ...newAddress, isDefault: e.target.checked })} />
                    <span>{t("checkout.makeDefault")}</span>
                  </label>
                  <p className="demo-note"><Lock size={12} /> {t("checkout.addressDemoNote")}</p>
                </div>
              )}
              <div className="checkout-nav">
                <Link to="/cart" className="btn btn-ghost"><ArrowLeft size={15} /> {t("checkout.backToBag")}</Link>
                <Btn variant="dark" onClick={next} iconRight={<ArrowRight size={15} />}>{t("checkout.continueToDelivery")}</Btn>
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="checkout-card">
              <div className="checkout-card-head">
                <span className="checkout-icon"><Truck size={18} /></span>
                <div><h2>{t("checkout.deliveryMethod")}</h2><p>{t("checkout.mayShipSeparately")}</p></div>
              </div>
              <div className="delivery-options">
                {DELIVERY_OPTIONS.map((d) => {
                  const price = d.id === "express" ? 99 : shippingFor(subtotal);
                  return (
                    <label key={d.id} className={`delivery-option${delivery === d.id ? " selected" : ""}`}>
                      <input type="radio" name="delivery" checked={delivery === d.id} onChange={() => setDelivery(d.id)} />
                      <div>
                        <b>{t(d.labelKey)}</b>
                        <small>{t(d.etaKey)} · {subtotal >= FREE_SHIPPING_THRESHOLD && d.id === "standard" ? t("common.free") : money(price)}</small>
                        <p>{t(d.noteKey)}</p>
                      </div>
                      <span className="delivery-price">{subtotal >= FREE_SHIPPING_THRESHOLD && d.id === "standard" ? t("common.free") : money(price)}</span>
                    </label>
                  );
                })}
              </div>

              <div className="seller-groups">
                <span className="eyebrow">{t("checkout.shippingFrom")}</span>
                {bySeller.map(([seller, items]) => (
                  <div key={seller} className="seller-group">
                    <b>{seller}</b>
                    <span>{t("checkout.sellerPiecesPattern").replace("{n}", String(items.length))}</span>
                  </div>
                ))}
              </div>

              <InfoNote tone="soft" title={t("checkout.returnsWith")}>
                {t("checkout.returnsWithBody")}
              </InfoNote>
              <div className="checkout-nav">
                <button type="button" className="btn btn-ghost" onClick={() => setStep(1)}><ArrowLeft size={15} /> {t("checkout.address")}</button>
                <Btn variant="dark" onClick={next} iconRight={<ArrowRight size={15} />}>{t("checkout.continueToPayment")}</Btn>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="checkout-card">
              <div className="checkout-card-head">
                <span className="checkout-icon"><Wallet size={18} /></span>
                <div><h2>{t("checkout.paymentMethod")}</h2><p>{t("checkout.noRealPayment")}</p></div>
              </div>
              <div className="payment-options">
                {[
                  { id: "upi", label: t("checkout.upi"), note: t("checkout.upiNote"), icon: <Smartphone size={18} /> },
                  { id: "card", label: t("checkout.card"), note: t("checkout.cardNote"), icon: <CreditCard size={18} /> },
                  { id: "cod", label: t("checkout.cod"), note: t("checkout.codNote"), icon: <Landmark size={18} /> },
                ].map((p) => (
                  <label key={p.id} className={`payment-option${payment === p.id ? " selected" : ""}`}>
                    <input type="radio" name="payment" checked={payment === p.id} onChange={() => setPayment(p.id)} />
                    <span className="payment-icon">{p.icon}</span>
                    <div><b>{p.label}</b><small>{p.note}</small></div>
                  </label>
                ))}
              </div>
              {payment === "upi" && (
                <Field label={t("checkout.upiLabel")} hint={t("checkout.upiHint")} error={paymentError}>
                  <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="yourname@bank" autoComplete="off" />
                </Field>
              )}
              {payment === "card" && (
                <div className="card-demo-block">
                  <CreditCard size={22} />
                  <div>
                    <b>{t("checkout.cardNotConnected")}</b>
                    <p>{t("checkout.cardNotConnectedBody")}</p>
                  </div>
                </div>
              )}
              {backendMode ? (
                <InfoNote tone="warning" title={t("checkout.backendCheckout")}>
                  {t("checkout.backendCheckoutBody")}
                </InfoNote>
              ) : (
                <InfoNote tone="warning" title={t("checkout.demoCheckout")}>
                  {t("checkout.demoCheckoutBody")}
                </InfoNote>
              )}
              <div className="checkout-nav">
                <button type="button" className="btn btn-ghost" onClick={() => setStep(2)}><ArrowLeft size={15} /> {t("checkout.delivery")}</button>
                <Btn variant="dark" onClick={next} iconRight={<ArrowRight size={15} />}>{t("checkout.reviewOrder")}</Btn>
              </div>
            </section>
          )}

          {step === 4 && (
            <section className="checkout-card">
              <div className="checkout-card-head">
                <span className="checkout-icon"><Package size={18} /></span>
                <div><h2>{t("checkout.reviewOrder")}</h2><p>{t("checkout.checkDetails")}</p></div>
              </div>
              <div className="review-address-block">
                <div>
                  <span className="eyebrow">{t("checkout.deliverTo")}</span>
                  <b>{selectedAddress?.name || newAddress.name}</b>
                  <p>{selectedAddress ? `${selectedAddress.line1}${selectedAddress.line2 ? `, ${selectedAddress.line2}` : ""}, ${selectedAddress.city}, ${selectedAddress.state} — ${selectedAddress.pincode}` : `${newAddress.line1}, ${newAddress.city} — ${newAddress.pincode}`}</p>
                  <small>{selectedAddress?.phone || newAddress.phone}</small>
                </div>
                <button type="button" className="text-link" onClick={() => setStep(1)}>{t("checkout.change")}</button>
              </div>
              <div className="review-delivery-block">
                <div>
                  <span className="eyebrow">{t("checkout.deliveryLine")}</span>
                  <b>{t(deliveryOption.labelKey)} · {t(deliveryOption.etaKey)}</b>
                  <p>{deliveryOption.id === "express" ? money(99) : shipping === 0 ? t("common.free") : money(shipping)}</p>
                </div>
                <button type="button" className="text-link" onClick={() => setStep(2)}>{t("checkout.change")}</button>
              </div>
              <div className="review-payment-block">
                <div>
                  <span className="eyebrow">{t("checkout.paymentStep")}</span>
                  <b>{payment === "cod" ? t("checkout.paymentCod") : payment === "upi" ? t("checkout.paymentUpi") : t("checkout.paymentCard")}</b>
                  <p>{t("checkout.paymentDemo")}</p>
                </div>
                <button type="button" className="text-link" onClick={() => setStep(3)}>{t("checkout.change")}</button>
              </div>

              <div className="review-items">
                <span className="eyebrow">{t("checkout.itemsPattern").replace("{n}", String(lines.length))}</span>
                {lines.map((l) => (
                  <div className="review-item" key={`${l.productId}::${l.size}`}>
                    <img src={l.product.image} alt={l.product.name} />
                    <div>
                      <b>{tr(l.product.name)}</b>
                      <span>{l.product.brand} · {t("cart.size")} {l.size} · {tr(l.product.color)}</span>
                      <small>{l.product.sellerName} · ×{l.qty}</small>
                    </div>
                    <b>{money(linePrice(l, l.product) * l.qty)}</b>
                  </div>
                ))}
              </div>

              <div className="checkout-nav">
                <button type="button" className="btn btn-ghost" onClick={() => setStep(3)}><ArrowLeft size={15} /> {t("checkout.paymentStep")}</button>
                <Btn variant="accent" onClick={submitOrder} disabled={placing} icon={<ShieldCheck size={16} />}>
                  {placing ? t("checkout.placing") : `${t("checkout.placeOrder")} · ${money(total)}`}
                </Btn>
              </div>
              <p className="checkout-terms">
                {t("checkout.termsAgree")}{" "}
                <Link to="/policies/terms">{t("footer.terms")}</Link>{" "}
                {t("checkout.termsAnd")}{" "}
                <Link to="/policies/returns">{t("footer.returnsPolicy")}</Link>{" "}
                {backendMode ? t("checkout.termsBackendTail") : t("checkout.termsDemoTail")}
              </p>
            </section>
          )}
        </div>

        <aside className="summary-card checkout-summary">
          <span className="eyebrow">{t("checkout.orderSummary")}</span>
          <div className="checkout-mini-items">
            {lines.map((l) => (
              <div key={`${l.productId}::${l.size}`}>
                <img src={l.product.image} alt="" />
                <span><b>{tr(l.product.name)}</b><small>{l.size} · ×{l.qty}</small></span>
                <b>{money(linePrice(l, l.product) * l.qty)}</b>
              </div>
            ))}
          </div>
          <div className="summary-line"><span>{t("checkout.subtotal")}</span><b>{money(subtotal)}</b></div>
          {discount > 0 && <div className="summary-line"><span>{t("cart.coupon")} {coupon.code}</span><b className="green">− {money(discount)}</b></div>}
          <div className="summary-line"><span>{t("checkout.deliveryLine")}</span><b>{shipping === 0 ? t("common.free") : money(shipping)}</b></div>
          <div className="summary-line"><span>{t("checkout.taxes")}</span><b>{t("common.included")}</b></div>
          <div className="summary-total"><span>{t("checkout.total")}</span><b>{money(total)}</b></div>
          <p className="summary-note">{t("checkout.summaryNote")}</p>
          <div className="checkout-assurance">
            <span><ShieldCheck size={13} /> {t("checkout.assurance1")}</span>
            <span><Truck size={13} /> {t("checkout.assurance2")}</span>
            <span><Lock size={13} /> {t("checkout.assurance3")}</span>
          </div>
        </aside>
      </div>
    </main>
  );
}

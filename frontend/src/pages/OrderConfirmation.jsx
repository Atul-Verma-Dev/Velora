import React, { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Check, Package, Printer, Truck } from "lucide-react";
import { useApp } from "../store/AppStore.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { money } from "../lib/format.js";
import { Badge, Btn, EmptyState } from "../components/ui.jsx";
import { Confetti } from "../components/fx.jsx";

export default function OrderConfirmation() {
  const { id } = useParams();
  const { orders } = useApp();
  const { t, tr } = useLanguage();
  const order = orders.find((o) => o.id === id);
  // Celebrate once per order — revisiting the page later stays calm.
  const celebrate = useMemo(() => {
    if (!order) return false;
    const key = `velora-confetti-${order.id}`;
    try {
      if (sessionStorage.getItem(key)) return false;
      sessionStorage.setItem(key, "1");
    } catch { /* storage unavailable — still celebrate once per mount */ }
    return true;
  }, [order?.id]);

  if (!order) {
    return (
      <main id="main" className="page-shell">
        <EmptyState
          icon={<Package size={22} />}
          title={t("confirm.notFound")}
          body={t("confirm.notFoundBody")}
          action={<Btn to="/account/orders" variant="dark">{t("confirm.goHistory")}</Btn>}
        />
      </main>
    );
  }

  return (
    <main id="main" className="page-shell confirmation">
      <Confetti run={celebrate} />
      <div className="confirm-mark"><Check size={26} /></div>
      <span className="eyebrow">{t("confirm.placed")}</span>
      <h1>{t("confirm.title")}<br /><em>{t("confirm.accent")}</em></h1>
      <p className="confirm-lede">
        {t("confirm.ledeStart")} <b>{order.id}</b> {t("confirm.ledeBody")}
      </p>

      <div className="confirm-layout">
        <div className="summary-card confirm-card">
          <div className="confirm-card-head">
            <div><span className="eyebrow">{t("confirm.order")}</span><b>{order.id}</b></div>
            <Badge tone="warning">{order.status}</Badge>
          </div>
          <div className="confirm-items">
            {order.items.map((i) => (
              <div key={`${i.id}-${i.size}`}>
                <img src={i.image} alt="" />
                <span><b>{tr(i.name)}</b><small>{i.brand} · {i.size} · ×{i.qty}</small><small>{t("confirm.soldBy")} {i.sellerName}</small></span>
                <b>{money(i.price * i.qty)}</b>
              </div>
            ))}
          </div>
          <div className="summary-line"><span>{t("confirm.totalPaid")}</span><b>{money(order.total)}</b></div>
          <div className="summary-line"><span>{t("confirm.payment")}</span><b>{order.payment}</b></div>
          <div className="summary-line"><span>{t("confirm.delivery")}</span><b>{order.delivery}</b></div>
        </div>

        <div className="confirm-side">
          <div className="confirm-next">
            <span className="eyebrow"><Truck size={12} /> {t("confirm.deliveringTo")}</span>
            <p>{order.address}</p>
            <small>{order.contact}</small>
          </div>
          <div className="confirm-next">
            <span className="eyebrow">{t("confirm.whatsNext")}</span>
            <ul>
              <li>{t("confirm.next1")}</li>
              <li>{t("confirm.next2")}</li>
              <li>{t("confirm.next3")}</li>
            </ul>
          </div>
          <div className="confirm-actions">
            <Btn to={`/account/orders/${order.id}`} variant="dark" iconRight={<ArrowRight size={15} />}>{t("confirm.viewDetails")}</Btn>
            <Btn to="/shop" variant="outline">{t("confirm.continue")}</Btn>
          </div>
          <button type="button" className="print-link" onClick={() => window.print()}>
            <Printer size={13} /> {t("confirm.print")}
          </button>
        </div>
      </div>
      <p className="demo-footnote">{t("confirm.footnote")}</p>
    </main>
  );
}

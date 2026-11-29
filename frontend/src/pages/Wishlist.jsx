import React from "react";
import { ArrowRight, Heart, Package, ShoppingBag, Trash2 } from "lucide-react";
import { useApp } from "../store/AppStore.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { money } from "../lib/format.js";
import ProductCard from "../components/ProductCard.jsx";
import { Badge, Breadcrumbs, Btn, EmptyState, PageHead } from "../components/ui.jsx";

export default function Wishlist() {
  const { wishlist, products, toggleWish } = useApp();
  const { t, tr } = useLanguage();
  const saved = products.filter((p) => wishlist.includes(p.id));
  const available = saved.filter((p) => p.status === "live" && p.stock > 0);
  const unavailable = saved.filter((p) => p.status !== "live" || p.stock === 0);

  const caption = saved.length
    ? `${saved.length} ${t("wishlist.saved")} · ${available.length} ${t("wishlist.availableNow")}`
    : t("wishlist.keepPlace");

  return (
    <main id="main" className="page-shell wishlist-page">
      <Breadcrumbs items={[{ label: t("bottomNav.home"), to: "/" }, { label: t("header.wishlist") }]} />
      <PageHead
        eyebrow={t("wishlist.eyebrow")}
        title={<>{t("wishlist.title")} <em>{t("wishlist.accent")}</em></>}
        caption={caption}
        action={saved.length > 0 && <Btn to="/shop" variant="outline" iconRight={<ArrowRight size={15} />}>{t("wishlist.keepBrowsing")}</Btn>}
      />

      {!saved.length ? (
        <EmptyState
          icon={<Heart size={22} />}
          title={t("wishlist.emptyTitle")}
          body={t("wishlist.emptyBody")}
          action={<div className="empty-actions"><Btn to="/new" variant="dark">{t("cart.shopNew")}</Btn><Btn to="/search" variant="outline">{t("wishlist.findSpecific")}</Btn></div>}
        />
      ) : (
        <>
          <div className="product-grid cols-4">
            {available.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>

          {unavailable.length > 0 && (
            <section className="wishlist-unavailable">
              <span className="eyebrow">{t("wishlist.unavailableHeading")}</span>
              <div className="wishlist-rows">
                {unavailable.map((p) => (
                  <div className="wishlist-row" key={p.id}>
                    <img src={p.image} alt="" />
                    <div>
                      <b>{tr(p.name)}</b>
                      <span>{p.brand} · {tr(p.color)}</span>
                      <Badge tone="danger">{p.status !== "live" ? t("wishlist.unavailable") : t("wishlist.soldOut")}</Badge>
                    </div>
                    <b>{money(p.price)}</b>
                    <button type="button" className="icon-btn" aria-label={`${t("wishlist.removeAria")} — ${p.name}`} onClick={() => toggleWish(p.id)}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="wishlist-foot">
            <p><Package size={14} /> {t("wishlist.foot")}</p>
            <Btn to="/cart" variant="ghost" icon={<ShoppingBag size={14} />}>{t("wishlist.goBag")}</Btn>
          </div>
        </>
      )}
    </main>
  );
}

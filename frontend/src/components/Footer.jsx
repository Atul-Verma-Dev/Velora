import React from "react";
import { Link } from "react-router-dom";
import { GlowField } from "./fx.jsx";
import { Instagram, Facebook, Twitter, ShieldCheck, Truck, RotateCcw, Ruler } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext.jsx";

export default function Footer() {
  const { t } = useLanguage();

  const columns = [
    {
      title: t("footer.colShop"),
      links: [
        [t("footer.newArrivals"), "/new"],
        [t("footer.women"), "/shop?gender=Women"],
        [t("footer.men"), "/shop?gender=Men"],
        [t("footer.ethnicWear"), "/shop?category=Ethnic%20Wear"],
        [t("footer.accessories"), "/shop?category=Accessories"],
        [t("footer.sale"), "/shop?discount=30"],
      ],
    },
    {
      title: t("footer.colHelp"),
      links: [
        [t("footer.customerSupport"), "/help"],
        [t("footer.shippingInfo"), "/help/shipping"],
        [t("footer.returnsRefunds"), "/help/returns"],
        [t("footer.sizeGuide"), "/size-guide"],
        [t("footer.trackOrder"), "/account/orders"],
        [t("footer.grievanceOfficer"), "/help/grievance"],
      ],
    },
    {
      title: t("footer.colVelora"),
      links: [
        [t("footer.about"), "/about"],
        [t("footer.fitIntelligence"), "/fit"],
        [t("footer.visualSearch"), "/search"],
        [t("footer.completeTheLook"), "/help/complete-the-look"],
        [t("footer.careers"), "/about#careers"],
        [t("footer.press"), "/about#press"],
      ],
    },
    {
      title: t("footer.colSell"),
      links: [
        [t("footer.becomeSeller"), "/sell"],
        [t("footer.partnerHub"), "/partner"],
        [t("footer.sellerPolicies"), "/policies/returns"],
        [t("footer.commission"), "/help/seller-fees"],
        [t("footer.sellerSupport"), "/help/seller-support"],
      ],
    },
  ];

  return (
    <footer className="footer">
      <GlowField />
      <div className="footer-trust">
        <div><Truck size={18} /><span><b>{t("footer.freeDelivery")}</b><small>{t("footer.freeDeliveryNote")}</small></span></div>
        <div><RotateCcw size={18} /><span><b>{t("footer.returns")}</b><small>{t("footer.returnsNote")}</small></span></div>
        <div><Ruler size={18} /><span><b>{t("footer.fitGuidance")}</b><small>{t("footer.fitGuidanceNote")}</small></span></div>
        <div><ShieldCheck size={18} /><span><b>{t("footer.verifiedSellers")}</b><small>{t("footer.verifiedSellersNote")}</small></span></div>
      </div>

      <div className="footer-main">
        <div className="footer-brand">
          <Link to="/" className="logo footer-logo" aria-label={t("footer.brandAria")}>
            <span className="logo-word">VELORA</span>
            <span className="logo-rule" aria-hidden="true" />
            <span className="logo-sub">INDIA</span>
          </Link>
          <p>{t("footer.tagline")}</p>
          <div className="footer-social">
            <a href="https://instagram.com" target="_blank" rel="noreferrer noopener" aria-label="Velora on Instagram"><Instagram size={16} /></a>
            <a href="https://facebook.com" target="_blank" rel="noreferrer noopener" aria-label="Velora on Facebook"><Facebook size={16} /></a>
            <a href="https://twitter.com" target="_blank" rel="noreferrer noopener" aria-label="Velora on X"><Twitter size={16} /></a>
          </div>
          <small className="footer-note">{t("footer.demoNote")}</small>
        </div>
        {columns.map((col) => (
          <div className="footer-col" key={col.title}>
            <b>{col.title}</b>
            {col.links.map(([label, to]) => <Link key={label} to={to}>{label}</Link>)}
          </div>
        ))}
      </div>

      <div className="footer-bottom">
        <span>{t("footer.copyright")}</span>
        <div className="footer-legal">
          <Link to="/policies/privacy">{t("footer.privacy")}</Link>
          <Link to="/policies/terms">{t("footer.terms")}</Link>
          <Link to="/policies/returns">{t("footer.returnsPolicy")}</Link>
          <Link to="/help/grievance">{t("footer.grievance")}</Link>
        </div>
        <span>{t("footer.locale")}</span>
      </div>
    </footer>
  );
}

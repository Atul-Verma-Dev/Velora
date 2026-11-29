import { useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, Camera, Check, Heart, Ruler, ScanFace, Sparkles, Star, Store, Truck,
} from "lucide-react";
import { useApp } from "../store/AppStore.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { categories } from "../data/catalog.js";
import { departmentHref, money } from "../lib/format.js";
import ProductCard from "../components/ProductCard.jsx";
import { Badge, Btn, RatingPill, Reveal, SectionHead } from "../components/ui.jsx";
import {
  Aurora, GlowField, HeroCarousel, MarqueeRow, Meteors, NumberTicker, Ripple, ScrollCarousel, WordRotate,
} from "../components/fx.jsx";

const OCCASION_ROW = ["Haldi", "Sangeet", "Daytime wedding", "Workwear", "Goa weekend", "Festive", "Everyday", "Travel", "Evening"];
const CRAFT_ROW = ["Gota patti", "Chikankari", "Handblock", "Kanjivaram", "Bandhani", "Linen", "Merino", "Selvedge"];

const SAMPLE_SEARCHES = [
  "A pastel green kurta for a daytime wedding under ₹2,000",
  "An outfit for an outdoor haldi ceremony",
  "Relaxed linen co-ord for a Goa weekend",
];

export default function Home() {
  const { products, recentSearches } = useApp();
  const { t } = useLanguage();
  const nav = useNavigate();
  const heroRef = useRef(null);
  const drift = (event) => {
    const el = heroRef.current;
    if (!el) return;
    if (!window.matchMedia("(hover: hover)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--hpx", ((event.clientX - rect.left) / rect.width - 0.5).toFixed(3));
    el.style.setProperty("--hpy", ((event.clientY - rect.top) / rect.height - 0.5).toFixed(3));
  };
  const resetDrift = () => {
    const el = heroRef.current;
    if (!el) return;
    el.style.setProperty("--hpx", "0");
    el.style.setProperty("--hpy", "0");
  };
  const live = products.filter((p) => p.status === "live");
  const newIn = live.slice().sort((a, b) => a.addedDaysAgo - b.addedDaysAgo).slice(0, 4);
  const trending = live
    .filter((p) => p.unitsSold30d > 8 || p.isFeatured)
    .sort((a, b) => b.unitsSold30d - a.unitsSold30d)
    .slice(0, 10);
  const festive = live.filter((p) => p.occasion.includes("Festive") && p.category === "Ethnic Wear").slice(0, 4);
  const brands = [...new Set(live.map((p) => p.brand))];
  const partnerCount = new Set(live.map((p) => p.sellerId)).size;
  const averageRating = live.length ? (live.reduce((s, p) => s + (p.rating || 0), 0) / live.length).toFixed(1) : "—";
  const heroProduct = live.find((p) => p.id === "VLR-3009") || live[0];

  const slides = [
    {
      id: "festive", tone: "rose", eyebrow: t("home.s1.eyebrow"), tag: "House of Aranya",
      title: <>{t("home.s1.title")} <em>{t("home.s1.accent")}</em></>,
      body: t("home.s1.body"),
      cta: t("home.s1.cta"), to: "/shop?category=Ethnic%20Wear", cta2: t("home.s1.cta2"), to2: "/new",
      image: "/images/aranya-campaign-haveli.jpg", alt: t("home.s1.alt"),
    },
    {
      id: "tailoring", tone: "ivory", eyebrow: t("home.s2.eyebrow"), tag: "Menswear",
      title: <>{t("home.s2.title")} <em>{t("home.s2.accent")}</em></>,
      body: t("home.s2.body"),
      cta: t("home.s2.cta"), to: "/shop?gender=Men", cta2: t("home.s2.cta2"), to2: "/fit",
      image: "/images/velora-hero.jpg", alt: t("home.s2.alt"),
    },
    {
      id: "everyday", tone: "blush", eyebrow: t("home.s3.eyebrow"), tag: "Meher & Co.",
      title: <>{t("home.s3.title")} <em>{t("home.s3.accent")}</em></>,
      body: t("home.s3.body"),
      cta: t("home.s3.cta"), to: "/shop?subcategory=Co-ords", cta2: t("home.s3.cta2"), to2: "/shop?category=Western%20Wear",
      image: "/images/meher-hero.jpg", alt: t("home.s3.alt"),
    },
    {
      id: "fit", tone: "crimson", eyebrow: t("home.s4.eyebrow"), tag: t("home.fitFloatNote"),
      title: <>{t("home.s4.title")} <em>{t("home.s4.accent")}</em></>,
      body: t("home.s4.body"),
      cta: t("home.s4.cta"), to: "/fit", cta2: t("home.s4.cta2"), to2: "/size-guide",
      image: "/images/velora-reference.jpg", alt: t("home.s4.alt"),
    },
  ];

  return (
    <>
      <section className="hero">
        <Aurora />
        <div className="hero-copy">
          <span className="eyebrow"><span className="dot" /> {t("home.eyebrow")}</span>
          <h1 aria-label={t("home.ariaTitle")}>
            {t("home.titlePrefix")} <WordRotate words={[t("home.rotate1"), t("home.rotate2"), t("home.rotate3"), t("home.rotate4")]} />
          </h1>
          <p className="hero-lede">{t("home.lede")}</p>
          <div className="hero-actions">
            <Btn to="/new" variant="dark" className="btn-beam" iconRight={<ArrowRight size={16} />}>{t("home.shopNewArrivals")}</Btn>
            <Btn to="/search" variant="outline" icon={<Camera size={16} />}>{t("home.searchWithImage")}</Btn>
          </div>
          <div className="hero-proof">
            <div><b><NumberTicker value={live.length} /></b><span>{t("home.statStyles")}</span></div>
            <div><b><NumberTicker value={partnerCount} /></b><span>{t("home.statStudios")}</span></div>
            <div><b>{averageRating === "—" ? "—" : <NumberTicker value={averageRating} decimals={1} />}<Star size={12} fill="currentColor" /></b><span>{t("home.statRating")}</span></div>
          </div>
        </div>
        <div className="hero-art" ref={heroRef} onMouseMove={drift} onMouseLeave={resetDrift}>
          <div className="hero-image-main">
            <img src="/images/aranya-campaign-haveli.jpg" alt={t("home.s1.alt")} fetchPriority="high" />
          </div>
          <div className="hero-image-note">
            <div className="hero-note-top">
              <span className="eyebrow">{t("home.festiveEdit")}</span>
              <Badge tone="accent">{t("home.new")}</Badge>
            </div>
            <b>{heroProduct?.name}</b>
            <span>{heroProduct?.brand}</span>
            <div className="hero-note-price">
              <b>{money(heroProduct?.price || 0)}</b>
              <RatingPill value={heroProduct?.rating} count={heroProduct?.reviewCount} />
            </div>
            <Link to={`/product/${heroProduct?.id}`} className="hero-note-link">
              {t("home.shopTheLook")} <ArrowUpRight size={14} />
            </Link>
          </div>
          <span className="hero-vertical">VELORA · HANDLOOM & TAILORING</span>
        </div>
      </section>

      <section className="service-strip" aria-label={t("home.serviceAria")}>
        <span><Truck size={15} /> {t("home.serviceDelivery")}</span>
        <span><Ruler size={15} /> {t("home.serviceFit")}</span>
        <span><Check size={15} /> {t("home.serviceReturns")}</span>
        <span><Store size={15} /> {t("home.serviceSellers")}</span>
      </section>

      <section className="carousel-section" aria-label={t("home.featuredAria")}>
        <HeroCarousel slides={slides} />
      </section>

      <section className="departments">
        <SectionHead
          eyebrow={t("home.deptEyebrow")}
          title={<>{t("home.deptTitle")} <em>{t("home.deptAccent")}</em></>}
          action={<Link to="/shop" className="text-link">{t("home.allDepartments")} <ArrowRight size={14} /></Link>}
        />
        <div className="department-grid">
          {categories.map((c, i) => (
            <Link to={departmentHref(c.label)} className={`dept-card dept-${i + 1}`} key={c.slug}>
              <img src={c.image} alt="" loading="lazy" />
              <div className="dept-copy">
                <b>{t(`dept.${c.slug}`, c.label)}</b>
                <small>{t(`dept.${c.slug}.tagline`, c.tagline)}</small>
              </div>
              <span className="dept-arrow"><ArrowUpRight size={15} /></span>
            </Link>
          ))}
        </div>
      </section>

      <Reveal>
        <section className="shelf-section">
          <SectionHead
            eyebrow={t("home.justIn")}
            title={<>{t("home.newThisWeek")} <em>{t("home.newThisWeekAccent")}</em></>}
            caption={t("home.newThisWeekCaption")}
            action={<Link to="/new" className="text-link">{t("home.viewAllNew")} <ArrowRight size={14} /></Link>}
          />
          <div className="product-grid cols-4">
            {newIn.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="editorial-band">
          <GlowField />
          <div className="editorial-art">
            <img src="/images/aranya-genda-lehenga.jpg" alt={t("home.s1.alt")} loading="lazy" />
            <span className="editorial-tag">{t("home.editorialTag")}</span>
          </div>
          <div className="editorial-copy">
            <span className="eyebrow">{t("home.festiveEdit")}</span>
            <h2>{t("home.editorialTitle")}<br /><em>{t("home.editorialAccent")}</em></h2>
            <p>{t("home.editorialBody")}</p>
            <ul className="editorial-list">
              <li>{t("home.editorialLi1")}</li>
              <li>{t("home.editorialLi2")}</li>
              <li>{t("home.editorialLi3")}</li>
            </ul>
            <Btn to="/shop?category=Ethnic%20Wear" variant="dark" iconRight={<ArrowRight size={15} />}>{t("home.s1.cta")}</Btn>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="discovery-band">
          <div className="discovery-copy">
            <span className="eyebrow"><Sparkles size={12} /> {t("home.discoveryEyebrow")}</span>
            <h2>{t("home.discoveryTitle")}<br /><em>{t("home.discoveryAccent")}</em></h2>
            <p>{t("home.discoveryBody")}</p>
            <div className="discovery-actions">
              <Btn to="/search" variant="accent" icon={<Camera size={16} />}>{t("home.startWithImage")}</Btn>
              <Btn to="/search" variant="ghost" iconRight={<ArrowRight size={15} />}>{t("home.describeLook")}</Btn>
            </div>
            <div className="sample-searches">
              <span className="eyebrow">{t("home.trySearch")}</span>
              {SAMPLE_SEARCHES.map((q) => (
                <button key={q} type="button" className="spot" onClick={() => nav(`/search?q=${encodeURIComponent(q)}`)}>
                  <i className="spot-glow" aria-hidden="true" />
                  <span>{q}</span><ArrowUpRight size={13} />
                </button>
              ))}
            </div>
          </div>
          <div className="discovery-visual">
            <Ripple />
            <div className="search-demo">
              <div className="search-demo-bar">
                <Camera size={16} />
                <span>A pastel green kurta for a daytime wedding under ₹2,000</span>
              </div>
              <div className="search-demo-chips">
                <span>Kurta set</span><span>Sage</span><span>Wedding</span><span>Under ₹2,000</span>
              </div>
              <div className="search-demo-results">
                {live.filter((p) => p.category === "Ethnic Wear" && p.price <= 2000).slice(0, 3).map((p) => (
                  <Link to={`/product/${p.id}`} key={p.id}>
                    <img src={p.image} alt="" loading="lazy" />
                    <span><b>{p.name}</b><small>{money(p.price)} · {p.color}</small></span>
                  </Link>
                ))}
              </div>
              <small className="demo-caption">{t("home.demoCaption")}</small>
            </div>
            {recentSearches.length > 0 && (
              <div className="recent-searches">
                <span className="eyebrow">{t("home.recentSearches")}</span>
                {recentSearches.slice(0, 3).map((q) => (
                  <Link key={q} to={`/search?q=${encodeURIComponent(q)}`}>{q}</Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="shelf-section">
          <SectionHead
            eyebrow={t("home.mostLoved")}
            title={<>{t("home.trending")} <em>{t("home.trendingAccent")}</em></>}
            caption={t("home.trendingCaption")}
            action={<Link to="/shop?sort=popular" className="text-link">{t("home.shopBestsellers")} <ArrowRight size={14} /></Link>}
          />
          <ScrollCarousel label={t("home.trendingAria")}>
            {trending.map((p) => <ProductCard key={p.id} product={p} />)}
          </ScrollCarousel>
        </section>
      </Reveal>

      <Reveal>
        <section className="fit-band">
          <GlowField />
          <div className="fit-band-art">
            <img src="/images/velora-reference.jpg" alt={t("home.s4.alt")} loading="lazy" />
            <div className="fit-float">
              <span className="eyebrow">{t("home.fitEyebrow")}</span>
              <b>{t("home.fitSuggested")}</b>
              <small>{t("home.fitSuggestedNote")}</small>
              <span className="fit-float-note">{t("home.fitFloatNote")}</span>
            </div>
          </div>
          <div className="fit-band-copy">
            <span className="eyebrow"><Ruler size={12} /> {t("home.fitIntelligence")}</span>
            <h2>{t("home.fitTitle")}<br /><em>{t("home.fitAccent")}</em></h2>
            <p>{t("home.fitBody")}</p>
            <div className="fit-options">
              <Link to="/fit" className="fit-option spot">
                <i className="spot-glow" aria-hidden="true" />
                <span className="fit-option-icon"><Ruler size={18} /></span>
                <span><b>{t("home.fastPath")}</b><small>{t("home.fastPathNote")}</small></span>
                <ArrowUpRight size={15} />
              </Link>
              <Link to="/fit?mode=precision" className="fit-option spot">
                <i className="spot-glow" aria-hidden="true" />
                <span className="fit-option-icon"><ScanFace size={18} /></span>
                <span><b>{t("home.precisionScan")}</b><small>{t("home.precisionScanNote")}</small></span>
                <ArrowUpRight size={15} />
              </Link>
            </div>
            <Btn to="/fit" variant="dark" iconRight={<ArrowRight size={15} />}>{t("home.findMyFit")}</Btn>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="ctl-band">
          <Meteors />
          <div>
            <span className="eyebrow"><Heart size={12} /> {t("home.ctlEyebrow")}</span>
            <h2>{t("home.ctlTitle")}<br /><em>{t("home.ctlAccent")}</em></h2>
            <p>{t("home.ctlBody")}</p>
            <Btn to="/cart" variant="outline" iconRight={<ArrowRight size={15} />}>{t("home.ctlCta")}</Btn>
          </div>
          <div className="ctl-demo">
            <div className="ctl-base">
              <img src="/images/aranya-marigold-kurta.jpg" alt="" loading="lazy" />
              <span><b>Marigold Handblock Kurta</b><small>{t("home.ctlInBag")}</small></span>
              <b>{money(1899)}</b>
            </div>
            <span className="ctl-plus" aria-hidden="true">+</span>
            <div className="ctl-add">
              <img src="/images/aranya-marigold-dupatta.jpg" alt="" loading="lazy" />
              <span>
                <b>Marigold Bandhani Dupatta</b>
                <small>{t("home.ctlOfferNote")}</small>
              </span>
              <div><b>{money(699)}</b><del>{money(899)}</del></div>
              <button type="button" onClick={() => nav("/product/VLR-3013")}>{t("home.ctlAdd")} <span aria-hidden="true">+</span></button>
            </div>
            <p className="ctl-caption">{t("home.ctlCaption")}</p>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="shelf-section">
          <SectionHead
            eyebrow={t("home.festiveEdit")}
            title={<>{t("home.festiveSectionTitle")} <em>{t("home.festiveSectionAccent")}</em></>}
            action={<Link to="/shop?category=Ethnic%20Wear" className="text-link">{t("home.shopAllEthnic")} <ArrowRight size={14} /></Link>}
          />
          <div className="product-grid cols-4">
            {festive.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      </Reveal>

      <section className="brand-marquee" aria-label={t("home.brandsAria")}>
        <div className="marquee-track">
          {[...brands, ...brands].map((b, i) => (
            <Link key={`${b}-${i}`} to={`/shop?brand=${encodeURIComponent(b)}`}>
              {b}<span aria-hidden="true">✳</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="marquee-rows" aria-label={t("home.occasionsAria")}>
        <MarqueeRow items={OCCASION_ROW.map((item) => t(`filterOcc.${item}`, item))} label={t("home.occasionsLabel")} />
        <MarqueeRow items={CRAFT_ROW} reverse label={t("home.craftsLabel")} />
      </section>

      <section className="seller-band">
        <GlowField />
        <i className="dot-grid" aria-hidden="true" />
        <div>
          <span className="eyebrow">{t("home.sellerEyebrow")}</span>
          <h2>{t("home.sellerTitle")}<br /><em>{t("home.sellerAccent")}</em></h2>
        </div>
        <p>{t("home.sellerBody")}</p>
        <Btn to="/sell" variant="accent" iconRight={<ArrowUpRight size={15} />}>{t("home.becomeSeller")}</Btn>
      </section>
    </>
  );
}

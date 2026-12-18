import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { CATEGORIES } from "../../data/catalog.js";
import "./HomeHero.css";

const SLIDES = [
  { label: "Daily deals", title: ["Great value,", "every day"], cta: "Today's deals", to: "/deals" },
  { label: "Fresh picks", category: "fresh-produce", title: ["Freshness", "at Your Doorstep"], cta: "Shop now", to: "/collections" },
  { label: "Spice cupboard", category: "spices", title: ["Spices that feel", "like home"], cta: "Explore spices", to: "/collections" },
];

export default function HomeHero() {
  const [i, setI] = useState(0);
  const start = useRef(null);
  const go = n => setI((n + SLIDES.length) % SLIDES.length);
  const slide = SLIDES[i];

  const photo = slide.category && CATEGORIES.find(c => c.slug === slide.category)?.image;

  return (
    <section className="daily-banner wrap" data-theme-name={slide.category || "deals"} aria-label="Store highlights"
      onTouchStart={e => { start.current = e.touches.length === 1 ? e.touches[0] : null; }}
      onTouchCancel={() => { start.current = null; }}
      onTouchEnd={e => {
        if (!start.current) return;
        const dx = e.changedTouches[0].clientX - start.current.clientX;
        const dy = e.changedTouches[0].clientY - start.current.clientY;
        start.current = null;
        if (Math.abs(dx) > Math.max(45, Math.abs(dy))) go(dx < 0 ? i + 1 : i - 1);
      }}>
      <img key={slide.label} className={photo ? "daily-photo category-photo" : "daily-photo"} src={photo || "/auth-basket.webp"} alt=""
        draggable="false" onError={e => {
          if (!e.currentTarget.src.endsWith("/auth-basket.webp")) e.currentTarget.src = "/auth-basket.webp";
        }} />
      <div key={i} className="daily-copy">
        <small>{slide.label}</small>
        <h1>{slide.title[0]}<br /><span>{slide.title[1]}</span></h1>
        <Link to={slide.to}>{slide.cta} <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      <div className="daily-pager">
        {SLIDES.map((s,n) => <button key={s.label} type="button" aria-label={s.label}
          aria-pressed={n === i} onClick={() => go(n)} />)}
      </div>
    </section>
  );
}


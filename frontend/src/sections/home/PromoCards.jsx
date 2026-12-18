import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { CATEGORIES } from "../../data/catalog.js";
import "./PromoCards.css";

const SLIDES = [
  { label: "Daily deals", title: ["Great value,", "every day"], cta: "Today's deals", to: "/deals" },
  { label: "Fresh picks", category: "fresh-produce", title: ["Freshness", "at Your Doorstep"], cta: "Shop now", to: "/collections" },
  { label: "Spice cupboard", category: "spices", title: ["Spices that feel", "like home"], cta: "Explore spices", to: "/collections" },
];

function PromoCard({ slide }) {
  const photo = slide.category && CATEGORIES.find(c => c.slug === slide.category)?.image;
  return (
    <article className="daily-banner" data-theme-name={slide.category || "deals"}>
      <img className={photo ? "daily-photo category-photo" : "daily-photo"} src={photo || "/auth-basket.webp"} alt=""
        draggable="false" onError={e => {
          if (!e.currentTarget.src.endsWith("/auth-basket.webp")) e.currentTarget.src = "/auth-basket.webp";
        }} />
      <div className="daily-copy">
        <small>{slide.label}</small>
        <h2>{slide.title[0]}<br /><span>{slide.title[1]}</span></h2>
        <Link to={slide.to}>{slide.cta} <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
    </article>
  );
}

export default function PromoCards() {
  const rail = useRef(null);
  const [active, setActive] = useState(0);

  function updateActive() {
    const track = rail.current;
    const step = track.children[1].offsetLeft - track.children[0].offsetLeft;
    if (track.scrollWidth > track.clientWidth && step > 0) {
      setActive(Math.max(0, Math.min(SLIDES.length - 1, Math.round(track.scrollLeft / step))));
    }
  }

  return (
    <section className="daily-promos wrap" aria-label="Store highlights">
      <div className="daily-rail no-scrollbar" ref={rail} onScroll={updateActive}>
        {SLIDES.map(slide => <PromoCard key={slide.label} slide={slide} />)}
      </div>
      <div className="daily-pager">
        {SLIDES.map((slide, n) => (
          <button key={slide.label} type="button" aria-label={slide.label} aria-pressed={n === active}
            onClick={() => rail.current.scrollTo({ left: rail.current.children[n].offsetLeft })} />
        ))}
      </div>
    </section>
  );
}

import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { CATEGORIES } from "../../data/catalog.js";
import "./HomeHero.css";

const CARDS = [
  { label: "Daily deals", title: ["Great value,", "every day"], cta: "Today's deals", to: "/deals" },
  { label: "Fresh picks", category: "fresh-produce", title: ["Freshness", "at Your Doorstep"], cta: "Shop now", to: "/collections" },
  { label: "Spice cupboard", category: "spices", title: ["Spices that feel", "like home"], cta: "Explore spices", to: "/collections" },
];

export default function HomeHighlights() {
  const rail = useRef(null);
  const [active, setActive] = useState(0);

  function updatePage() {
    const track = rail.current;
    const first = track.firstElementChild;
    if (!first) return;
    const next = Array.from(track.children).findLastIndex(
      (card) => card.offsetLeft - first.offsetLeft <= track.scrollLeft + track.clientWidth / 2,
    );
    setActive(Math.max(0, next));
  }

  function go(index) {
    const track = rail.current;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({
      left: track.children[index].offsetLeft - track.firstElementChild.offsetLeft,
      behavior: reducedMotion ? "instant" : "smooth",
    });
  }

  return <section className="home-highlights wrap" aria-label="Store highlights">
    <div className="home-highlights-rail" ref={rail} onScroll={updatePage}>
      {CARDS.map((card) => {
        const photo = card.category && CATEGORIES.find(({ slug }) => slug === card.category)?.image;
        return <article key={card.label} className="daily-banner" data-theme-name={card.category || "deals"}>
          <img className={photo ? "daily-photo category-photo" : "daily-photo"} src={photo || "/auth-basket.webp"} alt=""
            loading="lazy" draggable="false" onError={(event) => {
              if (!event.currentTarget.src.endsWith("/auth-basket.webp")) event.currentTarget.src = "/auth-basket.webp";
            }} />
          <div className="daily-copy">
            <small>{card.label}</small>
            <h2>{card.title[0]}<br /><span>{card.title[1]}</span></h2>
            <Link to={card.to}>{card.cta} <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </article>;
      })}
    </div>
    <div className="home-highlights-pager">
      {CARDS.map((card, index) => <button key={card.label} type="button"
        aria-label={card.label} aria-pressed={active === index} onClick={() => go(index)} />)}
    </div>
  </section>;
}

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Gem, Headphones, Tag, Truck } from "lucide-react";
import { img, hideBroken } from "../../utils/helpers.js";
import "../../hero.css";

/* To use your own banner photos: put them in public/hero/ and add  src: "/hero/banner-1.jpg"  to a slide.
   Best photo: wide, main subject (basket of vegetables) on the RIGHT side. */
const SLIDES = [
  { title: ["Freshness", "at Your Doorstep"], sub: ["Premium quality groceries", "for a healthier life"], cta: "Shop now", to: "/categories",
    photo: "photo-1488459716781-31db52582fe9", emoji: "🧺", sticker: ["Good Food", "Good Mood"] },
  { title: ["Spices that feel", "like home"], sub: ["Authentic South Asian flavours,", "delivered fresh"], cta: "Explore spices", to: "/categories",
    photo: "photo-1596040033229-a9821ebd058d", emoji: "🌶️", sticker: ["Made with", "Love"] },
  { title: ["Great value,", "every day"], sub: ["Daily deals and combos —", "save more, shop together"], cta: "Today's deals", to: "/deals",
    photo: "photo-1542838132-92c53300491e", emoji: "🛒", sticker: ["Great", "Savings"] },
];

const PERKS = [
  [Gem, "Premium Quality", "Fresh & trusted"],
  [Tag, "Great Value", "Every day"],
  [Truck, "Fast & Reliable", "Delivery"],
  [Headphones, "Friendly Support", "Always here"],
];

export default function HomeHero() {
  const navigate = useNavigate();
  const [i, setI] = useState(0);
  const [touchX, setTouchX] = useState(null);
  const go = (n) => setI((n + SLIDES.length) % SLIDES.length);

  useEffect(() => {
    const t = setTimeout(() => go(i + 1), 5500);
    return () => clearTimeout(t);
  }, [i]);

  return (
    <section className="hv">
      <div
        className="hv-stage"
        onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX === null) return;
          const d = e.changedTouches[0].clientX - touchX;
          if (Math.abs(d) > 45) go(d < 0 ? i + 1 : i - 1);
          setTouchX(null);
        }}
      >
        {SLIDES.map((s, n) => (
          <div key={n} className={`hv-slide ${n === i ? "on" : ""}`} aria-hidden={n !== i}>
            <div className="hv-img">
              <span>{s.emoji}</span>
              <img src={s.src || img(s.photo, 1400)} alt="" loading={n === 0 ? "eager" : "lazy"} onError={hideBroken} />
            </div>

            <div className="hv-copy">
              <h1><span>{s.title[0]}</span><span>{s.title[1]}</span></h1>
              <p>{s.sub[0]}<br />{s.sub[1]}</p>
              <button className="hv-btn" onClick={() => navigate(s.to)}>{s.cta} <ArrowRight size={17} /></button>
            </div>

            <div className="hv-sticker"><span>{s.sticker[0]}</span><span>{s.sticker[1]}</span></div>
          </div>
        ))}

        <img className="hv-leaf l1" src="/logo/leaf.png" alt="" aria-hidden="true" />
        <img className="hv-leaf l2" src="/logo/leaf.png" alt="" aria-hidden="true" />

        <div className="hv-dots">
          {SLIDES.map((_, n) => (
            <button key={n} className={n === i ? "on" : ""} onClick={() => go(n)} aria-label={`Banner ${n + 1}`} />
          ))}
        </div>
      </div>

      <ul className="hv-perks">
        {PERKS.map(([Icon, t, s]) => (
          <li key={t}><i><Icon size={20} /></i><div><b>{t}</b><small>{s}</small></div></li>
        ))}
      </ul>
    </section>
  );
}
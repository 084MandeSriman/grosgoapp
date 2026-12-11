import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, Minus, Plus, Star } from "lucide-react";
import HomeHero from "../sections/home/HomeHero.jsx";
import ProductArt from "../components/ui/ProductArt.jsx";
import ProductLink from "../components/ui/ProductLink.jsx";
import { PRODUCTS } from "../data/products.js";
import { CATEGORIES, DEALS, COMBOS } from "../data/catalog.js";
import { hideBroken, money } from "../utils/helpers.js";
import "./home-products.css";

function SectionTitle({ title, to }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3 px-6 md:mb-3 md:px-0">
      <h2 className="flex items-center gap-2 text-[19px] font-extrabold leading-tight tracking-tight text-gg-ink md:text-[26px]">
        <span className="h-5 w-1 rounded-full bg-gg-orange md:h-6" />{title}
      </h2>
      {to && (
        <Link
          to={to}
          aria-label={`See all ${title}`}
          className="group inline-flex h-8 shrink-0 items-center gap-2 text-[13px] font-extrabold tracking-wide text-gg-green transition duration-200 active:scale-95 md:h-9 md:text-sm"
        >
          See all
          <span className="grid size-7 place-items-center rounded-full bg-gg-green text-gg-paper transition duration-200 group-hover:bg-gg-dark group-active:bg-gg-dark md:size-8">
            <ArrowRight size={14} strokeWidth={3} className="transition duration-200 group-hover:translate-x-0.5 group-active:translate-x-0.5" />
          </span>
        </Link>
      )}
    </div>
  );
}

/* ---------- product tile ---------- */
function ProductTile({ p, qty, add, decrement, onAdd }) {
  const card = useRef(null);
  return (
    <article ref={card} className="home-product-card">
      <ProductLink id={p.id} aria-label={p.name} className="home-product-photo">
        <ProductArt product={p} />
      </ProductLink>

      <div className="home-product-info">
        <span className="home-product-rating" aria-label={`Rated ${p.rating} out of 5`}>
          <Star size={11} fill="currentColor" aria-hidden="true" /> {p.rating}
        </span>
        <h3><ProductLink id={p.id}>{p.name}</ProductLink></h3>
        <p className="home-product-unit">{p.unit}</p>

        <div className="home-product-purchase">
          <strong>{money(p.price)}</strong>
          {qty > 0 ? (
            <div className="home-product-stepper" role="group" aria-label={`Quantity for ${p.name}`}>
              <button type="button" aria-label="Remove one" onClick={() => decrement(p.id)}><Minus size={14} /></button>
              <output>{qty}</output>
              <button type="button" aria-label="Add one" onClick={() => add(p.id)}><Plus size={14} /></button>
            </div>
          ) : (
            <button type="button" className="home-product-add" aria-label={`Add ${p.name} to basket`}
              onClick={() => onAdd(p.id, card.current?.querySelector("img, .art-tile"))}>
              ADD
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function ProductRow({ title, to, items, cart, add, decrement, onAdd }) {
  const rail = useRef(null);
  const railId = useId();
  const [edges, setEdges] = useState({ previous: false, next: false });

  useEffect(() => {
    const track = rail.current;
    const update = () => setEdges({
      previous: track.scrollLeft > 2,
      next: track.scrollLeft + track.clientWidth < track.scrollWidth - 2,
    });
    const resize = new ResizeObserver(update);
    resize.observe(track);
    update();
    track.addEventListener("scroll", update, { passive: true });
    return () => {
      resize.disconnect();
      track.removeEventListener("scroll", update);
    };
  }, [items.length]);

  const slide = (direction) => {
    const track = rail.current;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({ left: direction * track.clientWidth * 0.8, behavior: reducedMotion ? "instant" : "smooth" });
  };

  return (
    <section className="home-product-section">
      <SectionTitle title={title} to={to} />
      <div className="home-product-carousel">
        <div id={railId} ref={rail} className="home-product-rail no-scrollbar">
          {items.map((p) => <ProductTile key={p.id} p={p} qty={cart[p.id] || 0} add={add} decrement={decrement} onAdd={onAdd} />)}
        </div>
        {edges.previous && <button type="button" className="home-product-arrow previous" aria-label={`Previous ${title} products`} aria-controls={railId} onClick={() => slide(-1)}><ChevronLeft size={21} /></button>}
        {edges.next && <button type="button" className="home-product-arrow next" aria-label={`More ${title} products`} aria-controls={railId} onClick={() => slide(1)}><ChevronRight size={21} /></button>}
      </div>
    </section>
  );
}

export default function Home({ cart, add, decrement, authenticated, onAdd, userName }) {
  const bestSellers = [...PRODUCTS].sort((a, b) => b.popularity - a.popularity).slice(0, 10);
  const aisleRows = CATEGORIES
    .map((c) => ({ c, items: PRODUCTS.filter((p) => p.category === c.match) }))
    .filter((r) => r.items.length >= 3)
    .slice(0, 3);
  const row = { cart, add, decrement, onAdd };

  return (
    <>
    <HomeHero />
    <div className="mx-auto max-w-[1240px] pb-4 md:px-6 md:pb-10">
      {/* category circles */}
      <section className="mt-3 md:mt-6">
        <SectionTitle title="Shop by category" />
        <div className="grid grid-cols-4 gap-x-3 gap-y-3.5 px-6 md:grid-cols-8 md:gap-y-5 md:px-0">
          {CATEGORIES.slice(0, 7).map((c) => (
            <Link key={c.slug} to={`/categories/${c.slug}`} className="group flex flex-col items-center gap-1.5 text-center active:scale-95">
              <span className="relative grid size-[68px] place-items-center overflow-hidden rounded-full bg-gg-cream text-2xl shadow-md ring-[3px] ring-gg-paper md:size-24 md:text-4xl">
                {c.icon}
                <img src={c.image} alt="" loading="lazy" onError={hideBroken} className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-110" />
              </span>
              <span className="line-clamp-2 text-[11px] font-bold leading-tight text-gg-ink md:text-[13px]">{c.title}</span>
            </Link>
          ))}
          <Link to="/categories" aria-label="See all categories" className="group flex flex-col items-center gap-1.5 text-center active:scale-95">
            <span className="grid size-[68px] place-items-center rounded-full bg-gradient-to-br from-gg-green to-gg-dark text-gg-paper shadow-lg shadow-gg-green/30 ring-[3px] ring-gg-paper transition duration-200 group-hover:shadow-xl md:size-24">
              <ArrowRight size={26} strokeWidth={2.75} className="transition duration-200 group-hover:translate-x-1 group-active:translate-x-1" />
            </span>
            <span className="rounded-full bg-gg-green/10 px-2.5 py-0.5 text-[11px] font-extrabold leading-tight tracking-wide text-gg-green md:text-[13px]">See all</span>
          </Link>
        </div>
      </section>

                  {/* deals + combos : one rich banner */}
      <section className="mt-4 mb-1 px-6 md:mt-6 md:px-0">
        <div className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-gg-dark via-gg-dark to-gg-green p-4 pr-3 shadow-[0_18px_34px_-16px_rgba(44,69,37,.7),inset_0_1px_0_rgba(255,255,255,.18)] md:rounded-[32px] md:p-8 md:pr-10">
          {/* background decoration */}
          <span className="absolute -right-20 -top-24 -z-10 size-72 rounded-full border border-[#f4c95d]/30 md:size-[26rem]" />
          <span className="absolute -right-8 -top-10 -z-10 size-44 rounded-full border border-[#f4c95d]/20" />
          <span className="absolute -bottom-12 -left-10 -z-10 size-40 rounded-full bg-gg-green/50 blur-2xl" />
          <span className="absolute inset-0 -z-10 opacity-50 [background-image:radial-gradient(rgba(255,255,255,.12)_1px,transparent_1px)] [background-size:16px_16px]" />

          <div className="flex items-center justify-between gap-2 md:gap-6">
            {/* left: text */}
            <div className="min-w-0 flex-1">
              <span className="inline-block bg-gradient-to-b from-[#f7d774] to-[#e0a92b] px-4 py-1 text-[11px] font-extrabold tracking-wide text-gg-dark shadow-md [clip-path:polygon(0_0,100%_0,94%_50%,100%_100%,0_100%,6%_50%)] md:text-sm">
                Great Value
              </span>
              <h2 className="mt-2 text-[30px] font-extrabold leading-[1.02] tracking-tight text-white md:text-5xl">
                Deals <span className="text-[#f4c95d]">&amp;</span>
                <br />
                <span className="text-[#f4c95d]">Combos</span>
              </h2>
              <p className="mt-1.5 text-[13px] font-medium text-white/85 md:text-base">Shop smart. Save more.</p>

              <div className="mt-3.5 flex items-center gap-2">
                <Link to="/deals"
                  className="group inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] border-[#f4c95d] px-3.5 text-xs font-extrabold tracking-wide text-[#f4c95d] transition duration-200 hover:bg-[#f4c95d]/10 active:scale-95 md:h-11 md:px-5 md:text-sm">
                  Offers
                  <ArrowRight size={14} strokeWidth={2.75} className="transition duration-200 group-hover:translate-x-1 group-active:translate-x-1" />
                </Link>
                <Link to="/combos"
                  className="group inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-b from-[#f7d774] to-[#e0a92b] px-3.5 text-xs font-extrabold tracking-wide text-gg-dark shadow-md shadow-black/20 transition duration-200 active:scale-95 md:h-11 md:px-5 md:text-sm">
                  Combos
                  <ArrowRight size={14} strokeWidth={2.75} className="transition duration-200 group-hover:translate-x-1 group-active:translate-x-1" />
                </Link>
              </div>
            </div>

            {/* right: gold ring + photo + Best Price badge */}
            <div className="relative shrink-0">
              <span className="absolute -inset-2 rounded-full bg-[#f4c95d]/15 blur-md" />
              <span className="relative grid size-[124px] place-items-center overflow-hidden rounded-full bg-gg-cream text-6xl shadow-xl ring-[3px] ring-[#f4c95d] md:size-52 md:text-8xl">
                🧺
                {DEALS[0]?.image && <img src={DEALS[0].image} alt="" loading="lazy" onError={hideBroken} className="absolute inset-0 h-full w-full object-cover" />}
              </span>
              <span className="absolute -bottom-1 -right-2 grid size-[56px] rotate-6 place-items-center rounded-full bg-gradient-to-br from-[#f7d774] to-[#e0a92b] text-center text-[10px] font-extrabold leading-[1.05] text-gg-dark shadow-lg ring-2 ring-[#fff3c4]/70 md:-right-3 md:size-20 md:text-sm">
                Best<br />Price
              </span>
            </div>
          </div>
        </div>
      </section>
      {/* best sellers */}
      <ProductRow title="Best sellers" to="/best-sellers" items={bestSellers} {...row} />

      {/* aisle rows */}
      {aisleRows.map(({ c, items }) => (
        <ProductRow key={c.slug} title={c.title} to={`/categories/${c.slug}`} items={items} {...row} />
      ))}

    </div>
    </>
  );
}

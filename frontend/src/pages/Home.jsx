import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import HomeHero from "../sections/home/HomeHero.jsx";
import ProductTile from "../components/ui/ProductTile.jsx";
import { PRODUCTS, bestSellerProducts, onePoundProducts, sortByPopularity } from "../data/products.js";
import { CATEGORIES } from "../data/catalog.js";
import { hideBroken } from "../utils/helpers.js";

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
  const allProducts = [...PRODUCTS].sort(sortByPopularity);
  const bestSellers = bestSellerProducts(PRODUCTS);
  const budgetProducts = onePoundProducts(allProducts);
  const row = { cart, add, decrement, onAdd };

  return (
    <>
    <HomeHero />
    <div className="mx-auto max-w-[1240px] pb-4 md:px-6 md:pb-10">
      {CATEGORIES.length > 0 && <section className="mt-3 md:mt-6">
        <SectionTitle title="Shop by collection" />
        <div className="grid grid-cols-3 gap-x-3.5 gap-y-4 px-6 pt-1 md:grid-cols-8 md:gap-x-3 md:gap-y-5 md:px-0 md:pt-0">
          {CATEGORIES.map((c, index) => (
            <Link key={c.slug} to={`/collections/${c.slug}`} className={`group flex min-w-0 flex-col items-center gap-1.5 rounded-[20px] text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gg-green active:scale-95 ${index >= 7 ? "md:hidden" : ""}`}>
              <span aria-hidden="true" className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-[20px] bg-gg-cream text-3xl md:w-24 md:max-w-full md:rounded-full md:text-4xl md:shadow-md md:ring-[3px] md:ring-gg-paper">
                {c.icon}
                {c.image && <img src={c.image} alt="" loading="lazy" onError={hideBroken} className="absolute inset-0 h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105" />}
              </span>
              <span className="text-[13px] font-medium leading-tight text-gg-ink md:line-clamp-2 md:font-bold">{c.title}</span>
            </Link>
          ))}
          <Link to="/collections" aria-label="See all collections" className="group hidden flex-col items-center gap-1.5 text-center active:scale-95 md:flex">
            <span className="grid aspect-square w-24 max-w-full place-items-center rounded-full bg-gradient-to-br from-gg-green to-gg-dark text-gg-paper shadow-lg shadow-gg-green/30 ring-[3px] ring-gg-paper">
              <ArrowRight size={26} strokeWidth={2.75} className="motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
            </span>
            <span className="rounded-full bg-gg-green/10 px-2.5 py-0.5 text-[13px] font-extrabold leading-tight tracking-wide text-gg-green">See all</span>
          </Link>
        </div>
      </section>}

      {bestSellers.length > 0 && (
        <ProductRow title="Best sellers" to="/best-sellers" items={bestSellers} {...row} />
      )}

      {budgetProducts.length > 0 && (
        <ProductRow title="£1 or less" to="/all-products?collection=under-1" items={budgetProducts} {...row} />
      )}

      <ProductRow title="All products" to="/all-products" items={allProducts} {...row} />

    </div>
    </>
  );
}

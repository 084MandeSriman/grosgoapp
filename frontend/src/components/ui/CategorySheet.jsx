import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import BottomSheet from "./BottomSheet.jsx";
import ProductTile from "./ProductTile.jsx";
import { CATEGORIES } from "../../data/catalog.js";
import { PRODUCTS } from "../../data/products.js";

/* any screen can call openCategory("rice") on phones to slide this sheet up */
export const isPhone = () => window.matchMedia("(max-width: 760px)").matches;
export const openCategory = (slug) => window.dispatchEvent(new CustomEvent("grosgo-open-category", { detail: slug }));

export default function CategorySheet({ cart = {}, add, decrement, onAdd }) {
  const [slug, setSlug] = useState(null);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    const h = (e) => { setSlug(e.detail); setOpen(true); };
    window.addEventListener("grosgo-open-category", h);
    return () => window.removeEventListener("grosgo-open-category", h);
  }, []);
  useEffect(() => { setOpen(false); }, [pathname]);

  const cat = CATEGORIES.find((c) => c.slug === slug);
  const items = cat ? PRODUCTS.filter((p) => p.category === cat.match) : [];

  return (
    <BottomSheet
      open={open}
      onClose={() => setOpen(false)}
      title={cat ? cat.title : ""}
      subtitle={cat ? `${items.length} products` : ""}
      icon={cat?.icon}
      maxHeight="82dvh"
      footer={cat && <Link to={`/categories/${cat.slug}`} className="button button-dark full-button sh-all">See all in {cat.title} <ArrowRight size={16} /></Link>}
    >
      <div className="compact-product-grid">
        {items.map((p) => (
          <ProductTile key={p.id} p={p} qty={cart[p.id] || 0} add={add} decrement={decrement} onAdd={onAdd} />
        ))}
      </div>
    </BottomSheet>
  );
}

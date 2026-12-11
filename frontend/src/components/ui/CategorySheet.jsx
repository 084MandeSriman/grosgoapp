import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRight, Minus, Plus } from "lucide-react";
import BottomSheet from "./BottomSheet.jsx";
import WishlistButton from "./WishlistButton.jsx";
import ProductArt from "./ProductArt.jsx";
import ProductLink from "./ProductLink.jsx";
import { CATEGORIES } from "../../data/catalog.js";
import { PRODUCTS } from "../../data/products.js";
import { money } from "../../utils/helpers.js";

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
      <div className="sh-list">
        {items.map((p, i) => {
          const q = cart[p.id] || 0;
          return (
            <motion.div key={p.id} className="sh-row" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 + Math.min(i, 7) * 0.035, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
              <div className="wishlist-thumbnail"><ProductLink id={p.id} className="sh-thumb" aria-label={p.name}><ProductArt product={p} /></ProductLink><WishlistButton product={p} /></div>
              <div className="sh-info"><b><ProductLink id={p.id}>{p.name}</ProductLink></b><small>{p.unit}</small></div>
              <div className="sh-price">{money(p.price)}</div>
              {q > 0 ? (
                <div className="sh-step">
                  <button type="button" aria-label="Decrease quantity" onClick={() => decrement(p.id)}><Minus size={14} /></button>
                  <span>{q}</span>
                  <button type="button" aria-label="Increase quantity" onClick={() => add(p.id)}><Plus size={14} /></button>
                </div>
              ) : (
                <button type="button" className="sh-add" onClick={(e) => onAdd(p.id, e.currentTarget.closest(".sh-row")?.querySelector(".sh-thumb img, .sh-thumb .art-tile"))}>Add</button>
              )}
            </motion.div>
          );
        })}
      </div>
    </BottomSheet>
  );
}

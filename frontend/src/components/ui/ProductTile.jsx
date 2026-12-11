import { useRef } from "react";
import { Minus, Plus, Star } from "lucide-react";
import WishlistButton from "./WishlistButton.jsx";
import ProductArt from "./ProductArt.jsx";
import ProductLink from "./ProductLink.jsx";
import { money } from "../../utils/helpers.js";
import "../../pages/home-products.css";

export default function ProductTile({ p, qty, add, decrement, onAdd, bundleQuantity, compact = false }) {
  const card = useRef(null);
  const score = Math.min(5, Math.max(1, Math.round(Number(p.rating) * 10) / 10));
  const displayedRating = compact ? p.rating : score;
  const rating = (
    <span className="home-product-rating" data-rating={score >= 4 ? "high" : "low"} aria-label={`Rated ${displayedRating} out of 5`}>
      <Star size={11} fill="currentColor" aria-hidden="true" /> {displayedRating}
    </span>
  );
  return (
    <article ref={card} className={`home-product-card${compact ? "" : " product-card-stacked"}`}>
      <ProductLink id={p.id} aria-label={p.name} className="home-product-photo">
        <ProductArt product={p} />
      </ProductLink>
      <WishlistButton product={p} />

      <div className="home-product-info">
        {compact ? rating : <span className="home-product-category">{p.category}</span>}
        <h3><ProductLink id={p.id}>{p.name}</ProductLink></h3>
        {compact ? <p className="home-product-unit">{p.unit}</p> : (
          <div className="home-product-price-row">
            <span className="home-product-price">
              <strong>{money(p.price)}</strong>{p.unit && <small> / {p.unit}</small>}
            </span>
            {Number.isFinite(score) && rating}
          </div>
        )}
        {bundleQuantity > 0 && <span className="home-product-bundle-quantity">Qty {bundleQuantity} in bundle</span>}

        <div className="home-product-purchase">
          {compact && <strong>{money(p.price)}</strong>}
          {qty > 0 ? (
            <div className="home-product-stepper" role="group" aria-label={`Quantity for ${p.name}`}>
              <button type="button" aria-label="Remove one" onClick={() => decrement(p.id)}><Minus size={14} /></button>
              <output>{qty}</output>
              <button type="button" aria-label="Add one" disabled={qty >= Math.min(p.stock, 99)} onClick={() => add(p.id)}><Plus size={14} /></button>
            </div>
          ) : (
            <button type="button" className="home-product-add" disabled={p.stock <= 0} aria-label={`Add ${p.name} to basket`}
              onClick={() => onAdd(p.id, card.current?.querySelector("img, .art-tile"))}>
              {p.stock > 0 ? (compact ? "Add" : <>Add <Plus size={18} aria-hidden="true" /></>) : "Sold out"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

import { useRef } from "react";
import { Minus, Plus, Star } from "lucide-react";
import WishlistButton from "./WishlistButton.jsx";
import ProductArt from "./ProductArt.jsx";
import ProductLink from "./ProductLink.jsx";
import { money } from "../../utils/helpers.js";
import "../../pages/home-products.css";

export default function ProductTile({ p, qty, add, decrement, onAdd, bundleQuantity }) {
  const card = useRef(null);
  return (
    <article ref={card} className="home-product-card">
      <div className="home-product-media">
        <ProductLink id={p.id} aria-label={p.name} className="home-product-photo">
          <ProductArt product={p} />
        </ProductLink>
        <div className="home-product-controls">
          {qty > 0 ? (
            <div className="home-product-stepper" role="group" aria-label={`Quantity for ${p.name}`}>
              <button type="button" aria-label="Remove one" onClick={() => decrement(p.id)}><Minus size={14} /></button>
              <output>{qty}</output>
              <button type="button" aria-label="Add one" disabled={qty >= Math.min(p.stock, 99)} onClick={() => add(p.id)}><Plus size={14} /></button>
            </div>
          ) : (
            <button type="button" className="home-product-add" disabled={p.stock <= 0} aria-label={p.stock > 0 ? `Add ${p.name} to basket` : `${p.name} sold out`}
              onClick={() => onAdd(p.id, card.current?.querySelector("img, .art-tile"))}>
              {p.stock > 0 ? <Plus size={17} strokeWidth={2.5} aria-hidden="true" /> : "Sold out"}
            </button>
          )}
        </div>
      </div>
      <WishlistButton product={p} />
      <div className="home-product-info">
        <div className="home-product-title">
          <h3><ProductLink id={p.id}>{p.name}</ProductLink></h3>
          <span className="home-product-rating" aria-label={`Rated ${p.rating} out of 5`}>
            <Star size={12} fill="currentColor" aria-hidden="true" /> {p.rating}
          </span>
        </div>
        <div className="home-product-purchase">
          <strong>{money(p.price)}</strong>
          <span className="home-product-unit">{p.unit}</span>
        </div>
        {bundleQuantity > 0 && <span className="home-product-bundle-quantity">Qty {bundleQuantity} in bundle</span>}
      </div>
    </article>
  );
}

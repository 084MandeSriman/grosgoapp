import { useRef } from "react";
import { motion } from "motion/react";
import { Minus, Plus, Star } from "lucide-react";
import WishlistButton from "./WishlistButton.jsx";
import ProductArt from "./ProductArt.jsx";
import ProductLink from "./ProductLink.jsx";
import { money, EASE } from "../../utils/helpers.js";

export default function ProductCard({ product, qty, onAdd, onMinus, onPlus, index = 0, bundleQuantity }) {
  const cardRef = useRef(null);
  const fly = () => { onAdd(product.id, cardRef.current?.querySelector(".product-photo img, .product-photo .art-tile")); };

  return (
    <motion.article ref={cardRef} className="product-card" initial={{ opacity: 0, y: 26 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.5, delay: (index % 4) * 0.05, ease: EASE }}>
      <div className="product-photo">
        <ProductLink className="product-photo-link" id={product.id} aria-label={product.name}>
          <ProductArt product={product} />
        </ProductLink>
        <WishlistButton product={product} />
      </div>

      <div className="product-details">
        <h3><ProductLink id={product.id}>{product.name}</ProductLink></h3>
        {bundleQuantity && <small>Qty {bundleQuantity} in bundle</small>}

        <div className="product-priceline">
          <div className="price">{money(product.price)}{product.unit && <small> / {product.unit}</small>}</div>
          <span className="rating"><Star size={12} fill="currentColor" />{product.rating}</span>
        </div>

        <div className="product-bottom">
          {qty > 0 ? (
            <div className="stepper">
              <button onClick={() => onMinus(product.id)} aria-label="Decrease quantity"><Minus size={14} /></button>
              <motion.span key={qty} initial={{ y: 7, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>{qty}</motion.span>
              <button disabled={qty >= Math.min(product.stock, 99)} onClick={() => onPlus(product.id)} aria-label="Increase quantity"><Plus size={14} /></button>
            </div>
          ) : (
            <motion.button className="add-button" whileTap={{ scale: 0.9 }} disabled={product.stock <= 0} onClick={fly}>{product.stock > 0 ? <>Add <Plus size={14} /></> : "Sold out"}</motion.button>
          )}
        </div>
      </div>
    </motion.article>
  );
}

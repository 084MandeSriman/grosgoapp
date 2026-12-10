import { useRef, useState } from "react";
import { motion } from "motion/react";
import { Heart, Minus, Plus, Star } from "lucide-react";
import ProductArt from "./ProductArt.jsx";
import ProductLink from "./ProductLink.jsx";
import { money, EASE } from "../../utils/helpers.js";

export default function ProductCard({ product, qty, onAdd, onMinus, onPlus, index = 0, badge }) {
  const [liked, setLiked] = useState(false);
  const cardRef = useRef(null);
  const fly = () => { onAdd(product.id, cardRef.current?.querySelector(".product-photo img, .product-photo .art-tile")); };

  return (
    <motion.article ref={cardRef} className="product-card" initial={{ opacity: 0, y: 26 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.5, delay: (index % 4) * 0.05, ease: EASE }}>
      <div className="product-photo">
        <ProductLink className="product-photo-link" id={product.id} aria-label={product.name}>
          <ProductArt product={product} />
          {(badge || product.tag) && <span className="product-tag">{badge || product.tag}</span>}
        </ProductLink>
        <motion.button className={`heart-button ${liked ? "liked" : ""}`} aria-label="Save product" whileTap={{ scale: 0.8 }}
          animate={liked ? { scale: [1, 1.4, 1] } : { scale: 1 }} transition={{ duration: 0.35 }}
          onClick={(e) => { e.stopPropagation(); setLiked((v) => !v); }}>
          <Heart size={17} fill={liked ? "currentColor" : "none"} />
        </motion.button>
      </div>

      <div className="product-details">
        <div className="product-meta"><span>{product.category}</span></div>
        <h3><ProductLink id={product.id}>{product.name}</ProductLink></h3>

<div className="product-priceline">
  <div className="price">{money(product.price)}<small> / {product.unit}</small></div>
  <span className="rating"><Star size={12} fill="currentColor" />{product.rating}</span>
</div>

        <div className="product-bottom">
          {qty > 0 ? (
            <div className="stepper">
              <button onClick={() => onMinus(product.id)} aria-label="Decrease quantity"><Minus size={14} /></button>
              <motion.span key={qty} initial={{ y: 7, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>{qty}</motion.span>
              <button onClick={() => onPlus(product.id)} aria-label="Increase quantity"><Plus size={14} /></button>
            </div>
          ) : (
            <motion.button className="add-button" whileTap={{ scale: 0.9 }} onClick={fly}>ADD <Plus size={14} /></motion.button>
          )}
        </div>
      </div>
    </motion.article>
  );
} 

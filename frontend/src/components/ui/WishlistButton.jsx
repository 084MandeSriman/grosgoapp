import { motion } from "motion/react";
import { Heart } from "lucide-react";
import { useWishlist } from "../../hooks/useWishlist.jsx";

export default function WishlistButton({ product }) {
  const { ids, toggle } = useWishlist();
  const saved = ids.includes(product.id);

  return (
    <motion.button type="button" className={`heart-button ${saved ? "liked" : ""}`}
      aria-label={`Save ${product.name} to wishlist`} aria-pressed={saved}
      whileTap={{ scale: 0.85 }} onClick={() => toggle(product.id)}>
      <Heart size={18} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
    </motion.button>
  );
}

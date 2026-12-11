import { Link } from "react-router-dom";
import ProductCard from "../components/ui/ProductCard.jsx";
import { PRODUCTS } from "../data/products.js";
import { useWishlist } from "../hooks/useWishlist.jsx";

export default function WishlistPage({ cart, add, decrement, onAdd }) {
  const { ids } = useWishlist();
  const products = PRODUCTS.filter((product) => ids.includes(product.id));

  return (
    <main className="wrap page-content">
      <div className="page-intro"><h1>Wishlist</h1></div>
      {products.length ? (
        <div className="product-grid listing-grid">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} qty={cart[product.id] || 0}
              onAdd={onAdd} onMinus={decrement} onPlus={add} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h2>Your wishlist is empty</h2>
          <Link to="/categories" className="button button-dark">Browse categories</Link>
        </div>
      )}
    </main>
  );
}

import { Link } from "react-router-dom";
import ProductTile from "../components/ui/ProductTile.jsx";
import { PRODUCTS } from "../data/products.js";
import { useWishlist } from "../hooks/useWishlist.jsx";

export default function WishlistPage({ cart, add, decrement, onAdd }) {
  const { ids } = useWishlist();
  const products = PRODUCTS.filter((product) => ids.includes(product.id));

  return (
    <main className="wrap page-content">
      <div className="page-intro"><h1>Wishlist</h1></div>
      {products.length ? (
        <div className="compact-product-grid">
          {products.map((product) => (
            <ProductTile key={product.id} p={product} qty={cart[product.id] || 0}
              onAdd={onAdd} decrement={decrement} add={add} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h2>Your wishlist is empty</h2>
          <Link to="/collections" className="button button-dark">Browse collections</Link>
        </div>
      )}
    </main>
  );
}

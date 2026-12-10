import { useEffect, useRef } from "react";
import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingBag, Star } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import NotFound from "../components/ui/NotFound.jsx";
import ProductArt from "../components/ui/ProductArt.jsx";
import ProductCard from "../components/ui/ProductCard.jsx";
import { CATEGORIES } from "../data/catalog.js";
import { PRODUCTS } from "../data/products.js";
import { isProductPath, money } from "../utils/helpers.js";
import "../product.css";

const CATEGORY_DESCRIPTION = {
  Rice: "Long, fluffy grains that cook up light and aromatic. A pantry staple for everyday meals and celebrations.",
  "Millets & Pulses": "Wholesome staples for dals, khichdi and everyday cooking.",
  "Oil & Ghee": "Cooking essentials for tempering, frying and finishing.",
  "Snacks & Cooldrinks": "Crunchy snacks and chilled drinks for tea time and everyday treats.",
  Flours: "Kitchen staples for making rotis, dosas and home bakes.",
  "Mix & Munch": "Nuts, makhana and fruity bites for snack time.",
  Spices: "Aromatic spices for seasoning everyday meals.",
  "Fresh Produce": "Vegetables and herbs for everyday cooking.",
  Pantry: "Kitchen basics you reach for again and again, from jaggery to tamarind and poha.",
};

export default function ProductPage({ cart, add, decrement, onAdd }) {
  const { id } = useParams();
  const { state } = useLocation();
  const image = useRef(null);
  const product = PRODUCTS.find((item) => String(item.id) === id);

  useEffect(() => {
    if (!product) return;
    const previousTitle = document.title;
    document.title = `${product.name} | GrosGo`;
    return () => { document.title = previousTitle; };
  }, [product]);

  if (!product) {
    return <NotFound to="/categories" label="Browse aisles" />;
  }

  const category = CATEGORIES.find((item) => item.slug === product.categorySlug);
  const categoryPath = category ? `/categories/${category.slug}` : "/categories";
  const from = state?.from;
  const hasReturn = typeof from === "string" && from.startsWith("/") && !from.startsWith("//") && !isProductPath(from.split("?")[0]);
  const quantity = cart[product.id] || 0;
  const limit = Math.min(product.stock, 99);
  const related = PRODUCTS.filter((item) => item.categoryId === product.categoryId && item.id !== product.id).slice(0, 4);
  const description = product.desc || CATEGORY_DESCRIPTION[product.category];

  return (
    <div className="wrap product-page">
      <Link className="product-page-back" to={hasReturn ? from : categoryPath}>
        <ArrowLeft size={17} /> {hasReturn ? "Back to shopping" : category ? `Back to ${category.title}` : "Browse aisles"}
      </Link>

      <article className="product-page-main" aria-labelledby="product-title">
        <div className="product-page-heading">
          <Link className="product-page-category" to={categoryPath}>
            <span aria-hidden="true">{category?.icon}</span> {product.category}
          </Link>
          <h1 id="product-title">{product.name}</h1>
          {product.tag && <span className="product-page-tag">{product.tag}</span>}
        </div>

        <div className="product-page-art" ref={image}>
          <ProductArt product={product} />
        </div>

        <div className="product-page-details">
          <div className="product-page-price-row">
            <div><strong>{money(product.price)}</strong>{product.unit && <small> / {product.unit}</small>}</div>
            <span className="product-page-rating" aria-label={`Rated ${product.rating} out of 5`}>
              <Star size={15} fill="currentColor" aria-hidden="true" /> {product.rating}
            </span>
          </div>
          {description && <p className="product-page-description">{description}</p>}
          <div className="product-page-purchase">
            <p className="product-page-stock" data-available={limit > 0}>
              {limit > 0 ? "In stock" : "Out of stock"}
            </p>
            <div className="product-page-actions">
              {quantity > 0 ? (
                <>
                  <div className="product-page-stepper" role="group" aria-label="Basket quantity">
                    <button type="button" onClick={() => decrement(product.id)} aria-label="Decrease quantity"><Minus size={17} /></button>
                    <output aria-label="Quantity in basket">{quantity}</output>
                    <button type="button" onClick={() => add(product.id)} disabled={quantity >= limit} aria-label="Increase quantity"><Plus size={17} /></button>
                  </div>
                  <Link className="button button-dark product-page-buy" to="/cart">View basket <ArrowRight size={17} /></Link>
                </>
              ) : (
                <button className="button button-dark product-page-buy" type="button" disabled={limit <= 0}
                  onClick={() => onAdd(product.id, image.current?.querySelector("img, .art-tile"))}>
                  <ShoppingBag size={18} /> Add to basket
                </button>
              )}
            </div>
            {quantity > 0 && <p className="product-page-line-total">{quantity} in basket · {money(quantity * product.price)}</p>}
          </div>
        </div>
      </article>

      {related.length > 0 && (
        <section className="product-page-related" aria-labelledby="related-products">
          <div className="product-page-related-heading">
            <h2 id="related-products">More from {product.category}</h2>
            <Link to={categoryPath}>See all <ArrowRight size={16} /></Link>
          </div>
          <div className="product-page-related-grid">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} qty={cart[item.id] || 0} onAdd={onAdd} onMinus={decrement} onPlus={add} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

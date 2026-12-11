import CatTile from "../components/ui/CatTile.jsx";
import { CATEGORIES } from "../data/catalog.js";
import { PRODUCTS } from "../data/products.js";

export default function CategoriesPage() {
  return (
    <div className="wrap page-content cats-page">
      <div className="cats-bento">
        {CATEGORIES.map((category, index) => (
          <CatTile key={category.slug} c={category} i={index}
            count={PRODUCTS.filter((product) => product.category === category.match).length} />
        ))}
      </div>
    </div>
  );
}

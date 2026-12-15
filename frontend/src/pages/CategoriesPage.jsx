import CatTile from "../components/ui/CatTile.jsx";
import { CATEGORIES, productsForCollection } from "../data/catalog.js";

export default function CategoriesPage() {
  return (
    <div className="wrap page-content cats-page">
      <div className="cats-bento">
        {CATEGORIES.map((category, index) => (
          <CatTile key={category.slug} c={category} i={index}
            items={productsForCollection(category)} />
        ))}
      </div>
    </div>
  );
}

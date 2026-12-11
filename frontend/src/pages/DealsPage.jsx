import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import Reveal from "../components/ui/Reveal.jsx";
import { DEALS } from "../data/catalog.js";
import { PRODUCTS } from "../data/products.js";
import { hideBroken } from "../utils/helpers.js";

export default function DealsPage() {
  return (
    <div className="wrap page-content">
      {DEALS.length ? (
        <div className="deal-grid">
          {DEALS.map((deal, index) => {
            const count = PRODUCTS.filter(deal.pick).length;
            return (
              <Reveal key={deal.slug} delay={index * .07}>
                <Link to={`/deals/${deal.slug}`} className={`deal-card ${deal.tone}`}>
                  {deal.image && <img src={deal.image} alt="" onError={hideBroken} />}
                  <div>
                    <h2>{deal.title}</h2>
                    <p>{deal.sub && `${deal.sub} · `}{count} {count === 1 ? "product" : "products"}</p>
                    <b>Explore offers <ArrowRight size={15} /></b>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      ) : <div className="empty-state"><h2>No deals available right now</h2></div>}
    </div>
  );
}

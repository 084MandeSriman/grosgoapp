import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import Reveal from "../components/ui/Reveal.jsx";
import { COMBOS, bundleTotal, bundleCount } from "../data/catalog.js";
import { money } from "../utils/helpers.js";

export default function CombosPage() {
  return (
    <div className="wrap page-content combos-page">
      <div className="page-intro"><h1>Combos & grocery bags</h1></div>
      {COMBOS.length ? (
        <div className="combo-grid">
          {COMBOS.map((combo) => {
            const count = bundleCount(combo);
            return (
              <Reveal key={combo.slug} once>
                <Link to={`/combos/${combo.slug}`} className="combo-card">
                  <div className="combo-photo">
                    <span className="combo-photo-fallback" aria-hidden="true">{combo.icon}</span>
                    {combo.image && <img src={combo.image} alt="" loading="lazy" decoding="async" onError={(event) => { event.currentTarget.hidden = true; }} />}
                  </div>
                  <div className="combo-details">
                    <span className="combo-count">{count} {count === 1 ? "item" : "items"}</span>
                    <h2>{combo.name}</h2>
                    {combo.short && <p>{combo.short}</p>}
                    <div className="combo-bottom">
                      <b>{money(bundleTotal(combo))}</b>
                      <span className="combo-view">View bundle <ArrowRight size={16} aria-hidden="true" /></span>
                    </div>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      ) : <div className="empty-state"><h2>No combos available right now</h2></div>}
    </div>
  );
}

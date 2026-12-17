import { Link } from "react-router-dom";
import "./FilterChips.css";

export default function FilterChips({ newIn, onChange }) {
  return (
    <nav className="home-chips wrap no-scrollbar" aria-label="Browse groceries">
      <button type="button" aria-pressed={!newIn} onClick={() => onChange(false)}>All</button>
      <Link to="/combos">Combos</Link>
      <Link to="/collections/fresh-produce">Fresh</Link>
      <Link to="/deals">Offers</Link>
      <button type="button" aria-pressed={newIn} onClick={() => onChange(true)}>New in</button>
    </nav>
  );
}

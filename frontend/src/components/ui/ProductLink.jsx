import { Link, useLocation } from "react-router-dom";
import { productPath } from "../../utils/helpers.js";

export default function ProductLink({ id, ...props }) {
  const { pathname, search } = useLocation();
  // The desktop phone frame opens detail pages in the full browser viewport.
  const target = window.self !== window.top ? "_top" : undefined;
  return <Link {...props} to={productPath(id)} state={{ from: pathname + search }} target={target} />;
}

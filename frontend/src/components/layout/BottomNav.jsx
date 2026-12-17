import { NavLink, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CircleUserRound, Home, LayoutGrid, ShoppingBag, Tag } from "lucide-react";

const TABS = [
  { to: "/", label: "Home", Icon: Home },
  { to: "/collections", label: "Collections", Icon: LayoutGrid },
  { to: "/deals", label: "Deals", Icon: Tag },
  { to: "/cart", label: "Basket", Icon: ShoppingBag },
  { to: "/profile", label: "Account", Icon: CircleUserRound },
];
const HIDE_ON = ["/login", "/create-account", "/checkout", "/payment", "/success", "/tracking"];

export default function BottomNav({ cartCount }) {
  const { pathname } = useLocation();
  const hidden = HIDE_ON.includes(pathname);
  const reduced = useReducedMotion();
  const [tucked, setTucked] = useState(false);

  useEffect(() => {
    setTucked(false);
    if (hidden) return;
    // Ignore mobile overscroll at either edge.
    const position = () => Math.max(0, Math.min(window.scrollY,
      document.documentElement.scrollHeight - window.innerHeight));
    let last = position();
    function onScroll() {
      const y = position();
      const delta = y - last;
      if (Math.abs(delta) < 8 && y !== 0) return;
      if (delta) setTucked(delta > 0);
      last = y;
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname, hidden]);

  if (hidden) return null;
  return (
    <nav className={tucked ? "bottom-nav tucked" : "bottom-nav"} aria-label="Quick navigation">
      {TABS.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `bn-item${isActive ? " active" : ""}`}>
          {({ isActive }) => (
            <>
              {isActive && <motion.span layoutId={reduced ? undefined : "bn-pill"} initial={false} className="bn-pill" transition={{ type: "spring", stiffness: 400, damping: 28 }} />}
              <span className="bn-icon">
                <Icon size={20} />
                {to === "/cart" && cartCount > 0 && <b className="bn-badge">{cartCount}</b>}
              </span>
              <span className="bn-label">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}


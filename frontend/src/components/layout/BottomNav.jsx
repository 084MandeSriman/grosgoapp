import { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { CircleUserRound, Home, LayoutGrid, ShoppingBag, Tag } from "lucide-react";

const TABS = [
  { to: "/", label: "Home", Icon: Home },
  { to: "/collections", label: "Collections", Icon: LayoutGrid },
  { to: "/deals", label: "Deals", Icon: Tag },
  { to: "/cart", label: "Basket", Icon: ShoppingBag },
  { to: "/profile", label: "Account", Icon: CircleUserRound },
];
const HIDE_ON = ["/login", "/create-account", "/checkout", "/payment", "/success", "/tracking"];

/* ---------- particle gather settings (change these to tune the feel) ---------- */
const FX = {
  count: 24,              // particles per switch
  burstMs: 130,           // old icon explodes outward
  burstRadius: [6, 16],   // px spread of the burst
  flightMs: 320,          // each particle's flight to the new icon
  stagger: 60,            // random start delay per particle (ms)
  arc: [10, 26],          // how high each particle arcs while flying (px)
  size: [1.6, 2.8],       // particle radius (px)
  total: 660,             // total length of the icon fade/pop animation (ms)
  gray: [138, 153, 141],  // inactive icon colour
  green: [22, 56, 31],    // active icon colour (forest)     // #22351c  (active icon colour)
};
const PAD = 16; // the canvas is 16px bigger than the bar on every side so particles can fly past the edges
const easeOutCubic = (u) => 1 - Math.pow(1 - u, 3);
const easeInOutCubic = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const rand = (a, b) => a + Math.random() * (b - a);

/* turns a rendered icon into a list of points that sit on its lines, so particles can rebuild its shape */
const pointCache = {};
function samplePoints(svgEl, key) {
  if (pointCache[key]) return pointCache[key];
  pointCache[key] = new Promise((resolve) => {
    const fallback = () =>
      resolve(Array.from({ length: 60 }, () => { const a = Math.random() * 6.283, r = Math.random() * 7; return [10 + Math.cos(a) * r, 10 + Math.sin(a) * r]; }));
    try {
      const clone = svgEl.cloneNode(true);
      clone.setAttribute("width", "40");
      clone.setAttribute("height", "40");
      clone.setAttribute("stroke", "#000000");
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = c.height = 40;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, 40, 40);
        const d = ctx.getImageData(0, 0, 40, 40).data;
        const pts = [];
        for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) if (d[(y * 40 + x) * 4 + 3] > 120) pts.push([x / 2, y / 2]);
        URL.revokeObjectURL(url);
        pts.length ? resolve(pts) : fallback();
      };
      img.onerror = () => { URL.revokeObjectURL(url); fallback(); };
      img.src = url;
    } catch { fallback(); }
  });
  return pointCache[key];
}

export default function BottomNav({ cartCount }) {
  const { pathname } = useLocation();
  const hidden = HIDE_ON.includes(pathname);
  const navRef = useRef(null);
  const canvasRef = useRef(null);
  const iconRefs = useRef([]);
  const prevIndex = useRef(-1);
  const fx = useRef({ raf: 0, anims: [] });

  const activeIndex = TABS.findIndex(({ to }) => (to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(to + "/")));

  useEffect(() => {
    if (hidden) { prevIndex.current = -1; return; }
    const from = prevIndex.current;
    prevIndex.current = activeIndex;
    if (from < 0 || activeIndex < 0 || from === activeIndex) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return; // bubble style: particle effect off

    const nav = navRef.current, cvs = canvasRef.current;
    const fromEl = iconRefs.current[from], toEl = iconRefs.current[activeIndex];
    if (!nav || !cvs || !fromEl || !toEl) return;
    const fromSvg = fromEl.querySelector("svg"), toSvg = toEl.querySelector("svg");
    if (!fromSvg || !toSvg) return;

    let dead = false;
    cancelAnimationFrame(fx.current.raf);
    fx.current.anims.forEach((a) => a.cancel());

    Promise.all([samplePoints(fromSvg, from), samplePoints(toSvg, activeIndex)]).then(([A, B]) => {
      if (dead) return;
      const navBox = nav.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = navBox.width + PAD * 2, H = navBox.height + PAD * 2;
      cvs.width = W * dpr; cvs.height = H * dpr;
      const ctx = cvs.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const place = (svg) => {
        const r = svg.getBoundingClientRect();
        return { x: r.left - navBox.left - nav.clientLeft + PAD, y: r.top - navBox.top - nav.clientTop + PAD, k: r.width / 20 };
      };
      const o = place(fromSvg), n = place(toSvg);
      const pick = (pts) => Array.from({ length: FX.count }, () => pts[(Math.random() * pts.length) | 0]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      const src = pick(A), dst = pick(B);
      const colours = [null, null, [88, 169, 75], [255, 194, 71]]; // null = grey -> forest
      const parts = src.map((s, i) => {
        const sx = o.x + s[0] * o.k, sy = o.y + s[1] * o.k;
        const tx = n.x + dst[i][0] * n.k, ty = n.y + dst[i][1] * n.k;
        const ang = Math.random() * 6.283, rad = rand(...FX.burstRadius), dir = Math.sign(tx - sx) || 1;
        const bx = sx + Math.cos(ang) * rad + dir * 4, by = sy + Math.sin(ang) * rad - 3;
        return {
          sx, sy, bx, by, tx, ty,
          cx: (bx + tx) / 2, cy: (by + ty) / 2 - rand(...FX.arc),
          delay: Math.random() * FX.stagger, size: rand(...FX.size),
          col: colours[(Math.random() * colours.length) | 0],
        };
      });

      /* old icon dissolves then quietly returns in grey; new icon pops in when the particles land */
      const T = FX.total;
      const oldAnim = fromSvg.animate(
        [
          { opacity: 1, transform: "scale(1)", easing: "ease-in" },
          { opacity: 0, transform: "scale(.55)", offset: 0.16 },
          { opacity: 0, transform: "scale(.55)", offset: 0.58, easing: "cubic-bezier(.22,1,.36,1)" },
          { opacity: 1, transform: "scale(1)" },
        ],
        { duration: T }
      );
      const newAnim = toSvg.animate(
        [
          { opacity: 0, transform: "scale(.5)" },
          { opacity: 0, transform: "scale(.5)", offset: 0.64, easing: "cubic-bezier(.3,0,.2,1)" },
          { opacity: 1, transform: "scale(1.22)", offset: 0.82, easing: "cubic-bezier(.22,1,.36,1)" },
          { opacity: 1, transform: "scale(1)" },
        ],
        { duration: T }
      );
      fx.current.anims = [oldAnim, newAnim];

      const END = FX.burstMs + FX.stagger + FX.flightMs + 30;
      const t0 = performance.now();
      const frame = (now) => {
        const t = now - t0;
        ctx.clearRect(0, 0, W, H);
        if (t > END) return;
        for (const p of parts) {
          let x, y, a = 1, u = 0;
          if (t < FX.burstMs) {
            const e = easeOutCubic(t / FX.burstMs);
            x = p.sx + (p.bx - p.sx) * e; y = p.sy + (p.by - p.sy) * e;
          } else {
            u = Math.min(1, Math.max(0, (t - FX.burstMs - p.delay) / FX.flightMs));
            const e = easeInOutCubic(u), m = 1 - e;
            x = m * m * p.bx + 2 * m * e * p.cx + e * e * p.tx;
            y = m * m * p.by + 2 * m * e * p.cy + e * e * p.ty;
            if (u > 0.82) a = 1 - (u - 0.82) / 0.18;
          }
          const c = p.col || FX.gray.map((g, k) => Math.round(g + (FX.green[k] - g) * u));
          ctx.globalAlpha = a;
          ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
          ctx.beginPath();
          ctx.arc(x, y, p.size * (1 - 0.3 * u), 0, 6.283);
          ctx.fill();
        }
        fx.current.raf = requestAnimationFrame(frame);
      };
      fx.current.raf = requestAnimationFrame(frame);
    });

    return () => { dead = true; };
  }, [activeIndex, hidden]);

  useEffect(() => () => { cancelAnimationFrame(fx.current.raf); fx.current.anims.forEach((a) => a.cancel()); }, []);

  if (hidden) return null;
  return (
    <nav ref={navRef} className="bottom-nav" aria-label="Quick navigation">
      <canvas ref={canvasRef} className="bn-fx" aria-hidden="true" />
      {TABS.map(({ to, label, Icon }, i) => (
        <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `bn-item${isActive ? " active" : ""}`}>
          {({ isActive }) => (
            <>
              {isActive && <motion.span layoutId="bn-pill" className="bn-pill" transition={{ type: "spring", stiffness: 400, damping: 28 }} />}
              <span className="bn-icon" ref={(el) => { iconRefs.current[i] = el; }}>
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

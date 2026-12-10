import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { animate, motion, useDragControls, useMotionValue, useTransform } from "motion/react";
import { X } from "lucide-react";

/* ---------- feel settings (tune here) ---------- */
const calm = () => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ENTER = { type: "spring", stiffness: 380, damping: 26, mass: 0.9 };   // light, playful bounce (about 4% overshoot)
const SNAP_BACK = { type: "spring", stiffness: 520, damping: 38 };           // sheet returns when released too early
const EXIT_TWEEN = { type: "tween", duration: 0.26, ease: [0.4, 0, 1, 1] };  // tap-to-close
const BACKDROP_MAX = 0.46;       // darkest the backdrop gets
const DISMISS_VELOCITY = 520;    // px/s flick that closes the sheet
const DISMISS_DISTANCE = 0.34;   // or drag past 34% of the sheet height
const PAD = 90;                  // hidden extra body under the sheet so the bounce never shows a gap

export default function BottomSheet({ open, onClose, title, subtitle, icon, children, footer, maxHeight = "84dvh" }) {
  const [mounted, setMounted] = useState(open);
  const sheetRef = useRef(null);
  const heightRef = useRef(600);
  const velocity = useRef(0);
  const anim = useRef(null);
  const closing = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;
  const y = useMotionValue(1000);
  const controls = useDragControls();
  const backdropOpacity = useTransform(y, (v) => BACKDROP_MAX * (1 - Math.min(1, Math.max(0, v / Math.max(1, heightRef.current - PAD)))));

  useEffect(() => { if (open) setMounted(true); }, [open]);

  /* OPEN: start just below the screen, spring up */
  useLayoutEffect(() => {
    if (!open || !mounted || !sheetRef.current) return;
    closing.current = false;
    heightRef.current = sheetRef.current.offsetHeight;
    if (y.get() > heightRef.current) y.set(heightRef.current + 20);
    anim.current?.stop();
    anim.current = animate(y, 0, calm() ? { type: "tween", duration: 0.18 } : ENTER);
  }, [open, mounted]);

  const exit = (v = 0) => {
    if (closing.current) return;
    closing.current = true;
    anim.current?.stop();
    const target = heightRef.current + 20;
    const opts = v > 0 && !calm() ? { type: "spring", stiffness: 300, damping: 34, velocity: v, restDelta: 2, restSpeed: 40 } : EXIT_TWEEN;
    anim.current = animate(y, target, { ...opts, onComplete: () => { closing.current = false; if (!openRef.current) setMounted(false); } });
  };

  /* CLOSE (from parent: tap backdrop, X button, Esc, route change) */
  useEffect(() => { if (!open && mounted) exit(velocity.current); velocity.current = 0; }, [open]);

  /* lock page scroll + Esc to close */
  useEffect(() => {
    if (!mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", key); };
  }, [mounted]);

  if (!mounted) return null;
  const startDrag = (e) => controls.start(e);

  return createPortal(
    <div className="sheet-root">
      <motion.div className="sheet-backdrop" style={{ opacity: backdropOpacity }} onClick={onClose} />
      <motion.div
        ref={sheetRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ y, maxHeight: `calc(${maxHeight} + ${PAD}px)` }}
        drag="y"
        dragControls={controls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.06, bottom: 1 }}
        dragMomentum={false}
        onDragStart={() => anim.current?.stop()}
        onDragEnd={(e, info) => {
          velocity.current = info.velocity.y;
          const far = info.offset.y > (heightRef.current - PAD) * DISMISS_DISTANCE;
          if (info.velocity.y > DISMISS_VELOCITY || far) { exit(Math.max(0, info.velocity.y)); onClose(); }
          else anim.current = animate(y, 0, { ...SNAP_BACK, velocity: info.velocity.y });
        }}
      >
        <div className="sheet-grab" onPointerDown={startDrag}><i /></div>
        <div className="sheet-head" onPointerDown={startDrag}>
          {icon && <span className="sheet-icon">{icon}</span>}
          <div className="sheet-titles"><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          <button type="button" className="sheet-close" aria-label="Close" onPointerDown={(e) => e.stopPropagation()} onClick={onClose}><X size={16} /></button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </motion.div>
    </div>,
    document.body
  );
}

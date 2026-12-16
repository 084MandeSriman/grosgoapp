import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Clock3, MapPin } from "lucide-react";
import Reveal from "../components/ui/Reveal.jsx";
import { money, EASE } from "../utils/helpers.js";
import "../success-anim.css";

const DROPS = ["🥭", "🌶️", "🍚", "🥥", "🍅", "🥬"];
const PIECES = Array.from({ length: 28 }, (_, i) => ({
  l: (i * 37) % 100, d: ((i * 7) % 10) / 14, t: 2.4 + ((i * 5) % 9) / 10,
  dx: ((i % 7) - 3) * 28, r: 180 + ((i * 53) % 540), c: ["#d75108", "#416236", "#a2c696"][i % 3], leaf: i % 4 === 0,
}));

/* full-screen intro: basket fills -> green burst -> check draws -> fades away */
function OrderIntro() {
  return (
    <div className="os-intro" aria-hidden="true">
      <div className="os-scene">
        <div className="os-basket">
          {DROPS.map((e, i) => <span key={i} className="os-drop" style={{ "--i": i, "--x": ((i % 3) - 1) * 26 + "px" }}>{e}</span>)}
          <b>🧺</b>
        </div>
        <p className="os-text">Packing your order…</p>
      </div>
      <i className="os-burst" />
      <svg className="os-check" viewBox="0 0 48 48"><path d="M12 25l8 8 17-19" /></svg>
    </div>
  );
}

export default function SuccessPage() {
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const reduce = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [ready, setReady] = useState(reduce);
  const [intro, setIntro] = useState(!reduce);
  const [confetti, setConfetti] = useState(!reduce);

  useEffect(() => {
    try { setOrder(JSON.parse(sessionStorage.getItem("grosgo-order") || "null")); } catch {}
    const a = setTimeout(() => setReady(true), 2250);
    const b = setTimeout(() => setIntro(false), 2900);
    const c = setTimeout(() => setConfetti(false), 6200);
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c); };
  }, []);

  return (
    <div className="wrap page-content success-page">
      {intro && <OrderIntro />}

      {confetti && ready && (
        <div className="os-confetti" aria-hidden="true">
          {PIECES.map((p, i) => (
            <i key={i} className={p.leaf ? "leaf" : ""} style={{ "--l": p.l, "--d": p.d + "s", "--t": p.t + "s", "--dx": p.dx + "px", "--r": p.r + "deg", "--c": p.c }} />
          ))}
        </div>
      )}

      {ready && (
        <>
          <motion.div className="success-heading" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}>
            <motion.div className="success-check" initial={{ scale: 0.6, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 170, damping: 18, delay: 0.12 }}>
              <svg viewBox="0 0 48 48">
                <motion.path d="M12 25l8 8 17-19" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.35 }} />
              </svg>
            </motion.div>
            <span className="eyebrow">ORDER CONFIRMED</span>
            <h1>That’s the good stuff<br /><em>on its way.</em></h1>
            <p>Thank you for shopping with GrosGo. We’ll take it from here.</p>
            <span className="order-number">Order {order?.number || "GG-DEMO-001"}</span>
          </motion.div>

          <div className="success-cards">
            <Reveal>
              <div className="success-card">
                <span className="eyebrow">ORDER SUMMARY</span>
                <h2>Everything you picked.</h2>
                <div className="summary-line"><span>Items subtotal</span><b>{money(order?.subtotal || 0)}</b></div>
                <div className="summary-line"><span>Delivery</span><b>{order?.fee ? money(order.fee) : "FREE"}</b></div>
                {order?.discounts?.map((discount, index) => <div className="summary-line" key={index}><span>{discount.title}</span><b>−{money(discount.amount)}</b></div>)}
                <div className="summary-total"><span>{order?.method === "stripe" ? "Test payment confirmed" : order?.payment ? "Total due" : "Order total (demo)"}</span><b>{money(order?.total || 0)}</b></div>
                {order?.payment ? <div><strong>{order.payment.name}</strong><p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{order.payment.instructions}</p></div>
                  : <p className="demo-note">Demo order. No payment was taken.</p>}
              </div>
            </Reveal>
            <Reveal delay={0.08}>
              <div className="success-card address-card">
                <span className="eyebrow">{order?.shipping?.kind === "pickup" ? "PICKUP LOCATION" : "FULFILLMENT"}</span>
                <h2><MapPin size={19} /> {order?.shipping?.name || order?.delivery?.name || "Your delivery"}</h2>
                {order?.shipping?.kind === "pickup" ? <p>{order.shipping.address}</p> : order?.shipping?.kind !== "digital" &&
                  <p>{order?.delivery?.address || "Address provided at checkout"}<br />{order?.delivery?.city || "London"} {order?.delivery?.postcode || ""}</p>}
                {order?.shipping?.details && <p style={{ whiteSpace: "pre-wrap" }}>{order.shipping.details}</p>}
                {order?.shipping?.estimate ? <div className="delivery-window"><Clock3 size={17} /><div><b>{order.shipping.estimate.earliest} to {order.shipping.estimate.latest}</b><small>Estimated dates</small></div></div> :
                  !order?.shipping && order?.delivery?.slot && <div className="delivery-window"><Clock3 size={17} /><div><b>{order.delivery.slot}</b><small>Estimated delivery window</small></div></div>}
              </div>
            </Reveal>
          </div>

          <div className="success-actions">
            <Link to={order?.number ? `/tracking?order=${encodeURIComponent(order.number)}` : "/tracking"} className="button button-dark">Track your order <ArrowRight size={16} /></Link>
            <button className="button button-outline" onClick={() => navigate("/")}>Continue shopping <ArrowRight size={16} /></button>
          </div>
          <p className="support-line">Have questions about your order? <a href="mailto:hello@grosgo.co.uk">Contact customer support</a></p>
        </>
      )}
    </div>
  );
}

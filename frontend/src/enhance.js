/* GrosGo v5 motion layer — works on desktop AND phones.
   (the phone-only scroll reveal / hide-on-scroll header stays in dynamicUI.js)
   1. sunlight + floating produce follow the mouse in the hero
   2. soft green spotlight that follows the mouse over cards
   3. magnetic pull on the main call-to-action buttons
   4. leaf burst when you press ADD
   5. click ripple on desktop (phones already get it from dynamicUI.js) */

const SPOT = ".product-card, .combo-card, .trust-card, .value-card";
const HERO = ".hero, .collection-hero";
const MAGNET = ".hero .button, .editorial-copy .button, .bundle-add, .place-order";
const LEAF_COLOURS = ["#6ea75b", "#a2c696", "#f57c3b", "#f47835", "#416236"];

const mq = (q) => typeof window !== "undefined" && window.matchMedia(q).matches;

function burst(x, y) {
  const box = document.createElement("div");
  box.className = "burst";
  box.style.left = x + "px";
  box.style.top = y + "px";
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.6;
    const d = 38 + Math.random() * 34;
    const p = document.createElement("i");
    p.style.setProperty("--dx", Math.cos(a) * d + "px");
    p.style.setProperty("--dy", Math.sin(a) * d - 14 + "px");
    p.style.setProperty("--rot", (Math.random() * 300 - 150).toFixed(0) + "deg");
    p.style.setProperty("--c", LEAF_COLOURS[i % LEAF_COLOURS.length]);
    p.style.setProperty("--sz", 7 + Math.random() * 6 + "px");
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 950);
}

export function initEnhance() {
  if (typeof window === "undefined") return;
  const reduce = mq("(prefers-reduced-motion: reduce)");
  const mouse = mq("(hover: hover) and (pointer: fine)");

  /* ---- 1 + 2 + 3: pointer-driven effects (mouse devices only) ---- */
  if (mouse && !reduce) {
    let raf = 0;
    let ev = null;
    let magnet = null;
    const release = () => { if (magnet) { magnet.style.translate = ""; magnet = null; } };

    document.addEventListener("pointermove", (e) => {
      ev = e;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const t = ev && ev.target;
        if (!(t instanceof Element)) return;

        const card = t.closest(SPOT);
        if (card) {
          const r = card.getBoundingClientRect();
          card.style.setProperty("--mx", ev.clientX - r.left + "px");
          card.style.setProperty("--my", ev.clientY - r.top + "px");
        }

        const hero = t.closest(HERO);
        if (hero) {
          const r = hero.getBoundingClientRect();
          const nx = (ev.clientX - r.left) / r.width;
          const ny = (ev.clientY - r.top) / r.height;
          hero.style.setProperty("--mx", (nx * 100).toFixed(1) + "%");
          hero.style.setProperty("--my", (ny * 100).toFixed(1) + "%");
          hero.style.setProperty("--px", ((nx - 0.5) * 2).toFixed(3));
          hero.style.setProperty("--py", ((ny - 0.5) * 2).toFixed(3));
        }

        const btn = t.closest(MAGNET);
        if (btn !== magnet) release();
        if (btn) {
          magnet = btn;
          const r = btn.getBoundingClientRect();
          const dx = ev.clientX - (r.left + r.width / 2);
          const dy = ev.clientY - (r.top + r.height / 2);
          btn.style.translate = `${(dx * 0.14).toFixed(1)}px ${(dy * 0.28).toFixed(1)}px`;
        }
      });
    }, { passive: true });

    document.addEventListener("pointerout", (e) => {
      const el = e.target instanceof Element ? e.target.closest(MAGNET) : null;
      if (el && (!e.relatedTarget || !el.contains(e.relatedTarget))) {
        el.style.translate = "";
        if (magnet === el) magnet = null;
      }
    }, { passive: true });
  }

  /* ---- 4: leaf burst on ADD ---- */
  if (!reduce) {
    document.addEventListener("click", (e) => {
      const btn = e.target instanceof Element ? e.target.closest(".add-button, .bundle-add") : null;
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2);
    }, { capture: true, passive: true });
  }

  /* ---- 5: ripple on desktop (phones: dynamicUI.js already does it) ---- */
  if (!reduce) {
    document.addEventListener("pointerdown", (e) => {
      if (mq("(max-width: 760px)")) return;
      const btn = e.target instanceof Element ? e.target.closest(".button, .add-button") : null;
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const s = document.createElement("span");
      s.className = "ripple";
      s.style.left = e.clientX - r.left + "px";
      s.style.top = e.clientY - r.top + "px";
      btn.appendChild(s);
      s.addEventListener("animationend", () => s.remove());
      setTimeout(() => s.remove(), 900);
    }, { passive: true });
  }
}

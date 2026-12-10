/* GrosGo "dynamic" layer (v6)
   - cards / sections rise in ONLY when you scroll to them (phones AND desktop)
   - sets --sp (0 → 1 as you scroll) and data-mood (morning / day / evening) for theme.css
   - phones only: header hides while scrolling down, tap ripple, tiny haptic tick */

const REVEAL = [
  ".section-title", ".product-card", ".category-card", ".trust-card", ".quick-card",
  ".stat", ".editorial-banner", ".ab-value", ".ab-step", ".ab-faq-item",
  ".ct", ".deal-card", ".combo-card", ".co-card", ".summary-card", ".marquee-wrap",
  ".footer-grid > div", ".collection-products-head", ".chip-rail-block",
  ".ftd-steps", ".why-intro", ".why-row", ".stay"
].join(",");

export function initDynamicUI() {
  if (typeof window === "undefined") return;
  const phone = window.matchMedia("(max-width: 760px)").matches;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;

  /* ---------- 1) time-of-day mood + scroll progress (used by theme.css) ---------- */
  const hour = new Date().getHours();
  root.dataset.mood = hour < 11 ? "morning" : hour < 17 ? "day" : "evening";

  let ticking = false;
  const setProgress = () => {
    ticking = false;
    const max = root.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    root.style.setProperty("--sp", p.toFixed(3));
  };
  window.addEventListener("scroll", () => {
    if (!ticking) { ticking = true; requestAnimationFrame(setProgress); }
  }, { passive: true });
  setProgress();

  /* ---------- 2) scroll reveal (all screen sizes) ---------- */
  if (!reduce && "IntersectionObserver" in window) {
    const finish = (el) => {
      el.classList.remove("rv", "in");
      el.style.removeProperty("--rv-d");
    };
    const show = (el) => {
      io.unobserve(el);
      el.classList.add("in");
      el.addEventListener("animationend", function done(ev) {
        if (ev.target !== el || ev.animationName !== "rvIn") return;
        el.removeEventListener("animationend", done);
        finish(el);
      });
      setTimeout(() => finish(el), 2500);          // cleanup only, after the animation has played
    };

    const io = new IntersectionObserver((entries) => {
      const entering = [];
      entries.forEach((e) => {
        if (e.isIntersecting) entering.push(e);
        else if (e.boundingClientRect.top < 0) { io.unobserve(e.target); finish(e.target); }   // already scrolled past: no animation
      });
      // elements that arrive together are staggered: top-to-bottom, left-to-right
      entering
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
        .forEach((e, k) => {
          e.target.style.setProperty("--rv-d", Math.min(k, 6) * 70 + "ms");
          show(e.target);
        });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });

    const tag = (scope) => {
      scope.querySelectorAll(REVEAL).forEach((el) => {
        if (el.dataset.rv) return;
        el.dataset.rv = "1";
        // things that already animate themselves (motion components) are left alone
        if (el.style.opacity !== "" || (el.parentElement && el.parentElement.style.opacity !== "")) return;
        el.classList.add("rv");
        io.observe(el);
      });
    };

    let queued = false;
    const schedule = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; tag(document.getElementById("root") || document.body); });
    };
    new MutationObserver(schedule).observe(document.getElementById("root") || document.body, { childList: true, subtree: true });
    schedule();
  }

  if (!phone) return;     // everything below is phone-only

  /* ---------- 3) header hides on scroll down ---------- */
  let last = window.scrollY;
  window.addEventListener("scroll", () => {
    const y = window.scrollY, d = y - last;
    if (Math.abs(d) < 8) return;
    const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest(".site-header");
    document.body.classList.toggle("hdr-hide", d > 0 && y > 140 && !typing);
    last = y;
  }, { passive: true });

  /* ---------- 4) tap ripple ---------- */
  if (!reduce) {
    document.addEventListener("pointerdown", (e) => {
      const btn = e.target.closest && e.target.closest(".button, .add-button");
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

  /* ---------- 5) tiny haptic tick on key taps (Android) ---------- */
  if (navigator.vibrate) {
    document.addEventListener("click", (e) => {
      const hit = e.target.closest && e.target.closest(".add-button, .stepper button, .heart-button, .bn-item, .ag-chip, .cat-chip");
      if (hit) navigator.vibrate(10);
    }, { passive: true });
  }
}

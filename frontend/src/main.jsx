import React from "react";
import { createRoot } from "react-dom/client";
import { isProductPath } from "./utils/helpers.js";

/* ============================================================================================
   GrosGo entry point
   1. /admin/*  -> the admin panel (its own styles, no storefront code is loaded)
   2. desktop   -> the SAME phone layout you see on mobile, shown in a centred "app" frame
                   (add ?view=wide to the URL for the classic wide desktop layout, ?view=app to come back)
   3. phones / frame / wide view -> the storefront, with live data from the API + MySQL
   ============================================================================================ */

const html = document.documentElement;
const splash = document.getElementById("boot-splash");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const finishBoot = () => { html.classList.remove("boot-run", "boot-hold", "boot-reveal"); if (splash) splash.remove(); };
let bootStarted = false;

const isAdmin = location.pathname === "/admin" || location.pathname.startsWith("/admin/");
const inFrame = window.self !== window.top;
const isDesktop = window.matchMedia("(min-width: 761px)").matches;

const params = new URLSearchParams(location.search);
if (params.get("view") === "wide" || params.get("view") === "app") {
  try { localStorage.setItem("grosgo-view", params.get("view")); } catch {}
}
let view = "app";
try { view = localStorage.getItem("grosgo-view") || import.meta.env.VITE_DESKTOP_VIEW || "app"; } catch {}
const showFrame = isDesktop && !inFrame && !isAdmin && !isProductPath(location.pathname) && view !== "wide";

const root = createRoot(document.getElementById("root"));
const notifyFrameReady = () => {
  if (inFrame) window.parent.postMessage({ type: "grosgo-ready" }, location.origin);
};

function LoadError({ message, onRetry }) {
  React.useEffect(notifyFrameReady, []);
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, textAlign: "center", fontFamily: "DM Sans, system-ui, sans-serif", color: "#2b4a24" }}>
      <div style={{ maxWidth: 380 }}>
        <div style={{ fontSize: 46 }}>🛒</div>
        <h2 style={{ margin: "10px 0 6px" }}>We can’t load the store right now</h2>
        <p style={{ color: "#6b7a64", margin: "0 0 18px" }}>{message}</p>
        <button onClick={onRetry} style={{ background: "#3a5f31", color: "#fff", border: 0, borderRadius: 999, padding: "12px 26px", fontWeight: 700, cursor: "pointer" }}>Try again</button>
      </div>
    </div>
  );
}

/* tells the desktop frame which page the app is on, so the browser address bar follows along */
function FrameSync() {
  const { useLocation } = RR;
  const loc = useLocation();
  React.useEffect(notifyFrameReady, []);
  React.useEffect(() => { window.parent.postMessage({ type: "grosgo-route", path: loc.pathname + loc.search + loc.hash }, location.origin); }, [loc]);
  return null;
}
let RR;

async function startStore() {
  try {
    const [{ loadCatalog }, rr, { MotionConfig }] = await Promise.all([import("./data/catalogStore.js"), import("react-router-dom"), import("motion/react")]);
    RR = rr;
    await loadCatalog();                                // categories, products, deals and combos from MySQL
    const { default: App } = await import("./App.jsx"); // imported AFTER the data is in place (and before the global CSS, as in the original)
    // storefront styles are loaded only here, so they never leak into the admin panel
    await import("./styles.css"); await import("./mobile.css"); await import("./enhance.css");
    await import("./theme.css"); await import("./polish.css"); await import("./tailwind.css");
    const { initDynamicUI } = await import("./dynamicUI.js");
    const { initEnhance } = await import("./enhance.js");
    root.render(
      <React.StrictMode>
        <MotionConfig reducedMotion="never">
          <rr.BrowserRouter>{inFrame && <FrameSync />}<App /></rr.BrowserRouter>
        </MotionConfig>
      </React.StrictMode>
    );
    initDynamicUI();
    initEnhance();
    if (!inFrame) bootSequence();
  } catch (e) {
    console.error(e);
    finishBoot();
    root.render(<LoadError message={e?.message || "Please check your connection and try again."} onRetry={() => location.reload()} />);
  }
}

/* ===== App launch: build the logo, then reveal the store ===== */
async function bootSequence() {
  if (bootStarted) return;
  bootStarted = true;
  try {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const logo = splash && splash.querySelector(".bs-logo");
    if (!logo || calm) return finishBoot();
    await wait(Math.max(0, 1550 - performance.now()));
    let img = null, target = null;
    for (let i = 0; i < 5 && !target; i++) {
      img = document.querySelector(showFrame ? ".df-side img" : ".header-main > .brand .brand-logo");
      if (img) { try { await img.decode(); } catch {} const r = img.getBoundingClientRect(); if (r.width > 0) target = r; }
      if (!target) await wait(50);
    }
    if (!target) {
      html.classList.add("boot-reveal");
      splash.classList.add("hide");
      await wait(500);
      return finishBoot();
    }
    const r0 = logo.getBoundingClientRect();
    const s = target.width / (r0.width * 0.8299);
    const tx = target.left - r0.left - s * 0.0971 * r0.width;
    const ty = target.top - r0.top + s * 0.006 * r0.height;
    logo.style.transformOrigin = "0 0";
    html.style.setProperty("--bx", target.left + target.width / 2 + "px");
    html.style.setProperty("--by", target.top + target.height / 2 + "px");
    const fly = logo.animate(
      [
        { transform: "none", easing: "cubic-bezier(.3,0,.3,1)" },
        { transform: `translate(${-r0.width * 0.02}px, ${-r0.height * 0.02}px) scale(1.04)`, offset: 0.15, easing: "cubic-bezier(.6,0,.15,1)" },
        { transform: `translate(${tx}px, ${ty}px) scale(${s})` },
      ],
      { duration: 780, fill: "forwards" }
    );
    splash.querySelectorAll(".bs-pill, .bs-shine").forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" }));
    setTimeout(() => { splash.classList.add("go"); html.classList.add("boot-reveal"); }, 100);
    await fly.finished;
    html.classList.remove("boot-hold");
    logo.style.transition = "opacity .14s linear";
    logo.style.opacity = "0";
    img.animate([{ transform: "scale(1.1)" }, { transform: "scale(1)" }], { duration: 420, easing: "cubic-bezier(.34,1.56,.64,1)" });
    await wait(600);
  } catch {}
  finishBoot();
}

(async function start() {
  try {
    if (isAdmin) {
      finishBoot();
      const { default: AdminRoot } = await import("./admin/AdminRoot.jsx");
      root.render(<AdminRoot />);
    } else if (showFrame) {
      const { default: DesktopFrame } = await import("./DesktopFrame.jsx");
      root.render(<DesktopFrame onReady={bootSequence} />);
    } else {
      if (inFrame) {
        finishBoot();
        html.classList.add("boot-frame-wait");
        const reveal = (event) => {
          if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== "grosgo-reveal") return;
          html.classList.remove("boot-frame-wait");
          window.removeEventListener("message", reveal);
        };
        window.addEventListener("message", reveal);
      }
      await startStore();
    }
  } catch (error) {
    finishBoot();
    root.render(<LoadError message={error.message} onRetry={() => location.reload()} />);
  }
})();

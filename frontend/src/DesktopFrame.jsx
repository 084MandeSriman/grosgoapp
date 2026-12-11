import { useEffect, useMemo, useRef } from "react";
import "./desktopFrame.css";

/* Desktop shows the exact phone experience inside a centred app frame.
   The store runs in an <iframe> that is phone-width, so every mobile layout rule, the bottom
   navigation, bottom sheets and the opening logo animation behave exactly as they do on a phone. */
export default function DesktopFrame({ onReady }) {
  const frame = useRef(null);
  const opening = useRef(null);
  const src = useMemo(() => {
    const p = new URLSearchParams(location.search); p.delete("view");
    const qs = p.toString();
    return location.pathname + (qs ? "?" + qs : "") + location.hash;
  }, []);

  useEffect(() => {
    const onMsg = (e) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === "grosgo-ready") {
        opening.current ??= onReady();
        opening.current.then(() => frame.current?.contentWindow?.postMessage({ type: "grosgo-reveal" }, location.origin));
        return;
      }
      if (e.data?.type !== "grosgo-route") return;
      if (e.data.path !== location.pathname + location.search + location.hash) history.replaceState(null, "", e.data.path);
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [onReady]);

  const wide = () => { try { localStorage.setItem("grosgo-view", "wide"); } catch {} location.reload(); };

  return (
    <div className="df-stage">
      <div className="df-blob a" /><div className="df-blob b" />
      <div className="df-side">
        <img src="/logo/logo-header.png" alt="GrosGo" />
        <button onClick={wide}>Switch to wide layout</button>
      </div>
      <div className="df-device"><iframe ref={frame} title="GrosGo store" src={src} allow="clipboard-write" /></div>
    </div>
  );
}

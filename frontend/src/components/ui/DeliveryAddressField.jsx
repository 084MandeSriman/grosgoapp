import { useEffect, useId, useRef, useState } from "react";

import { Search, X } from "lucide-react";
import { api } from "../../api.js";

const geocoder = (import.meta.env.VITE_GEOCODER_URL || "https://photon.komoot.io").replace(/\/$/, "");
const countryNames = new Intl.DisplayNames("en-GB", { type: "region" });
const layers = { address: ["house", "street"], city: ["city", "locality", "district"], postcode: [] };

export default function DeliveryAddressField({ field, label, value, country, onChange, onSelect, className, ...inputProps }) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState(null);
  const session = useRef(null);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const street = field === "address";
  const visible = open && value.trim().length >= 3;
  const query = value.trim();
  const searchKey = [country, field, query].join(":");
  const current = result?.key === searchKey ? result : null;

  useEffect(() => {
    if (!open || query.length < 3) return;
    const request = new AbortController();
    const timer = setTimeout(async () => {
      try {
        if (field === "address" && country === "GB") {
          session.current ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
          const data = await api("/delivery-places/suggestions", {
            method: "POST", auth: false, body: { input: query, sessionToken: session.current },
          });
          if (request.signal.aborted) return;
          if (!data.disabled) {
            setResult({ key: searchKey, google: true, suggestions: data.suggestions });
            return;
          }
        }
        const params = new URLSearchParams({ q: query, countrycode: country, limit: "8" });
        for (const layer of layers[field]) params.append("layer", layer);
        const response = await fetch(geocoder + "/api?" + params, {
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(6000)]),
        });
        if (!response.ok) throw Error("Address search unavailable");
        const { features } = await response.json();
        const suggestions = new Map();
        const [building, streetQuery] = field === "address" ? query.match(/^(\d+[a-z]?)\s+(.+)$/i)?.slice(1) ?? [] : [];
        for (const { properties: place } of features) {
          if (place.countrycode?.toUpperCase() !== country) continue;
          const city = place.city || place.town || place.village || place.locality || "";
          const postcode = place.postcode?.toUpperCase() || "";
          const address = place.street ? [place.housenumber, place.street].filter(Boolean).join(" ") : place.name;
          const street = place.street || place.name || "";
          const matchesStreet = !streetQuery || street.toLowerCase().startsWith(streetQuery.toLowerCase());
          if (building && (!matchesStreet || (place.housenumber && String(place.housenumber).toLowerCase() !== building.toLowerCase()))) continue;
          const title = field === "address" ? (building && !place.housenumber ? building + " " + address : address) : field === "city" ? place.name || city : postcode;
          if (!address && field === "address") continue;
          if (!title || (field === "postcode" && !postcode.replace(/\s/g, "").startsWith(query.toUpperCase().replace(/\s/g, "")))) continue;
          const subtitle = field === "address" ? [city || postcode, country === "GB" ? "UK" : countryNames.of(country)].filter(Boolean).join(", ")
            : field === "city" ? [place.county, place.state].filter(Boolean).join(", ") : city;
          const changes = field === "city" ? { city: title }
            : field === "address" ? { address: title, city, postcode } : { [field]: title, ...(city && { city }), ...(postcode && { postcode }) };
          suggestions.set([title, subtitle].join("|"), { title, subtitle, changes });
        }
        if (!request.signal.aborted) setResult({ key: searchKey, suggestions: [...suggestions.values()].slice(0, 5) });
      } catch {
        if (!request.signal.aborted) setResult({ key: searchKey, error: true, suggestions: [] });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [country, field, open, query, searchKey]);

  function close() {
    setOpen(false);
    setActive(-1);
    session.current = null;
    setResult(null);
  }
  async function choose(item) {
    if (!item.placeId) {
      onSelect(item.changes);
      close();
      return;
    }
    const sessionToken = session.current;
    close();
    setLoading(true);
    try {
      const details = await api("/delivery-places/details", {
        method: "POST", auth: false, body: { placeId: item.placeId, sessionToken },
      });
      if (details.disabled) throw Error();
      const number = query.match(/^(\d+[a-z]?)\s+/i)?.[1];
      const line = details.address || item.title;
      onSelect({ ...details, address: number && !/^\d/.test(line) ? number + " " + line : line });
    } catch {
      setOpen(true);
      setResult({ key: searchKey, error: true, suggestions: [] });
    } finally { setLoading(false); }
  }
  function navigate(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") { close(); return; }
    const count = current?.suggestions.length;
    if (!visible || !count) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? (active + 1) % count : active <= 0 ? count - 1 : active - 1;
      setActive(next);
      document.getElementById(inputId + next)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      choose(current.suggestions[active]);
    }
  }
  return <div className={["delivery-address-field", className].filter(Boolean).join(" ")}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}>
    <label htmlFor={inputProps.id || inputId}>{label}</label>
    <input id={inputId} {...inputProps} value={value} readOnly={loading}
      role="combobox" aria-autocomplete="list" aria-expanded={visible} aria-controls={visible ? inputId + "-list" : undefined}
      aria-activedescendant={visible && active >= 0 ? inputId + active : undefined}
      onKeyDown={navigate} onFocus={() => setOpen(true)}
      onChange={event => { onChange(event.target.value); setActive(-1); setOpen(true); }} />
    {street && <Search className="delivery-search-icon" size={20} aria-hidden="true" />}
    {loading && <small role="status">Loading address...</small>}
    {visible && <div className="delivery-address-results">
      {street && <div className="delivery-suggestion-head">Suggestions
        <button type="button" aria-label="Close suggestions" onMouseDown={e => e.preventDefault()} onClick={close}><X size={18} /></button>
      </div>}
      <div role="listbox" id={inputId + "-list"} aria-label={label + " suggestions"}>
        {current?.suggestions.map((item, index) => <button type="button" role="option" tabIndex={-1}
          key={item.placeId || item.title + "|" + item.subtitle} id={inputId + index} aria-selected={active === index}
          onMouseDown={e => e.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => choose(item)}>
          <strong>{item.title}</strong>{item.subtitle && ", " + item.subtitle}
        </button>)}
      </div>
      <small role="status">{!current ? "Searching..." : current.error ? "Search is unavailable. Enter your details manually."
        : !current.suggestions.length ? "No matches. You can enter your details manually."
        : current.google ? <>Powered by <b>Google Maps</b></> : "Map data: OpenStreetMap contributors"}</small>
    </div>}
  </div>;
}

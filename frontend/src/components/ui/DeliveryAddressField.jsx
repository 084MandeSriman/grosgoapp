import { useEffect, useId, useState } from "react";

const geocoder = (import.meta.env.VITE_GEOCODER_URL || "https://photon.komoot.io").replace(/\/$/, "");
const countryNames = new Intl.DisplayNames("en-GB", { type: "region" });
const layers = { address: ["house", "street"], city: ["city", "locality", "district"], postcode: [] };

export default function DeliveryAddressField({ field, label, value, country, onChange, onSelect, className, ...inputProps }) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState(null);
  const query = value.trim();
  const searchKey = [country, field, query].join(":");
  const current = result?.key === searchKey ? result : null;

  useEffect(() => {
    if (!open || query.length < 3) return;
    const request = new AbortController();
    const timer = setTimeout(async () => {
      try {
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
          const title = field === "address" ? address : field === "city" ? place.name || city : postcode;
          if (!title || (field === "postcode" && !postcode.replace(/\s/g, "").startsWith(query.toUpperCase().replace(/\s/g, "")))) continue;
          const subtitle = field === "address" ? [city, postcode, countryNames.of(country)].filter(Boolean).join(", ")
            : field === "city" ? [place.county, place.state].filter(Boolean).join(", ") : city;
          const changes = field === "city" ? { city: title }
            : { [field]: building && !place.housenumber ? building + " " + title : title, ...(city && { city }), ...(postcode && { postcode }) };
          suggestions.set([title, subtitle].join("|"), { title, subtitle, changes });
        }
        if (!request.signal.aborted) setResult({ key: searchKey, suggestions: [...suggestions.values()].slice(0, 6) });
      } catch {
        if (!request.signal.aborted) setResult({ key: searchKey, error: true, suggestions: [] });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [country, field, open, query, searchKey]);

  return <div className={["delivery-address-field", className].filter(Boolean).join(" ")}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}>
    <label htmlFor={inputProps.id || inputId}>{label}</label>
    <input id={inputId} {...inputProps} value={value}
      onFocus={() => setOpen(true)} onChange={(event) => { onChange(event.target.value); setOpen(true); }} />
    {open && query.length >= 3 && <div className="delivery-address-results" aria-label={label + " suggestions"}>
      {current?.suggestions.map(({ title, subtitle, changes }) => <button type="button" key={title + "|" + subtitle}
        onClick={() => { onSelect(changes); setOpen(false); }}>
        {[title, subtitle].filter(Boolean).join(", ")}
      </button>)}
      <small role="status">{!current ? "Searching..." : current.error ? "Search is unavailable. Enter your details manually."
        : current.suggestions.length ? "Map data: OpenStreetMap contributors" : "No matches. You can enter your details manually."}</small>
    </div>}
  </div>;
}

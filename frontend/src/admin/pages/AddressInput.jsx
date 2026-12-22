import { useState } from "react";
import { Search } from "lucide-react";
import { useAddressSearch } from "./addressSearch.js";

export default function AddressInput({ id, label, value, countryCode, onChange, onSelect }) {
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  const { result: lookup } = useAddressSearch({ address1: value, country: countryCode }, searching && !!countryCode);
  const query = value.trim();
  const showList = searching && countryCode && query.length >= 3;
  const building = query.match(/^(\d+[a-z]?)\s+/i)?.[1];
  const suggestions = [];
  for (const place of lookup?.matches ?? []) {
    const number = place.address1.match(/^(\d+[a-z]?)\s+/i)?.[1];
    if (building && number && number.toLowerCase() !== building.toLowerCase()) continue;
    const address1 = building && !number ? building + " " + place.address1 : place.address1;
    const label = [address1, place.city, countryCode === "GB" ? "UK" : countryCode].filter(Boolean).join(", ");
    if (!suggestions.some(item => item.label.toLowerCase() === label.toLowerCase())) {
      suggestions.push({ ...place, address1, label });
    }
    if (suggestions.length === 5) break;
  }
  const selected = active < suggestions.length ? active : 0;
  function choose(place) {
    onSelect(place);
    setSearching(false);
  }
  function navigate(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && showList) {
      event.preventDefault();
      setSearching(false);
    } else if (["ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      setSearching(true);
      const count = suggestions.length;
      const next = showList && count ? (selected + (event.key === "ArrowDown" ? 1 : -1) + count) % count : 0;
      setActive(next);
      document.getElementById(id + "-option-" + next)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && showList) {
      event.preventDefault();
      if (suggestions[selected]) choose(suggestions[selected]);
    }
  }
  return (
  <div className="ad-field span" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setSearching(false); }}>
    <label className="ad-label" htmlFor={id}>{label}</label>
    <div className="ad-business-search">
      <Search size={18} aria-hidden="true" />
      <input id={id} required maxLength={150} autoComplete="off" value={value}
        role="combobox" aria-autocomplete="list" aria-expanded={!!showList}
        aria-controls={showList ? id + "-options" : undefined}
        aria-activedescendant={showList && suggestions.length ? id + "-option-" + selected : undefined}
        onFocus={() => { setActive(0); setSearching(true); }} onKeyDown={navigate}
        onChange={e => { onChange(e.target.value); setActive(0); setSearching(true); }} />
      {showList && <div className="ad-business-popup">
        <div id={id + "-options"} role="listbox" aria-label={label + " suggestions"}>
          {suggestions.map((place, index) =>
            <div key={place.label} role="option" aria-selected={selected === index} id={id + "-option-" + index}
              onMouseEnter={() => setActive(index)} onMouseDown={e => e.preventDefault()}
              onClick={() => choose(place)}>{place.label}</div>)}
        </div>
        {!suggestions.length && <div role="status">{!lookup ? "Searching for addresses..." : lookup.error
          ? "Address search unavailable. Enter your address manually." : "No matches. Try a street name or enter your address manually."}</div>}
        <small>Powered by Photon &middot; &copy; OpenStreetMap contributors</small>
      </div>}
    </div>
  </div>
  );
}

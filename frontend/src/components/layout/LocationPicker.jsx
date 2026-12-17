import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ChevronRight, LocateFixed, MapPin, Search, SquarePlus } from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { api } from "../../api.js";

const empty = { label: "Home", line: "", city: "", postcode: "" };
const format = a => [a.line, a.city, a.postcode].filter(Boolean).join(", ");
const feltham = [51.447, -0.410];
const geocoder = import.meta.env.VITE_GEOCODER_URL || "https://photon.komoot.io";

function place(feature) {
  const p = feature.properties;
  const [lng, lat] = feature.geometry.coordinates;
  const city = p.city || p.town || p.village || p.locality || p.county || "";
  const line = [p.housenumber, p.street].filter(Boolean).join(" ") || (p.name !== city ? p.name : "");
  return { point: [lat, lng], details: { ...empty, line: line || "", city, postcode: p.postcode || "" } };
}

function AddressMap({ point, onMove }) {
  const container = useRef(null);
  const map = useRef(null);
  const moveHandler = useRef(onMove);
  useEffect(() => { moveHandler.current = onMove; }, [onMove]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const view = L.map(container.current, { zoomControl: false, attributionControl: false, inertia: false, scrollWheelZoom: "center", touchZoom: "center" });
    map.current = view;
    L.control.attribution({ prefix: false }).addTo(view);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>'
    }).on("tileerror", () => setFailed(true)).on("tileload", () => setFailed(false)).addTo(view);
    const observer = new ResizeObserver(() => view.invalidateSize());
    observer.observe(container.current);
    return () => { observer.disconnect(); view.remove(); };
  }, []);
  useEffect(() => {
    const view = map.current;
    view.setView(point, view.getZoom() || 16, { animate: false });
    const moved = () => {
      const center = view.getCenter();
      if (center.distanceTo(point) > 1) moveHandler.current([center.lat, center.lng]);
    };
    const clicked = ({ latlng }) => moveHandler.current([latlng.lat, latlng.lng]);
    view.on("dragend keyup", moved).on("click", clicked);
    return () => { view.off("dragend keyup", moved).off("click", clicked); };
  }, [point]);
  return <>
    <div className="loc-tiles" ref={container} aria-label="Delivery map"/>
    <div className="loc-pin">
      <span>{failed ? "Map unavailable. Enter your address below." : "Place the pin where you’d like your order delivered"}</span>
      <MapPin fill="#df393b" color="#fff" size={38}/>
    </div>
  </>;
}

export default function LocationPicker({ addresses, status, onClose, onSelect }) {
  const dialog = useRef(null);
  const pending = useRef(null);
  const [step, setStep] = useState("list");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [point, setPoint] = useState(feltham);
  const [details, setDetails] = useState(empty);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const node = dialog.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.showModal();
    return () => {
      pending.current?.abort();
      node.close();
      document.body.style.overflow = previous;
    };
  }, []);

  function reset() {
    pending.current?.abort();
    pending.current = null;
    setMessage("");
    setResults([]);
  }

  function go(next) {
    reset();
    setQuery("");
    setStep(next);
    dialog.current.scrollTop = 0;
  }

  function back() {
    if (saving) return;
    if (step === "list") onClose();
    else go(step === "details" ? "map" : "list");
  }

  function pin(coords, address = empty) {
    go("map");
    setPoint(coords);
    setDetails(address);
  }

  async function lookup(coords) {
    reset();
    const request = new AbortController();
    pending.current = request;
    const params = coords ? { lat: coords[0], lon: coords[1], limit: 1 } :
      { q: query.trim(), lat: point[0], lon: point[1], limit: 5 };
    setMessage(coords ? "Finding address…" : "Searching…");
    const timeout = setTimeout(() => request.abort(), 9000);
    try {
      const response = await fetch(geocoder + (coords ? "/reverse?" : "/api?") + new URLSearchParams(params), { signal: request.signal });
      if (!response.ok) throw new Error();
      const { features } = await response.json();
      if (request.signal.aborted) return;
      const matches = features.map(place).filter(({ details }, index, all) =>
        format(details) && all.findIndex(item => format(item.details) === format(details)) === index
      );
      if (!matches.length) {
        setMessage("No match found. You can enter the address manually.");
      } else {
        if (coords) setDetails(matches[0].details);
        else setResults(matches);
        setMessage("");
      }
    } catch {
      if (pending.current === request && dialog.current) setMessage("Address lookup unavailable. Enter your address manually.");
    } finally { clearTimeout(timeout); }
  }

  function move(coords) {
    pin(coords);
    lookup(coords);
  }

  function locate() {
    reset();
    if (!navigator.geolocation) return setMessage("Location unavailable. Search or add an address.");
    const request = new AbortController();
    pending.current = request;
    setMessage("Locating you…");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (!request.signal.aborted) move([coords.latitude, coords.longitude]);
    }, () => {
      if (!request.signal.aborted) setMessage("Couldn’t access your location. Allow location access or enter an address.");
    }, { enableHighAccuracy: true, timeout: 12000 });
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const { address } = await api("/addresses", { method: "POST", body: details });
      onSelect(address);
    } catch (error) {
      setMessage(error.message);
      setSaving(false);
    }
  }

  const filtered = addresses.filter(a => (a.label + " " + format(a)).toLowerCase().includes(query.trim().toLowerCase()));
  return createPortal(<dialog ref={dialog} className="location-picker" aria-labelledby="loc-title"
    onCancel={e => { e.preventDefault(); back(); }}>
    <div className="loc-head">
      <button onClick={back} aria-label="Back" disabled={saving}><ArrowLeft/></button>
      <h2 id="loc-title">{{ list: "Select your location", map: "Add Address", details: "Address details" }[step]}</h2>
    </div>
    {step !== "details" && <div className="loc-search">
      <form onSubmit={e => { e.preventDefault(); if (query.trim()) lookup(); }}>
        <button aria-label="Search for address"><Search/></button>
        <input type="search" aria-label="Address search" enterKeyHint="search" value={query}
          placeholder={step === "list" ? "Search / Add new address" : "Search for address"}
          onChange={e => { reset(); setQuery(e.target.value); }}/>
      </form>
      {message && <p role="status">{message}</p>}
      {results.length > 0 && <div className="loc-results">{results.map(({point, details}, i) =>
        <button key={i} onClick={() => pin(point, details)}><MapPin/>{format(details)}</button>)}</div>}
    </div>}
    {step === "list" && <div className="loc-list">
      <button onClick={locate}><LocateFixed/>Use current location<ChevronRight/></button>
      <button onClick={() => pin(feltham)}><SquarePlus/>Add new address<ChevronRight/></button>
      <h3>Saved addresses</h3>
      {filtered.map(a => <button key={a.id} onClick={() => onSelect(a)}>
        <MapPin/><span>{a.label}<small>{format(a)}</small></span><ChevronRight/>
      </button>)}
      {!filtered.length && <p>{status === "loading" ? "Loading…" : status === "error" ? "Unable to load saved addresses." : query ? "Press search to find a new address." : "No saved addresses yet."}</p>}
    </div>}
    {step === "map" && <>
      <div className="loc-map">
        <AddressMap point={point} onMove={move}/>
        <button className="loc-gps" onClick={locate}><LocateFixed/>Use current location</button>
      </div>
      <div className="loc-sheet">
        <small>DELIVERING YOUR ORDER TO</small>
        <strong><MapPin color="#df393b"/>{format(details) || "Confirm your delivery address"}</strong>
        <button className="loc-primary" onClick={() => go("details")}>Add address details</button>
      </div>
    </>}
    {step === "details" && <form className="loc-fields" onSubmit={save}>
      {[["label","Save as",60],["line","House / flat number and street",255],["city","Town or city",120],["postcode","Postcode",20]].map(([key,label,max]) =>
        <label key={key}>{label}<input required maxLength={max} value={details[key]}
          onChange={e => setDetails({ ...details, [key]: e.target.value })}/></label>)}
      {message && <p role="alert">{message}</p>}
      <button className="loc-primary" disabled={saving}>{saving ? "Saving…" : "Save and select address"}</button>
    </form>}
  </dialog>, document.body);
}

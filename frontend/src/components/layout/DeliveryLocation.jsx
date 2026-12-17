import { lazy, Suspense, useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { api } from "../../api.js";
import "./DeliveryLocation.css";

const LocationPicker = lazy(() => import("./LocationPicker.jsx"));

export default function DeliveryLocation({ userId, onDestination }) {
  const [open, setOpen] = useState(false);
  const [addresses, setAddresses] = useState([]);
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState("loading");
  const key = "grosgo-location-" + userId;

  useEffect(() => {
    let active = true;
    api("/addresses").then(({ addresses }) => {
      if (!active) return;
      let id;
      try { id = sessionStorage.getItem(key); } catch {}
      const address = addresses.find(a => String(a.id) === id) || addresses.find(a => a.isDefault);
      setAddresses(addresses);
      setSelected(address);
      onDestination({ userId, address });
      setStatus("ready");
    }).catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, [key, userId, onDestination]);

  function select(address) {
    try { sessionStorage.setItem(key, address.id); } catch {}
    setSelected(address);
    setAddresses(list => [address, ...list.filter(a => a.id !== address.id)]);
    onDestination({ userId, address });
    setOpen(false);
  }

  return <>
    <button className="delivery-trigger" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <strong>Deliver to</strong>
      <span><span>{selected ? [selected.line, selected.city].join(", ") : "Select location"}</span><ChevronDown size={14}/></span>
    </button>
    {open && <Suspense fallback={null}>
      <LocationPicker addresses={addresses} status={status} onSelect={select} onClose={() => setOpen(false)}/>
    </Suspense>}
  </>;
}

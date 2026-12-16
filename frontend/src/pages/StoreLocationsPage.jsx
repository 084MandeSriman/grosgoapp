import { MapPin } from "lucide-react";
import { storefrontSettings } from "../data/storeSettings.js";

export default function StoreLocationsPage() {
  const locations = storefrontSettings.storefrontLocations ?? [];
  return <main className="wrap page-content">
    <div className="page-intro compact-intro"><h1>Store locations</h1></div>
    {!locations.length && <p>No storefronts are currently listed.</p>}
    <div className="checkout-layout">
      {locations.map((location) => <article key={location.id} className="form-panel">
        <div className="panel-heading"><MapPin size={20} /><h2>{location.name}</h2></div>
        <p>{location.address}</p>
        {location.phone && <a href={"tel:" + location.phone.replace(/[^+\d]/g, "")}>{location.phone}</a>}
      </article>)}
    </div>
  </main>;
}

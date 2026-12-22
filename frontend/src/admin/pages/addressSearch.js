import { useEffect, useState } from "react";
import { getAlpha2Codes } from "i18n-iso-countries";
import { getCountries, getCountryCallingCode } from "libphonenumber-js";

const names = new Intl.DisplayNames("en-GB", { type: "region" });
export const countryName = (country) => names.of(country);
export const countryOptions = Object.keys(getAlpha2Codes()).map((code) => [code, countryName(code)])
  .sort((first, second) => first[1].localeCompare(second[1], "en-GB"));
export const dialCodes = Object.fromEntries(getCountries().map((code) => [code, getCountryCallingCode(code)]));
export const dialOptions = Object.entries(dialCodes)
  .map(([code, prefix]) => [code, countryName(code) + " (+" + prefix + ")"])
  .sort((first, second) => first[1].localeCompare(second[1], "en-GB"));
const geocoder = (import.meta.env.VITE_GEOCODER_URL || "https://photon.komoot.io").replace(/\/$/, "");

export function useAddressSearch(address, searching) {
  const [lookup, setLookup] = useState(null);
  const query = address.address1.trim();
  const searchKey = address.country + ":" + query;
  const result = lookup?.key === searchKey ? lookup : null;
  useEffect(() => {
    if (!searching || query.length < 3) return;
    const request = new AbortController();
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams({ q: query, countrycode: address.country, limit: "8" });
      params.append("layer", "house");
      params.append("layer", "street");
      try {
        const response = await fetch(geocoder + "/api?" + params, {
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(6000)]),
        });
        if (!response.ok) throw new Error("Address search unavailable");
        const { features } = await response.json();
        const matches = features.map(({ properties }) => properties)
          .filter((place) => place.countrycode?.toUpperCase() === address.country)
          .map((place) => ({
            address1: place.street ? [place.housenumber, place.street].filter(Boolean).join(" ") : place.name,
            city: place.city || place.town || place.village || place.locality || "",
            postcode: place.postcode || "",
            region: place.state || place.county || "",
          })).filter((place) => place.address1);
        if (!request.signal.aborted) setLookup({ key: searchKey, matches });
      } catch {
        if (!request.signal.aborted) setLookup({ key: searchKey, error: true });
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [address.country, query, searchKey, searching]);
  return { query, result, setLookup };
}

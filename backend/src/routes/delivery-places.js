import { Router } from "express";
import rateLimit from "express-rate-limit";
import { bad, HttpError } from "../utils/http.js";

const router = Router();
router.use(rateLimit({ windowMs: 60000, limit: 60, standardHeaders: true, legacyHeaders: false }));
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!process.env.GOOGLE_PLACES_API_KEY?.trim()) return res.json({ disabled: true });
  if (!/^[a-zA-Z0-9_-]{16,36}$/.test(req.body?.sessionToken || "")) throw bad("Invalid search session.");
  next();
});

async function places(path, mask, body) {
  try {
    const response = await fetch("https://places.googleapis.com/v1/places" + path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": process.env.GOOGLE_PLACES_API_KEY.trim(), "X-Goog-FieldMask": mask },
      body: body && JSON.stringify(body), signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw Error();
    return await response.json();
  } catch {
    throw new HttpError(503, "Address lookup unavailable. Enter the address manually.");
  }
}

router.post("/suggestions", async (req, res) => {
  const { input, sessionToken } = req.body;
  if (typeof input !== "string" || input.trim().length < 3 || input.length > 200) throw bad("Check the address.");
  const data = await places(":autocomplete", "suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat", {
    input, sessionToken, includedRegionCodes: ["gb"], languageCode: "en-GB",
    includedPrimaryTypes: ["street_address", "premise", "subpremise", "route"],
  });
  const suggestions = (data.suggestions || []).flatMap(({ placePrediction: p }) => {
    const title = p?.structuredFormat?.mainText?.text;
    if (!p?.placeId || !title) return [];
    return [{ placeId: p.placeId, title, subtitle: p.structuredFormat.secondaryText?.text || "" }];
  });
  res.json({ suggestions: suggestions.slice(0, 5) });
});

export function addressFields(parts) {
  const get = type => parts.find(p => p.types.includes(type))?.longText || "";
  if (!parts.some(p => p.types.includes("country") && p.shortText === "GB")) throw bad("Choose a UK address.");
  return {
    address: [get("subpremise"), get("premise"), [get("street_number"), get("route")].filter(Boolean).join(" ")].filter(Boolean).join(", "),
    city: get("postal_town") || get("locality") || get("sublocality"),
    postcode: get("postal_code").toUpperCase(),
  };
}

router.post("/details", async (req, res) => {
  const { placeId, sessionToken } = req.body;
  if (typeof placeId !== "string" || !/^[a-zA-Z0-9_-]{1,255}$/.test(placeId)) throw bad("Invalid place.");
  const params = new URLSearchParams({ sessionToken, languageCode: "en-GB" });
  const data = await places("/" + placeId + "?" + params, "addressComponents");
  res.json(addressFields(data.addressComponents || []));
});

export default router;

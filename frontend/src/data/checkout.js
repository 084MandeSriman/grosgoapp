export const SHIPPING_OPTIONS = [
  { id: "local", name: "Local delivery", distance: "Up to 5 miles", fee: 1.99 },
  { id: "standard", name: "Standard delivery", distance: "Over 5 to 13 miles", timing: "1 to 3 business days", fee: 4.99 },
];

export function readCheckout() {
  try { return JSON.parse(sessionStorage.getItem("grosgo-delivery") || "{}") || {}; }
  catch { return {}; }
}

export function shippingOption(id) {
  return SHIPPING_OPTIONS.find((option) => option.id === id) || SHIPPING_OPTIONS[0];
}

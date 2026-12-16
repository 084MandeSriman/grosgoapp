import { bad, isHexColor, str } from "./http.js";
import { stripeSetup } from "./stripe.js";

export const demoMethods = [
  { id: "card", name: "Card", enabled: true, kind: "demo" },
  { id: "paypal", name: "PayPal", enabled: true, kind: "demo" },
  { id: "apple", name: "Apple Pay", enabled: true, kind: "demo" },
];

export const paymentDefaults = {
  stripeEnabled: false,
  demoEnabled: true,
  demoMethods,
  manualMethods: [{ id: "cod", name: "Cash on delivery", enabled: false,
    details: "Pay when your order arrives.", instructions: "Have your payment ready when your order is delivered." }],
  payout: { frequency: "business-day", statementName: "GrosGo", email: false },
  giftCardMonths: "",
  wallet: { header: "GrosGo", cardColor: "#386032", textColor: "#ffffff", secondaryColor: "#e5efde", logo: "", banner: "" },
};

const requireBoolean = (value) => {
  if (typeof value !== "boolean") throw bad("Choose whether each payment option is enabled.");
  return value;
};

export function readPaymentSettings(input) {
  const demos = input.demoMethods;
  const manual = input.manualMethods;
  if (!Array.isArray(demos) || demos.length !== demoMethods.length ||
      !demoMethods.every(({ id }) => demos.filter((method) => method?.id === id).length === 1) ||
      !Array.isArray(manual) || manual.length > 20) throw bad("Review your payment methods.");
  const manualMethods = manual.map((method) => {
    if (typeof method?.id !== "string" || !/^(?:cod|offline-[a-f0-9]{12})$/.test(method.id)) throw bad("Invalid manual payment method.");
    const name = str(method.name, 80);
    const instructions = str(method.instructions, 2000);
    const enabled = requireBoolean(method.enabled);
    if (!name || (enabled && !instructions)) throw bad("Enter a name for each manual method and instructions for each enabled method.");
    return { id: method.id, name, details: str(method.details, 300), instructions, enabled };
  });
  if (new Set(manualMethods.map(({ id }) => id)).size !== manualMethods.length) throw bad("Each payment method must have a unique ID.");

  const { payout, wallet } = input;
  if (!["business-day", "weekly", "monthly"].includes(payout?.frequency)) throw bad("Choose a payout frequency.");
  const giftCardMonths = String(input.giftCardMonths ?? "");
  if (giftCardMonths !== "" && !/^(?:[1-9]|[1-5]\d|60)$/.test(giftCardMonths)) throw bad("Enter a gift card expiration from 1 to 60 months.");
  const { cardColor, textColor, secondaryColor } = wallet ?? {};
  if (![cardColor, textColor, secondaryColor].every(isHexColor)) throw bad("Choose valid Wallet preview colours.");
  const images = ["logo", "banner"].map((key) => {
    const path = wallet[key] ?? "";
    if (typeof path !== "string" || (path && !/^\/uploads\/[a-z0-9_.-]+$/i.test(path))) throw bad("Select an uploaded image.");
    return [key, path];
  });
  return {
    stripeEnabled: requireBoolean(input.stripeEnabled ?? false),
    demoEnabled: requireBoolean(input.demoEnabled),
    demoMethods: demos.map((method) => ({ ...demoMethods.find(({ id }) => id === method.id),
      name: str(method.name, 80) || demoMethods.find(({ id }) => id === method.id).name, enabled: requireBoolean(method.enabled) })),
    manualMethods, giftCardMonths,
    payout: { frequency: payout.frequency, statementName: str(payout.statementName, 80), email: requireBoolean(payout.email) },
    wallet: { header: str(wallet.header, 80), cardColor, textColor, secondaryColor, ...Object.fromEntries(images) },
  };
}

export function checkoutMethods(settings) {
  return [
    ...(settings.stripeEnabled && stripeSetup().ready ? [{ id: "stripe", name: "Card via Stripe (test)", kind: "stripe" }] : []),
    ...(settings.demoEnabled ? settings.demoMethods.filter(({ enabled }) => enabled).map(({ id, name, kind }) => ({ id, name, kind })) : []),
    ...settings.manualMethods.filter(({ enabled }) => enabled).map(({ id, name, details }) => ({ id, name, details, kind: "manual" })),
  ];
}

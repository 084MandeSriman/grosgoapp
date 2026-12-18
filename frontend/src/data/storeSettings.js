export const storefrontSettings = {
  general: { name: "GrosGo", supportEmail: "GrosGo.london@outlook.com" },
  shipping: { fee: 2.5, freeFrom: 35, deliverySlots: ["Today, 6pm – 8pm", "Tomorrow, 10am – 12pm", "Tomorrow, 2pm – 4pm"] },
  accounts: { registration: true },
  checkout: { note: "" },
  privacy: { analytics: true },
  policies: {},
};

export const policyTitles = { privacy: "Privacy Policy", terms: "Terms and Conditions", returns: "Returns policy" };

export function deliveryFee(subtotal) {
  const { fee, freeFrom } = storefrontSettings.shipping;
  return subtotal > 0 && subtotal < freeFrom ? fee : 0;
}

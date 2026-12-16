import { parseJson } from "./http.js";

export const ORDER_STATUSES = ["placed", "preparing", "out_for_delivery", "delivered", "cancelled"];
export const statusIndex = (s) => Math.max(0, ["placed", "preparing", "out_for_delivery", "delivered"].indexOf(s));

export const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, phone: u.phone || "", dob: u.dob || "", role: u.role,
});

export const categoryOut = (r) => ({
  id: r.id, slug: r.slug, name: r.name, title: r.title, match: r.title, sub: r.sub, icon: r.icon,
  image: r.image, foods: parseJson(r.foods, []), blurb: r.blurb,
  tint: [r.tint_from, r.tint_to], sortOrder: r.sort_order, isActive: !!r.is_active,
});

export const dealOut = (d) => ({
  slug: d.slug, title: d.title, sub: d.sub, eyebrow: d.eyebrow, copy: d.copy, image: d.image, icon: d.icon,
  tone: d.tone, badge: d.badge, foods: parseJson(d.foods, []), rule: { type: d.rule_type, value: d.rule_value },
});

/* r = products row joined with the category columns (c_title, c_slug, c_icon, c_tint_from, c_tint_to) */
export const productOut = (r) => {
  const details = parseJson(r.details, {}) || {};
  let art = null;
  if (r.art_emoji) art = [r.art_emoji, r.art_from || "#fbf1d7", r.art_to || "#f8ab82"];
  else if (!r.image) art = [r.c_icon || "🛒", r.c_tint_from || "#fbf1d7", r.c_tint_to || "#b8d4af"];
  return {
    id: r.id, name: r.name, category: r.c_title, categoryId: r.category_id, categorySlug: r.c_slug,
    price: Number(r.price), unit: r.unit, tag: r.tag, image: r.image,
    rating: Number(r.rating), popularity: r.popularity, stock: r.stock, isActive: !!r.is_active, art,
    desc: details.description, compareAtPrice: details.compareAtPrice, unitPrice: details.unitPrice,
    unitPriceLabel: details.unitPriceLabel, disclosures: details.disclosures,
    seoTitle: details.seoTitle, seoDescription: details.seoDescription,
  };
};

export const orderOut = (o, items = [], payment, shipping) => ({
  id: o.id,
  number: o.number,
  items: items.map((i) => ({ id: i.product_id ?? -i.id, name: i.name, unit: i.unit, price: Number(i.price), category: i.category, qty: i.qty })),
  subtotal: Number(o.subtotal), fee: Number(o.fee), total: Number(o.total),
  discounts: parseJson(o.discounts, []).map(({ title, code, amount }) => ({ title, code, amount })),
  delivery: { name: o.delivery_name, phone: o.delivery_phone, address: o.delivery_address, city: o.delivery_city, postcode: o.delivery_postcode, slot: o.delivery_slot },
  method: o.payment_method,
  ...(shipping && { shipping: { ...parseJson(shipping.selection, {}), pickupStatus: shipping.pickup_status } }),
  ...(payment && { payment: { name: payment.method_name, instructions: payment.instructions,
    status: payment.received_at ? "received" : "pending" } }),
  status: o.status,
  statusIndex: statusIndex(o.status),
  createdAt: o.created_at instanceof Date ? o.created_at.toISOString() : o.created_at,
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryMiles, deliveryRate, shopPostcode, checkoutPhone } from "../src/utils/uk-delivery.js";

test("local radius includes three miles, free spend excludes exactly £35", () => {
  for (const [subtotal, miles, expected] of [
    [35.01, 3, 0], [35, 3, 699], [1.20, 0, 699], [35.01, 3.00001, 699], [99, 45, 699],
  ]) {
    const rate = deliveryRate(subtotal, miles);
    assert.equal(rate.price, expected);
    assert.equal(rate.name, expected ? "Standard Delivery" : "Free Delivery");
    if (expected) assert.match(rate.details, /1–3 days/);
  }
  assert.throws(() => deliveryRate(45, NaN));
});

test("shop location takes precedence over store postcode and fallback", () => {
  const store = {storePostcode: "SW1A 1AA"};
  assert.equal(shopPostcode({locations:[{id:"shop", address:"Hereford Road TW13 5BS, UK"}]},store), "TW13 5BS");
  assert.equal(shopPostcode({},store), "SW1A 1AA");
  assert.equal(shopPostcode({},{}), "TW13 5BS");
});

test("distance uses normalised UK postcodes in miles and rejects invalid input", async () => {
  const lookup = async code => {
    if (code === "TW135BS") return {lat:51.447862,lon:-0.397356};
    if (code === "SW1A1AA") return {lat:51.501,lon:-0.142};
    throw new Error("unexpected postcode");
  };
  assert.equal(await deliveryMiles("tw13 5bs", "TW135BS", lookup), 0);
  const miles = await deliveryMiles("TW135BS", "sw1a 1aa", lookup);
  assert.ok(miles > 11 && miles < 12);
  await assert.rejects(deliveryMiles("TW135BS", "TW13", lookup), {status:400});
  await assert.rejects(deliveryMiles("TW135BS", "", lookup), {status:400});
});

test("only +44 with ten digits is accepted for checkout", () => {
  assert.equal(checkoutPhone("+447700900123"), "+447700900123");
  for (const value of ["", "07700900123", "+44770090012", "+4477009001234", "+44770090012a"]) {
    assert.throws(() => checkoutPhone(value), {status:400});
  }
});


test("shopper orders reprice the basket, reject stale quotes and save the automatic method", async t => {
  const { createOrder } = await import("../src/routes/orders.js");
  t.mock.method(globalThis, "fetch", async url => {
    const near = url.endsWith("/TW135BS");
    return { ok:true, json:async () => ({ result:{ latitude:near ? 51.447862 : 51.501, longitude:near ? -0.397356 : -0.142 } }) };
  });
  const writes = [];
  const db = { async query(sql, values) {
    if (sql.includes("FROM products p")) return [[{ id:1, price:"1.20", stock:100, shop_stock:100, name:"Rice", unit:"kg", category:"Rice" }]];
    if (sql.trim().startsWith("SELECT")) return [[]];
    writes.push({ sql, values });
    return [{ insertId: 42 }];
  }};
  const body = {
    items:{1:30}, payment:{method:"card"}, shippingMethod:"standard", quotedTotal:42.99,
    delivery:{name:"Checkout test", phone:"+447700900123", address:"Test road", city:"London",
      postcode:"SW1A 1AA", slot:"Old time slot", region:"ENG", instructions:"Ring bell"},
  };
  await assert.rejects(createOrder(db, 1, {...body,shippingMethod:"free-local"}, null), {status:409});
  await assert.rejects(createOrder(db, 1, {...body,quotedTotal:36}, null), {status:409});
  await assert.rejects(createOrder(db, 1, {...body,delivery:{...body.delivery,phone:"+4412"}}, null), {status:400});
  assert.equal(writes.length,0);
  await createOrder(db, 1, body, null);
  const order = writes.find(x=>x.sql.includes("INSERT INTO orders ")).values;
  assert.deepEqual(order.slice(2,5), [36,6.99,42.99]);
  assert.equal(order[11],"Standard Delivery");
  const selection = JSON.parse(writes.find(x=>x.sql.includes("INSERT INTO order_shipping_selection")).values[1]);
  assert.equal(selection.price,699);
  assert.equal(selection.instructions,"Ring bell");
  assert.equal(selection.region,"ENG");
});

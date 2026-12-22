import test from "node:test";
import assert from "node:assert/strict";
import { addressFields } from "../src/routes/delivery-places.js";

test("UK delivery addresses prefer the postal town and retain building suffixes", () => {
  const parts = Object.entries({street_number:"66B", route:"Hereford Road", locality:"London", postal_town:"Feltham", postal_code:"tw13 5bs"})
    .map(([type, longText]) => ({ types: [type], longText }));
  assert.throws(() => addressFields(parts), /UK address/);
  assert.deepEqual(addressFields([...parts, { types:["country"], shortText:"GB" }]), {
    address:"66B Hereford Road", city:"Feltham", postcode:"TW13 5BS",
  });
});

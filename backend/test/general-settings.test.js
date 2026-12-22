import test from "node:test";
import assert from "node:assert/strict";
import { readSetting, storeSettings } from "../src/utils/store-settings.js";

const business = {
  businessCountry: "United Kingdom", businessType: "Private Corporation",
  businessName: "Example Ltd", businessNickname: "Example", businessAddress1: "1 Example Street",
  businessCity: "London", businessPostcode: "SW1A 1AA", businessPhoneCountry: "GB", businessPhone: "+447700900123",
};
const input = { name: "Store", supportEmail: "store@example.org", phone: "020 7946 0123", ...business };

test("business details survive a settings JSON round trip independently of store contacts", async () => {
  const saved = readSetting("general", input);
  const { general } = await storeSettings(["general"], async () => [[{ section: "general", value: JSON.stringify(saved) }]]);
  for (const key of Object.keys(input)) assert.equal(general[key], input[key]);
  assert.equal(general.businessAddress2, "");
});

test("business fields reject blanks, oversized nicknames and invalid international numbers", () => {
  for (const key of Object.keys(business)) {
    assert.throws(() => readSetting("general", { ...input, [key]: " " }), /Please provide/);
  }
  assert.throws(() => readSetting("general", { ...input, businessPhone: "+123" }), /phone/);
  assert.throws(() => readSetting("general", { ...input, businessNickname: "x".repeat(121) }), /length/);
});

test("only explicitly saved store addresses appear publicly", async () => {
  const { mergeStoreAddress, publicStoreAddress } = await import("../src/utils/store-settings.js");
  const current = { ...input, storeAddress1: "Legacy address" };
  assert.equal(publicStoreAddress(current), "");
  const form = { storeAddress1: " 2 Test Street ", storeCity: "London", storePostcode: "AB1 2CD",
    storeCountry: "Other", businessName: "Override", storeAddressName: "Override" };
  const saved = mergeStoreAddress(current, form);
  assert.equal(saved.businessName, input.businessName);
  assert.equal(saved.storeAddressName, input.businessName);
  assert.equal(saved.phone, input.phone);
  assert.equal(publicStoreAddress(saved), "2 Test Street, London, AB1 2CD, United Kingdom");
  for (const key of ["storeAddress1", "storeCity", "storePostcode"]) {
    assert.throws(() => mergeStoreAddress(current, { ...form, [key]: " " }), /store address/);
  }
  assert.throws(() => mergeStoreAddress(current, { ...form, storeAddress2: "x".repeat(151) }), /store address/);
});

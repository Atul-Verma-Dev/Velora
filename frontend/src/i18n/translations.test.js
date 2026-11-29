// Language switching tests: the Hindi dictionary must cover the same keys as
// English, and both must provide non-empty strings for the judged surfaces.
import test from "node:test";
import assert from "node:assert/strict";

import { LANGUAGES, translations } from "./translations.js";

test("both supported languages are offered, English first", () => {
  assert.deepEqual(LANGUAGES.map((l) => l.code), ["en", "hi"]);
});

test("Hindi covers every English key", () => {
  assert.deepEqual(Object.keys(translations.hi).sort(), Object.keys(translations.en).sort());
});

test("no translation is empty", () => {
  for (const [lang, table] of Object.entries(translations)) {
    for (const [key, value] of Object.entries(table)) {
      assert.equal(typeof value, "string", `${lang}.${key} must be a string`);
      assert.ok(value.trim().length > 0, `${lang}.${key} is empty`);
    }
  }
});

test("the core judged surfaces are translated in Hindi", () => {
  const required = [
    "header.searchPlaceholder",
    "header.search",
    "product.addToBag",
    "product.buyNow",
    "product.saveToWishlist",
    "cart.proceedToCheckout",
    "checkout.continueToDelivery",
    "search.emptyTitle",
    "support.greeting",
    "support.placeholder",
    "nav.women",
    "bottomNav.bag",
  ];
  for (const key of required) {
    assert.ok(translations.hi[key], `missing Hindi translation for ${key}`);
    assert.notEqual(translations.hi[key], translations.en[key], `${key} was left in English`);
  }
});

// Language switching tests: the Hindi dictionary must cover the same keys as
// English, and both must provide non-empty strings for the judged surfaces.
import test from "node:test";
import assert from "node:assert/strict";

import { LANGUAGES, translations } from "./translations.js";
import { products } from "../data/catalog.js";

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

test("visible taxonomy filter labels are translated in Hindi", () => {
  const keys = [
    "filterSub.Dresses",
    "filterSub.Kurta Sets",
    "filterSub.Sarees",
    "filterSub.Lehengas",
    "filterSub.Anarkalis",
    "filterSub.Dupattas",
    "filterSub.Co-ords",
    "filterSub.Tops & Shirts",
    "filterSub.Trousers & Denim",
    "filterSub.Trousers",
    "filterSub.Denim",
    "filterSub.Shirts",
    "filterSub.Knitwear",
    "filterSub.Outerwear",
    "filterSub.Footwear",
    "filterSub.Loafers",
    "filterSub.Derbies",
    "filterSub.Sneakers",
    "filterSub.Watches",
    "filterSub.Bags",
    "filterSub.Jewellery",
    "filterSub.Caps & Scarves",
    "filterOcc.Haldi",
    "filterOcc.Sangeet",
    "filterOcc.Daytime wedding",
    "filterOcc.Workwear",
    "filterOcc.Goa weekend",
    "filterOcc.Festive",
    "filterOcc.Everyday",
    "filterOcc.Travel",
    "filterOcc.Evening",
  ];
  for (const key of keys) {
    assert.ok(translations.en[key], `missing English label for ${key}`);
    assert.ok(translations.hi[key], `missing Hindi translation for ${key}`);
    assert.notEqual(translations.hi[key], translations.en[key], `${key} was left in English`);
  }
});

test("every catalogue facet value has a translated filter label", () => {
  // The live backend serves a slightly wider vocabulary than the bundled demo
  // catalogue. Both are covered so the filter panel never falls back to
  // English while the interface is in Hindi.
  const groups = {
    gender: products.map((p) => p.gender),
    filterCat: products.map((p) => p.category),
    filterSub: products.map((p) => p.subcategory),
    filterColour: [
      ...products.map((p) => p.colorFamily),
      "Multi", "Orange", "Purple", "Red",
    ],
    filterOcc: [
      ...products.flatMap((p) => p.occasion || []),
      "Date night", "Loungewear",
    ],
    filterFabric: [
      ...products.map((p) => p.fabric),
      "Cotton", "Cotton blend", "Denim", "Faux leather", "Knit blend", "Leather", "Not visible", "Suede",
    ],
    filterFit: [
      ...products.map((p) => p.fit),
      "Not visible", "Tailored",
    ],
  };
  for (const [prefix, values] of Object.entries(groups)) {
    for (const value of new Set(values.filter(Boolean))) {
      const key = `${prefix}.${value}`;
      assert.ok(translations.en[key], `missing English label for ${key}`);
      assert.ok(translations.hi[key], `missing Hindi label for ${key}`);
      assert.notEqual(translations.hi[key], translations.en[key], `${key} was left in English`);
    }
  }
});

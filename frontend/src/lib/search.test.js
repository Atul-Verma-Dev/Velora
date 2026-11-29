// Search repair tests: budget shorthand, garment normalisation, strict hard
// filters and text-only retrieval. These pin the behaviours Phase 3 repaired.
import test from "node:test";
import assert from "node:assert/strict";

import { products } from "../data/catalog.js";
import { hardFilter, search, threadA } from "./search.js";

const budget = (query) => threadA(query).maxPrice;

// --- price shorthand -------------------------------------------------------

test("standalone thousands shorthand becomes the ceiling", () => {
  assert.equal(budget("3K"), 3000);
  assert.equal(budget("2k"), 2000);
  assert.equal(budget("2.5K"), 2500);
  assert.equal(budget("1.5k"), 1500);
});

test("rupee-formatted budgets parse", () => {
  assert.equal(budget("₹2,000"), 2000);
  assert.equal(budget("Rs. 2000"), 2000);
  assert.equal(budget("INR 2000"), 2000);
  assert.equal(budget("less than ₹3,000"), 3000);
});

test("budget cue phrases parse", () => {
  assert.equal(budget("under 3000"), 3000);
  assert.equal(budget("below 3K"), 3000);
  assert.equal(budget("up to 3K"), 3000);
  assert.equal(budget("within 2.5K"), 2500);
  assert.equal(budget("budget of 2000"), 2000);
});

test("a bare number is never read as money", () => {
  assert.equal(budget("size 4 kurta"), null);
  assert.equal(budget("length 42"), null);
  // "from 2020" is a year, not a floor price.
  assert.equal(threadA("from 2020 collection").minPrice, null);
});

// --- garment normalisation -------------------------------------------------

test("singular and plural garment names resolve to catalogue values", () => {
  assert.equal(threadA("kurta").subcategory, "Kurta Sets");
  assert.equal(threadA("kurtas").subcategory, "Kurta Sets");
  assert.equal(threadA("kurtis").subcategory, "Kurta Sets");
  assert.equal(threadA("saree").subcategory, "Sarees");
  assert.equal(threadA("sarees").subcategory, "Sarees");
  assert.equal(threadA("sari").subcategory, "Sarees");
  assert.equal(threadA("saris").subcategory, "Sarees");
  assert.equal(threadA("dupatta").subcategory, "Dupattas");
  assert.equal(threadA("dupattas").subcategory, "Dupattas");
  assert.equal(threadA("trousers").subcategory, "Trousers");
  assert.equal(threadA("pants").subcategory, "Trousers");
  assert.equal(threadA("jeans").subcategory, "Denim");
});

test("normalisation also carries the catalogue category", () => {
  assert.equal(threadA("kurtas").category, "Ethnic Wear");
  assert.equal(threadA("jeans").category, "Western Wear");
  assert.equal(threadA("dupattas").category, "Accessories");
});

// --- strict hard filtering -------------------------------------------------

test("a piece one rupee over the ceiling is excluded, not ranked", () => {
  const base = products.find((p) => p.id === "VLR-3001");
  const under = { ...base, id: "T-UNDER", price: 3000, stock: 5 };
  const over = { ...base, id: "T-OVER", price: 3001, stock: 5 };

  const { kept, excluded } = hardFilter([under, over], threadA("kurtas under 3K"));

  assert.deepEqual(kept.map((p) => p.id), ["T-UNDER"]);
  assert.equal(excluded.price, 1);
});

test("real results for 'kurtas under 3K' never exceed the ceiling", () => {
  const res = search(products, { query: "kurtas under 3K" });

  assert.ok(res.results.length > 0, "expected in-stock kurta sets under ₹3,000");
  for (const r of res.results) {
    assert.ok(r.product.price <= 3000, `${r.product.id} at ₹${r.product.price} exceeded the ceiling`);
    assert.equal(r.product.subcategory, "Kurta Sets");
  }
});

test("out-of-stock pieces never reach the ranked results", () => {
  const base = products.find((p) => p.id === "VLR-3001");
  const { kept, excluded } = hardFilter([{ ...base, id: "T-OOS", stock: 0 }], threadA("kurtas"));

  assert.equal(kept.length, 0);
  assert.equal(excluded.stock, 1);
});

test("an explicitly requested department is a hard constraint", () => {
  const base = products.find((p) => p.id === "VLR-3001");
  const women = { ...base, id: "T-W", gender: "Women", stock: 5 };
  const men = { ...base, id: "T-M", gender: "Men", stock: 5 };
  const unisex = { ...base, id: "T-U", gender: "Unisex", stock: 5 };

  const { kept, excluded } = hardFilter([women, men, unisex], threadA("women's kurtas"));

  assert.deepEqual(kept.map((p) => p.id).sort(), ["T-U", "T-W"]);
  assert.equal(excluded.gender, 1);
});

// --- retrieval paths -------------------------------------------------------

test("text-only search runs with no image and no visual weighting", () => {
  const res = search(products, { query: "sarees" });

  assert.equal(res.weights.image, 0);
  assert.equal(res.weights.text, 1);
  assert.ok(res.results.length > 0);
});

test("catalogue products carry no embeddings and remain discoverable", () => {
  // Text retrieval must never depend on a vector being present.
  assert.ok(products.every((p) => p.embedding === undefined));

  const res = search(products, { query: "cotton shirt" });
  assert.ok(res.results.length > 0);
});

test("category and subcategory constraints are enforced on the catalogue", () => {
  const sarees = search(products, { query: "sarees" });
  assert.ok(sarees.results.length > 0);
  assert.ok(sarees.results.every((r) => r.product.subcategory === "Sarees"));

  const footwear = search(products, { query: "footwear" });
  assert.ok(footwear.results.length > 0);
  assert.ok(footwear.results.every((r) => r.product.category === "Footwear"));
});

test("the parsed budget is the one the pipeline actually applies", () => {
  const res = search(products, { query: "under 3K" });
  assert.equal(res.intent.maxPrice, 3000);
  assert.ok(res.results.every((r) => r.product.price <= 3000));
});

// --- Hindi and Hinglish queries -------------------------------------------

test("hinglish garment and colour words reach the catalogue vocabulary", () => {
  const hinglish = threadA("kaala kurta");
  assert.equal(hinglish.subcategory, "Kurta Sets");
  assert.deepEqual(hinglish.colours, ["Black"]);

  assert.equal(threadA("kapde").query, "kapde");
  assert.equal(threadA("safed saree").subcategory, "Sarees");
  assert.deepEqual(threadA("safed saree").colours, ["White"]);
  assert.equal(threadA("gulabi dupatta").subcategory, "Dupattas");
  assert.deepEqual(threadA("gulabi dupatta").colours, ["Pink"]);
});

test("devanagari queries parse the same way", () => {
  assert.equal(threadA("साड़ी").subcategory, "Sarees");
  assert.equal(threadA("काला कुर्ता").subcategory, "Kurta Sets");
  assert.deepEqual(threadA("काला कुर्ता").colours, ["Black"]);
  assert.equal(threadA("शादी के लिए लहंगा").subcategory, "Lehengas");
  assert.deepEqual(threadA("शादी के लिए लहंगा").occasions, ["Wedding"]);
  assert.equal(threadA("औरतों की साड़ी").gender, "Women");
});

test("hinglish budgets parse, including word numerals", () => {
  assert.equal(budget("do hazaar se kam ka kurta"), 2000);
  assert.equal(budget("paanch sau tak ki saree"), 500);
  assert.equal(budget("₹2000 se kam"), 2000);
  assert.equal(budget("teen hazaar se kam"), 3000);
  assert.equal(budget("2 hazaar"), 2000);
  assert.equal(budget("do sau rupaye"), 200);
});

test("the English word 'do' is never read as a number", () => {
  assert.equal(budget("do you have a black kurta"), null);
});

test("hinglish search returns the right catalogue rows", () => {
  const res = search(products, { query: "kaala kurta" });

  assert.ok(res.results.length > 0, "expected in-stock black kurta sets");
  assert.ok(res.results.every((r) => r.product.subcategory === "Kurta Sets"));
  assert.equal(res.results[0].product.colorFamily, "Black");
});

test("singular garment names still constrain the category", () => {
  // "shoe" used to be absent while "shoes" was present, so the query had no
  // category constraint and an unrelated black piece could rank first.
  assert.equal(threadA("black shoe").category, "Footwear");
  assert.equal(threadA("earring").subcategory, "Jewellery");

  const res = search(products, { query: "black shoe" });
  assert.ok(res.results.length > 0, "expected in-stock footwear");
  assert.ok(res.results.every((r) => r.product.category === "Footwear"));
});

test("an explicitly named colour outranks other colours in the category", () => {
  const base = products.find((p) => p.category === "Footwear");
  const black = { ...base, id: "T-BLACK", color: "Black", colorFamily: "Black", rating: 4.1, unitsSold30d: 0, stock: 5 };
  const white = { ...base, id: "T-WHITE", color: "White", colorFamily: "White", rating: 4.9, unitsSold30d: 400, stock: 5 };

  const res = search([black, white], { query: "black shoe" });

  assert.deepEqual(res.results.map((r) => r.product.id), ["T-BLACK", "T-WHITE"]);
});

test("hinglish budget plus garment applies as a hard constraint", () => {
  const res = search(products, { query: "do hazaar se kam ki saree" });

  assert.equal(res.intent.maxPrice, 2000);
  assert.ok(res.results.every((r) => r.product.subcategory === "Sarees" && r.product.price <= 2000));
});

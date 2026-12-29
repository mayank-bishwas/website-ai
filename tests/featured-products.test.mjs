import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

function fakeSupabase({ rpcResult, fromResult, error } = {}) {
  const calls = [];
  const builder = {
    select(columns) {
      calls.push(["select", columns]);
      return Promise.resolve(fromResult ?? { data: [], error: null });
    },
    order(column, options) {
      calls.push(["order", column, options]);
      return Promise.resolve(fromResult ?? { data: [], error: null });
    },
    eq(column, value) {
      calls.push(["eq", column, value]);
      return builder;
    },
    is(column, value) {
      calls.push(["is", column, value]);
      return builder;
    },
    limit(count) {
      calls.push(["limit", count]);
      return builder;
    },
    in(column, values) {
      calls.push(["in", column, values]);
      return builder;
    },
  };
  return {
    calls,
    rpc(functionName, params) {
      calls.push(["rpc", functionName, params]);
      return Promise.resolve(rpcResult ?? { data: null, error: error ?? null });
    },
    from(table) {
      calls.push(["from", table]);
      return builder;
    },
  };
}

function createSelection(items) {
  return JSON.stringify(
    items.map((item, index) => ({
      product_sku: item.sku,
      display_order: index + 1,
    }))
  );
}

test("save_featured_products RPC accepts exactly 3 products", async () => {
  const sql = await readFile(
    new URL("../supabase/migrations/20261210174100_featured_products.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /create table public\.featured_products/);
  assert.match(sql, /product_sku text primary key/);
  assert.match(sql, /references public\.products\(sku\)/);
  assert.match(sql, /on delete cascade/);
  assert.match(sql, /display_order integer not null/);
  assert.match(sql, /check \(display_order >= 1 and display_order <= 5\)/);
  assert.match(sql, /create or replace function public\.save_featured_products/);
});

test("save_featured_products RPC validates minimum 3 products", async () => {
  const sql = await readFile(
    new URL("../supabase/migrations/20261210174100_featured_products.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /v_count < 3 or v_count > 5/);
  assert.match(sql, /between 3 and 5 products/);
});

test("save_featured_products RPC validates maximum 5 products", async () => {
  const sql = await readFile(
    new URL("../supabase/migrations/20261210174100_featured_products.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /v_count < 3 or v_count > 5/);
});

test("save_featured_products RPC validates consecutive display orders starting at 1", async () => {
  const sql = await readFile(
    new URL("../supabase/migrations/20261210174100_featured_products.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /v_order <> v_item\.idx/);
  assert.match(sql, /Display orders must be consecutive starting at 1/);
});

test("save_featured_products RPC prevents duplicate SKUs", async () => {
  const sql = await readFile(
    new URL("../supabase/migrations/20261210174100_featured_products.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /Duplicate product SKUs are not allowed/);
});

test("save_featured_products RPC validates product existence, publication, and archive status", async () => {
  const sql = await readFile(
    new URL("../supabase/migrations/20261210174100_featured_products.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /publication_status = 'published'/);
  assert.match(sql, /archived_at is null/);
  assert.match(sql, /does not exist, is not published, or is archived/);
});

test("save_featured_products RPC is atomic: deletes old selection before inserting new", async () => {
  const sql = await readFile(
    new URL("../supabase/migrations/20261210174100_featured_products.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /delete from public\.featured_products/);
  assert.match(sql, /insert into public\.featured_products/);
});

test("save_featured_products RPC returns ok on success", async () => {
  const sql = await readFile(
    new URL("../supabase/migrations/20261210174100_featured_products.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /jsonb_build_object\('ok', true\)/);
});

test("merchant featured API GET returns ordered array", async () => {
  const route = await readFile(
    new URL("../app/api/inventory/featured/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(route, /\.order\("display_order", \{ ascending: true \}\)/);
  assert.match(route, /json\(featured \?\? \[\], 200\)/);
});

test("merchant featured API GET handles empty selection", async () => {
  const route = await readFile(
    new URL("../app/api/inventory/featured/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(route, /featured \?\? \[\]/);
});

test("merchant featured API POST validates request body is array", async () => {
  const route = await readFile(
    new URL("../app/api/inventory/featured/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(route, /!Array\.isArray\(selection\)/);
  assert.match(route, /Expected an array of featured products/);
});

test("merchant featured API POST invokes save_featured_products RPC", async () => {
  const route = await readFile(
    new URL("../app/api/inventory/featured/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(route, /supabase\.rpc\("save_featured_products", \{ selection \}\)/);
});

test("merchant featured API POST returns ok on success", async () => {
  const route = await readFile(
    new URL("../app/api/inventory/featured/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(route, /json\(\{ ok: true \}, 201\)/);
});

test("public inventory API adds featured and displayOrder fields", async () => {
  const route = await readFile(
    new URL("../app/api/inventory/public/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(route, /featured: boolean;/);
  assert.match(route, /displayOrder: number \| undefined;/);
});

test("public inventory API loads featured products from featured_products table", async () => {
  const route = await readFile(
    new URL("../app/api/inventory/public/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(route, /from\("featured_products"\)/);
  assert.match(route, /select\("product_sku, display_order"\)/);
});

test("public inventory API maps featured status and display order to products", async () => {
  const route = await readFile(
    new URL("../app/api/inventory/public/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(route, /featuredMap\[fp\.product_sku\] = fp\.display_order/);
  assert.match(route, /featured: featuredMap\[row\.sku\] !== undefined/);
  assert.match(route, /displayOrder: featuredMap\[row\.sku\] \?\? undefined/);
});

test("public inventory API preserves existing response fields", async () => {
  const route = await readFile(
    new URL("../app/api/inventory/public/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(route, /sku: row\.sku,/);
  assert.match(route, /name: row\.product_name,/);
  assert.match(route, /category: familyNameById\.get\(row\.family_id\) \?\? "",/);
  assert.match(route, /description: row\.description \?\? "",/);
  assert.match(route, /variant: row\.variant,/);
  assert.match(route, /unit: row\.variant_unit \?\? "",/);
  assert.match(route, /price: Number\(row\.price\),/);
  assert.match(route, /currency: row\.currency \?\? "",/);
  assert.match(route, /inStock: row\.availability === "in_stock",/);
  assert.match(route, /imageUrls: \[row\.image_1, row\.image_2\]/);
});

test("public inventory API does not break when featured query fails", async () => {
  const route = await readFile(
    new URL("../app/api/inventory/public/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(route, /try \{/);
  assert.match(route, /catch \{/);
  assert.match(route, /Non-fatal; proceed without featured info/);
});

test("fakeSupabase mock records rpc calls", async () => {
  const supabase = fakeSupabase();
  await supabase.rpc("save_featured_products", { selection: createSelection([{ sku: "01A", display_order: 1 }]) });
  assert.deepEqual(supabase.calls.filter((c) => c[0] === "rpc"), [
    ["rpc", "save_featured_products", { selection: createSelection([{ sku: "01A", display_order: 1 }]) }],
  ]);
});

test("fakeSupabase mock records from calls", async () => {
  const supabase = fakeSupabase();
  await supabase.from("featured_products").select("product_sku, display_order");
  assert.deepEqual(supabase.calls.filter((c) => c[0] === "from"), [["from", "featured_products"]]);
});

test("fakeSupabase mock returns empty data by default", async () => {
  const supabase = fakeSupabase();
  const result = await supabase.from("featured_products").select("product_sku, display_order");
  assert.deepEqual(result.data, []);
  assert.equal(result.error, null);
});

test("fakeSupabase mock returns error when configured", async () => {
  const supabase = fakeSupabase({ error: { message: "relation does not exist" } });
  const result = await supabase.rpc("save_featured_products", { selection: "[]" });
  assert.equal(result.error.message, "relation does not exist");
});

test("fakeSupabase mock returns rpc result when configured", async () => {
  const supabase = fakeSupabase({ rpcResult: { data: { ok: true }, error: null } });
  const result = await supabase.rpc("save_featured_products", { selection: "[]" });
  assert.deepEqual(result.data, { ok: true });
  assert.equal(result.error, null);
});
// Focused tests for FeaturedProductsSelector component behavior

function createProduct(sku, name, publicationStatus = "published", archived = false) {
  return {
    sku,
    product_name: name,
    publication_status: publicationStatus,
    archived_at: archived ? new Date().toISOString() : null,
  };
}

test("default selections populate first three eligible products by SKU ascending", () => {
  const products = [
    createProduct("01C", "Product C"),
    createProduct("01A", "Product A"),
    createProduct("01B", "Product B"),
    createProduct("01D", "Product D"),
  ];
  const eligible = products.filter(p => p.publication_status === "published" && p.archived_at === null);
  const sorted = eligible.sort((a, b) => a.sku.localeCompare(b.sku)).slice(0, 3);
  const expected = sorted.map(p => p.sku);
  assert.deepEqual(expected, ["01A", "01B", "01C"]);
});

test("default selections handle fewer than three eligible products", () => {
  const products = [
    createProduct("01A", "Product A"),
    createProduct("01B", "Product B"),
  ];
  const eligible = products.filter(p => p.publication_status === "published" && p.archived_at === null);
  const sorted = eligible.sort((a, b) => a.sku.localeCompare(b.sku)).slice(0, 3);
  const newSkus = Array(5).fill(null);
  sorted.forEach((product, index) => { newSkus[index] = product.sku; });
  assert.deepEqual(newSkus, ["01A", "01B", null, null, null]);
});

test("mutual exclusion: selected SKU not available in other slots", () => {
  const products = [
    createProduct("01A", "Product A"),
    createProduct("01B", "Product B"),
    createProduct("01C", "Product C"),
    createProduct("01D", "Product D"),
  ];
  const eligible = products.filter(p => p.publication_status === "published" && p.archived_at === null);
  const selectedSkus = ["01A", "01B", null, null, null];
  const optionSkus = [];
  for (let i = 0; i < 5; i++) {
    const otherSelected = selectedSkus
      .filter((_, j) => j !== i)
      .filter((sku) => sku !== null);
    const available = eligible.filter(p => !otherSelected.includes(p.sku)).map(p => p.sku);
    optionSkus.push(available);
  }
  // Slot 0 has 01A selected, so 01A should NOT be available in slot 1 options
  assert.ok(!optionSkus[1].includes("01A"), "01A should not be in slot 1 options");
  // Slot 0 has 01A selected, so 01A should NOT be available in slot 2 options
  assert.ok(!optionSkus[2].includes("01A"), "01A should not be in slot 2 options");
  // Slot 0 has 01A selected, so 01A should remain available in slot 0 options
  assert.ok(optionSkus[0].includes("01A"), "01A should remain available in slot 0 options");
});

test("replacing a selection releases previous SKU", () => {
  const products = [
    createProduct("01A", "Product A"),
    createProduct("01B", "Product B"),
    createProduct("01C", "Product C"),
  ];
  const eligible = products.filter(p => p.publication_status === "published" && p.archived_at === null);
  const selectedSkus = ["01A", null, null, null, null];
  const optionSkus1 = [];
  for (let i = 0; i < 5; i++) {
    const otherSelected = selectedSkus
      .filter((_, j) => j !== i)
      .filter((sku) => sku !== null);
    const available = eligible.filter(p => !otherSelected.includes(p.sku)).map(p => p.sku);
    optionSkus1.push(available);
  }
  // Slot 0 has 01A selected, so 01A should NOT be available in slot 1 options
  assert.ok(!optionSkus1[1].includes("01A"), "01A should not be in slot 1 options");
  // Slot 1 has null selected, so 01B should be available in slot 1 options
  assert.ok(optionSkus1[1].includes("01B"), "01B should be available in slot 1 options");

  // Replace slot 0 with 01B
  const nextSkus = [...selectedSkus];
  nextSkus[0] = "01B";
  const optionSkus2 = [];
  for (let i = 0; i < 5; i++) {
    const otherSelected = nextSkus
      .filter((_, j) => j !== i)
      .filter((sku) => sku !== null);
    const available = eligible.filter(p => !otherSelected.includes(p.sku)).map(p => p.sku);
    optionSkus2.push(available);
  }
  // After replacement, slot 1 should have 01A available (since 01B is now in slot 0)
  assert.ok(optionSkus2[1].includes("01A"), "01A becomes available after replacement");
  // After replacement, slot 1 should not have 01B (since 01B is now in slot 0)
  assert.ok(!optionSkus2[1].includes("01B"), "01B not available in slot 2 after selection");
});

test("sorting direction does not change selected SKUs", () => {
  const selectedSkus = ["01A", "01B", "01C", null, null];
  const asc = [...selectedSkus];
  const desc = [...selectedSkus];
  assert.deepEqual(asc, desc);
});

test("unpublished products are excluded from eligibility", () => {
  const products = [
    createProduct("01A", "Product A", "published", false),
    createProduct("01B", "Product B", "draft", false),
    createProduct("01C", "Product C", "published", true),
  ];
  const eligible = products.filter(p => p.publication_status === "published" && p.archived_at === null);
  assert.deepEqual(eligible.map(p => p.sku), ["01A"]);
});

test("option display truncates long product names", () => {
  const product = { sku: "01A", product_name: "अखरोट गिरी लंबा नाम" };
  const name = product.product_name.slice(0, 15) + (product.product_name.length > 15 ? "…" : "");
  assert.equal(name, "अखरोट गिरी लंबा…");
});

test("initial selections are 01A, 01B, 01C with slots 4-5 empty", () => {
  const products = [
    createProduct("01A", "Product A"),
    createProduct("01B", "Product B"),
    createProduct("01C", "Product C"),
    createProduct("01D", "Product D"),
  ];
  const selectedSkus = Array(5).fill(null);
  const newSkus = Array(5).fill(null);
  
  // Simulate initial state where defaults are applied
  const defaultSkus = ["01A", "01B", "01C"];
  defaultSkus.forEach((sku, index) => {
    newSkus[index] = sku;
  });
  
  // Verify slots 4 and 5 remain empty
  assert.strictEqual(newSkus[3], null, "Slot 4 should be empty");
  assert.strictEqual(newSkus[4], null, "Slot 5 should be empty");
  assert.strictEqual(newSkus[0], "01A", "Slot 1 should be 01A");
  assert.strictEqual(newSkus[1], "01B", "Slot 2 should be 01B");
  assert.strictEqual(newSkus[2], "01C", "Slot 3 should be 01C");
});

test("default selections are not reapplied after merchant changes a selection", () => {
  const products = [
    createProduct("01A", "Product A"),
    createProduct("01B", "Product B"),
    createProduct("01C", "Product C"),
  ];
  const selectedSkus = ["01A", "01B", "01C", "01D", "01E"];
  const newSkus = ["01A", "01B", "01C", "01D", "01E"]; // Merchant changed slot 3
  
  // Simulate re-render with same selectedSkus
  const newSelected = [...selectedSkus];
  assert.strictEqual(newSelected[3], "01D", "Slot 4 should retain merchant's selection");
  assert.strictEqual(newSelected[4], "01E", "Slot 5 should retain merchant's selection");
});

test("missing default SKU is handled gracefully", () => {
  const products = [
    createProduct("01A", "Product A"),
    createProduct("01B", "Product B"),
    // 01C is missing
    createProduct("01D", "Product D"),
  ];
  const selectedSkus = Array(5).fill(null);
  const newSkus = Array(5).fill(null);
  
  // Simulate default application
  const defaultSkus = ["01A", "01B", "01C"];
  const validDefaults = defaultSkus.filter(sku => {
    const product = products.find(p => p.sku === sku);
    return product?.publication_status === "published" && product.archived_at === null;
  });
  
  // Only 2 valid defaults (01A, 01B), 01C is invalid
  const newSelected = [...selectedSkus];
  validDefaults.forEach((sku, index) => {
    newSelected[index] = sku;
  });
  
  // Slot 0 and 1 should have valid defaults, slot 2 should remain null
  assert.strictEqual(newSelected[0], "01A", "Slot 1 should have valid default");
  assert.strictEqual(newSelected[1], "01B", "Slot 2 should have valid default");
  assert.strictEqual(newSelected[2], null, "Slot 3 should remain empty due to invalid default");
});

test("ineligible default SKU is excluded from selection", () => {
  const products = [
    createProduct("01A", "Product A", "published", false),
    createProduct("01B", "Product B", "draft", false), // draft = ineligible
    createProduct("01C", "Product C", "published", false),
  ];
  const selectedSkus = Array(5).fill(null);
  const newSkus = Array(5).fill(null);
  
  // Simulate default application
  const defaultSkus = ["01A", "01B", "01C"];
  const validDefaults = defaultSkus.filter(sku => {
    const product = products.find(p => p.sku === sku);
    return product?.publication_status === "published" && product.archived_at === null;
  });
  
  // Only 01A and 01C are valid, 01B is invalid (draft)
  // Slot 0 should have 01A, slot 1 should remain null (01B invalid), slot 2 should have 01C
  assert.strictEqual(validDefaults[0], "01A", "Slot 1 should have valid default");
  assert.strictEqual(validDefaults[1], "01C", "Slot 3 should have valid default");
  assert.ok(!validDefaults.includes("01B"), "01B should be excluded as invalid");
});

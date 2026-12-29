import { createSupabaseServerClient } from "@/lib/supabase/server";

export function createFeaturedProductsSelection(items) {
  return JSON.stringify(
    items.map((item, index) => ({
      product_sku: item.sku,
      display_order: index + 1,
    }))
  );
}
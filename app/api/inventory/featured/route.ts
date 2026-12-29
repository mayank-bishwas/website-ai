import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMerchantAuthenticated, isSameOriginRequest } from "@/lib/ask/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function requireMerchantRequest(request: Request): Response | null {
  if (!isSameOriginRequest(request)) return json({ error: "The request origin is not allowed." }, 403);
  if (!isMerchantAuthenticated(request)) {
    return json({ error: "Merchant authentication required." }, 401);
  }
  return null;
}

export async function GET(request: Request): Promise<Response> {
  const denied = requireMerchantRequest(request);
  if (denied) return denied;

  try {
    const supabase = createSupabaseServerClient();
    const { data: featured, error } = await supabase
      .from("featured_products")
      .select("product_sku, display_order")
      .order("display_order", { ascending: true });

    if (error) {
      console.error("[inventory-featured] retrieval_failed", error.message);
      return json({ error: "Featured products could not be loaded." }, 503);
    }

    return json(featured ?? [], 200);
  } catch (error) {
    console.error("[inventory-featured] retrieval_error", error instanceof Error ? error.message : "unknown error");
    return json({ error: "Featured products could not be loaded." }, 503);
  }
}

export async function POST(request: Request): Promise<Response> {
  const denied = requireMerchantRequest(request);
  if (denied) return denied;

  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return json({ error: "Send JSON array of featured products" }, 415);
  }

  try {
    const selection = await request.json();
    if (!Array.isArray(selection)) {
      return json({ error: "Expected an array of featured products" }, 400);
    }

    const supabase = createSupabaseServerClient();
    const { error } = await supabase.rpc("save_featured_products", { selection });

    if (error) {
      console.error("[inventory-featured] save_failed", error.message);
      return json({ error: error.message }, 400);
    }

    return json({ ok: true }, 201);
  } catch (error) {
    console.error("[inventory-featured] save_error", error instanceof Error ? error.message : "unknown error");
    return json({ error: "Featured products could not be saved." }, 400);
  }
}
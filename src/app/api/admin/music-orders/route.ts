
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/Lib/supabase/server";

async function verifyAdmin() {
  const supabase = await createServerClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { authorized: false as const };
  }

  const { data: isAdmin, error: adminError } =
    await supabase.rpc("is_admin");

  if (adminError || isAdmin !== true) {
    return { authorized: false as const };
  }

  return { authorized: true as const };
}

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("Missing Supabase server environment variables.");
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function GET() {
  try {
    const auth = await verifyAdmin();

    if (!auth.authorized) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const supabase = getAdminClient();

    const { data: orders, error } = await supabase
      .from("music_orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    const ordersWithProof = await Promise.all(
      (orders ?? []).map(async (order) => {
        let proofUrl: string | null = null;

        if (order.proof_path) {
          const { data } = await supabase.storage
            .from("payment-proofs")
            .createSignedUrl(order.proof_path, 300);

          proofUrl = data?.signedUrl ?? null;
        }

        return {
          ...order,
          proof_url: proofUrl,
        };
      })
    );

    return NextResponse.json({ orders: ordersWithProof });
  } catch (error) {
    console.error("Music orders GET error:", error);

    return NextResponse.json(
      { error: "Unable to load music orders." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await verifyAdmin();

    if (!auth.authorized) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();

    const orderId = String(body.order_id ?? "");
    const action = String(body.action ?? "");

    if (!orderId || !["approve", "reject"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid request." },
        { status: 400 }
      );
    }

    const supabase = getAdminClient();

    const { data: order, error: findError } = await supabase
      .from("music_orders")
      .select("id, payment_status")
      .eq("id", orderId)
      .maybeSingle();

    if (findError || !order) {
      return NextResponse.json(
        { error: "Music order not found." },
        { status: 404 }
      );
    }

    if (order.payment_status !== "pending_verification") {
      return NextResponse.json(
        { error: "This payment is no longer awaiting verification." },
        { status: 409 }
      );
    }

    const updates =
      action === "approve"
        ? {
            payment_status: "paid",
            paid_at: new Date().toISOString(),
          }
        : {
            payment_status: "rejected",
            paid_at: null,
          };

    const { data: updatedOrder, error: updateError } = await supabase
      .from("music_orders")
      .update(updates)
      .eq("id", orderId)
      .eq("payment_status", "pending_verification")
      .select("id, payment_status, paid_at")
      .maybeSingle();

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 500 }
      );
    }

    if (!updatedOrder) {
      return NextResponse.json(
        { error: "The order was already updated. Please refresh." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      order: updatedOrder,
    });
  } catch (error) {
    console.error("Music orders PATCH error:", error);

    return NextResponse.json(
      { error: "Unable to update music order." },
      { status: 500 }
    );
  }
}

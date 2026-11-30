
import { connection, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/Lib/supabase/server";

async function verifyAdmin() {
  const supabase = await createServerClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return false;
  }

  const { data: isAdmin, error: adminError } =
    await supabase.rpc("is_admin");

  return !adminError && isAdmin === true;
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
  await connection();

  try {
    const authorized = await verifyAdmin();

    if (!authorized) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const supabase = getAdminClient();

    const [digitalResult, musicResult] = await Promise.all([
      supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false }),

      supabase
        .from("music_orders")
        .select("*")
        .order("created_at", { ascending: false }),
    ]);

    if (digitalResult.error) {
      throw new Error(
        "Digital orders: " + digitalResult.error.message
      );
    }

    if (musicResult.error) {
      throw new Error(
        "Music orders: " + musicResult.error.message
      );
    }

    const digitalOrders = (digitalResult.data ?? []).map((order) => ({
      id: String(order.id),
      orderType: "Digital Product",
      customerName: order.customer_name ?? "",
      customerEmail: order.customer_email ?? "",
      itemName: order.product_name ?? "",
      packageName: order.selected_plan ?? "",
      amount: Number(order.amount ?? 0),
      paymentMethod: order.payment_method ?? "",
      paymentStatus: order.status ?? "",
      deliveryStatus:
        order.access_shared === true
          ? "shared"
          : order.status === "paid"
            ? "not_shared"
            : "not_delivered",
      createdAt: order.created_at ?? "",
    }));

    const musicOrders = (musicResult.data ?? []).map((order) => ({
      id: String(order.id),
      orderType: "AI Music",
      customerName: order.customer_name ?? "",
      customerEmail: order.customer_email ?? "",
      itemName: order.song_title ?? "",
      packageName: order.package_name ?? "",
      amount: Number(order.package_price ?? 0),
      paymentMethod: order.payment_method ?? "",
      paymentStatus: order.payment_status ?? "",
      deliveryStatus: order.delivery_status ?? "not_sent",
      createdAt: order.created_at ?? "",
    }));

    const combinedOrders = [
      ...digitalOrders,
      ...musicOrders,
    ].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() -
        new Date(a.createdAt).getTime()
    );

    return NextResponse.json({
      orders: combinedOrders,
      total: combinedOrders.length,
    });
  } catch (error) {
    console.error("Order monitoring GET error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to load order records.",
      },
      { status: 500 }
    );
  }
}

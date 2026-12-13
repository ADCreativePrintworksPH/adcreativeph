
import { connection, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/Lib/supabase/server";

async function verifyAdmin() {
  const supabase = await createServerClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return false;

  const { data: isAdmin, error: adminError } =
    await supabase.rpc("is_admin");

  if (adminError || isAdmin !== true) return false;

  return true;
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

    const [digitalResult, musicResult, releaseResult] =
      await Promise.all([
        supabase
          .from("orders")
          .select("*")
          .order("created_at", { ascending: false }),

        supabase
          .from("music_orders")
          .select("*")
          .order("created_at", { ascending: false }),

        supabase
          .from("music_release_orders")
          .select("*")
          .order("created_at", { ascending: false }),
      ]);

    if (digitalResult.error) {
      return NextResponse.json(
        {
          error:
            "Unable to load Digital Product orders: " +
            digitalResult.error.message,
        },
        { status: 500 }
      );
    }

    if (musicResult.error) {
      return NextResponse.json(
        {
          error:
            "Unable to load AI Music orders: " +
            musicResult.error.message,
        },
        { status: 500 }
      );
    }

    if (releaseResult.error) {
      return NextResponse.json(
        {
          error:
            "Unable to load Music Release Only orders: " +
            releaseResult.error.message,
        },
        { status: 500 }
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
      paymentMethod: String(order.payment_method ?? ""),
      paymentStatus: String(order.status ?? "unknown").toLowerCase(),
      deliveryStatus: order.access_shared ? "shared" : "not_shared",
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
      paymentMethod: String(order.payment_method ?? ""),
      paymentStatus: String(order.payment_status ?? "unknown").toLowerCase(),
      deliveryStatus: String(order.delivery_status ?? "not_sent").toLowerCase(),
      createdAt: order.created_at ?? "",
    }));

    const releaseOrders = (releaseResult.data ?? []).map((order) => ({
      id: String(order.id),
      orderType: "Music Release Only",
      customerName: order.customer_name ?? "",
      customerEmail: order.customer_email ?? "",
      releaseEmail: order.release_email ?? "",
      itemName: `${Number(order.song_count ?? 0)} Song Release`,
      packageName: order.package_name ?? "",
      amount: Number(order.package_price ?? 0),
      paymentMethod: String(order.payment_method ?? ""),
      paymentStatus: String(order.payment_status ?? "unknown").toLowerCase(),
      deliveryStatus: String(order.delivery_status ?? "pending").toLowerCase(),
      orderStatus: String(order.status ?? "pending").toLowerCase(),
      artistIdentity: order.artist_identity ?? "Pending Assignment",
      createdAt: order.created_at ?? "",
    }));

    const orders = [
      ...digitalOrders,
      ...musicOrders,
      ...releaseOrders,
    ].sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime() || 0;
      const dateB = new Date(b.createdAt).getTime() || 0;
      return dateB - dateA;
    });

    return NextResponse.json(
      { orders },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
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

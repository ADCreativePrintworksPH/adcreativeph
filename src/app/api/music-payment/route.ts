
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "payment-proofs";
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const allowedMethods = ["gcash", "maya"];

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Server configuration is incomplete.");
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function GET(request: NextRequest) {
  try {
    const orderId = clean(
      request.nextUrl.searchParams.get("order_id")
    );

    const email = clean(
      request.nextUrl.searchParams.get("email")
    ).toLowerCase();

    if (!orderId || !validEmail(email)) {
      return NextResponse.json(
        { success: false, error: "Invalid order information." },
        { status: 400 }
      );
    }

    const supabase = getSupabase();

    const { data: order, error: orderError } = await supabase
      .from("music_orders")
      .select(
        "id, customer_name, customer_email, package_name, package_price, payment_status"
      )
      .eq("id", orderId)
      .eq("customer_email", email)
      .maybeSingle();

    if (orderError) {
      console.error("Music payment order error:", orderError);
      return NextResponse.json(
        { success: false, error: "Unable to load your order." },
        { status: 500 }
      );
    }

    if (!order) {
      return NextResponse.json(
        { success: false, error: "Order not found. Please check your details." },
        { status: 404 }
      );
    }

    const { data: payments, error: paymentError } = await supabase
      .from("payment_settings")
      .select(
        "payment_method, account_name, account_number, instructions, qr_code_url, is_active"
      )
      .eq("is_active", true)
      .in("payment_method", allowedMethods);

    if (paymentError) {
      console.error("Music payment settings error:", paymentError);
      return NextResponse.json(
        { success: false, error: "Unable to load payment settings." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      order,
      payments: payments || [],
    });
  } catch (error) {
    console.error("Music payment GET error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load payment information." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    let body: Record<string, unknown>;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid request." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: "Invalid request." },
        { status: 400 }
      );
    }

    const orderId = clean(body.order_id);
    const email = clean(body.email).toLowerCase();
    const method = clean(body.payment_method).toLowerCase();
    const reference = clean(body.payment_reference);
    const proofPath = clean(body.proof_path);

    if (
      !orderId ||
      !validEmail(email) ||
      !allowedMethods.includes(method) ||
      !reference ||
      reference.length > 150 ||
      !proofPath
    ) {
      return NextResponse.json(
        { success: false, error: "Please complete all payment details." },
        { status: 400 }
      );
    }

    // Only accept receipts stored inside this order's folder.
    const prefix = `music-orders/${orderId}/`;

    if (
      !proofPath.startsWith(prefix) ||
      proofPath.includes("..") ||
      proofPath.length > 500
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid payment receipt path." },
        { status: 400 }
      );
    }

    const fileName = proofPath.slice(prefix.length);

    if (
      !fileName ||
      fileName.includes("/") ||
      !/\.(jpg|jpeg|png|webp)$/i.test(fileName)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid payment receipt file." },
        { status: 400 }
      );
    }

    const supabase = getSupabase();

    const { data: order, error: orderError } = await supabase
      .from("music_orders")
      .select("id, customer_email, payment_status")
      .eq("id", orderId)
      .eq("customer_email", email)
      .maybeSingle();

    if (orderError) {
      console.error("Music payment lookup error:", orderError);
      return NextResponse.json(
        { success: false, error: "Unable to verify your order." },
        { status: 500 }
      );
    }

    if (!order) {
      return NextResponse.json(
        { success: false, error: "Order not found." },
        { status: 404 }
      );
    }

    if (order.payment_status !== "unpaid") {
      return NextResponse.json(
        {
          success: false,
          error: "This order has already submitted payment or has been processed.",
        },
        { status: 409 }
      );
    }

    const { data: paymentSetting, error: settingError } = await supabase
      .from("payment_settings")
      .select("payment_method")
      .eq("payment_method", method)
      .eq("is_active", true)
      .maybeSingle();

    if (settingError || !paymentSetting) {
      return NextResponse.json(
        { success: false, error: "This payment method is not available." },
        { status: 400 }
      );
    }

    // Confirm that the uploaded receipt exists in the private bucket.
    const folder = `music-orders/${orderId}`;

    const { data: files, error: storageError } = await supabase.storage
      .from(BUCKET)
      .list(folder, {
        limit: 100,
        search: fileName,
      });

    if (storageError) {
      console.error("Music payment storage error:", storageError);
      return NextResponse.json(
        { success: false, error: "Unable to verify the uploaded receipt." },
        { status: 500 }
      );
    }

    const uploadedFile = (files || []).find(
      (file) => file.name === fileName
    );

    if (!uploadedFile) {
      return NextResponse.json(
        { success: false, error: "Payment screenshot was not found." },
        { status: 400 }
      );
    }

    const { data: updatedOrder, error: updateError } = await supabase
      .from("music_orders")
      .update({
        payment_method: method,
        payment_reference: reference,
        proof_path: proofPath,
        payment_status: "pending_verification",
      })
      .eq("id", orderId)
      .eq("customer_email", email)
      .eq("payment_status", "unpaid")
      .select("id")
      .maybeSingle();

    if (updateError || !updatedOrder) {
      console.error("Music payment update error:", updateError);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to submit payment proof. Please try again.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      payment_status: "pending_verification",
      message: "Payment proof submitted. Waiting for admin verification.",
    });
  } catch (error) {
    console.error("Music payment POST error:", error);

    return NextResponse.json(
      { success: false, error: "An unexpected payment error occurred." },
      { status: 500 }
    );
  }
}

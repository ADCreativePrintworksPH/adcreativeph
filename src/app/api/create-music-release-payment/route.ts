
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/Lib/supabase/server";


const BUCKET = "payment-proofs";
const MAX_FILE_SIZE = 5 * 1024 * 1024;

function jsonError(message: string, status = 400) {
  return NextResponse.json(
    { success: false, error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

export async function POST(request: NextRequest) {
  try {
    const contentLength = Number(
      request.headers.get("content-length") || 0
    );

    if (contentLength > 20 * 1024) {
      return jsonError("Request is too large.", 413);
    }

    const contentType = request.headers.get("content-type") || "";

    if (!contentType.includes("application/json")) {
      return jsonError("Invalid request format.", 415);
    }

    const body = await request.json();

    const orderId = body.order_id;
    const paymentMethod = body.payment_method;
    const paymentReference = body.payment_reference?.trim();
    const proofPath = body.proof_path;

    if (
      typeof orderId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)
    ) {
      return jsonError("Invalid order reference.");
    }

    if (
      typeof paymentMethod !== "string" ||
      !["GCash", "Maya"].includes(paymentMethod)
    ) {
      return jsonError("Invalid payment method.");
    }

    if (
      typeof paymentReference !== "string" ||
      paymentReference.length < 3 ||
      paymentReference.length > 100
    ) {
      return jsonError("Invalid payment reference.");
    }

    if (
      typeof proofPath !== "string" ||
      proofPath.length > 500 ||
      !proofPath.startsWith(
        `music-release-orders/${orderId}/`
      ) ||
      !/\.(jpg|jpeg|png|webp)$/i.test(proofPath)
    ) {
      return jsonError("Invalid payment proof file.");
    }

    // VERIFY CUSTOMER SESSION
    const authClient = await createServerClient();
    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (
      authError ||
      !user?.email ||
      !user.email_confirmed_at
    ) {
      return jsonError("Please log in using your verified account.", 401);
    }

    const supabase = getAdminClient();

    // VERIFY ORDER OWNERSHIP
    const { data: order, error: orderError } = await supabase
      .from("music_release_orders")
      .select("id, user_id, payment_status, status")
      .eq("id", orderId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (orderError) {
      console.error("Music Release payment order error:", orderError);
      return jsonError("Unable to verify order.", 500);
    }

    if (!order) {
      return jsonError("Order not found or access denied.", 404);
    }

    if (
      order.payment_status === "paid" ||
      order.payment_status === "pending_verification"
    ) {
      return jsonError("Payment proof has already been submitted.");
    }

    if (order.status === "rejected") {
      return jsonError("This order is no longer available.", 403);
    }

    // VERIFY UPLOADED PAYMENT PROOF
    const folder = `music-release-orders/${orderId}`;

    const { data: files, error: listError } = await supabase.storage
      .from(BUCKET)
      .list(folder, { limit: 100 });

    if (listError) {
      console.error("Music Release proof lookup error:", listError);
      return jsonError("Unable to verify payment proof.", 500);
    }

    const fileName = proofPath.split("/").pop();

    const uploadedFile = files?.find(
      (file) => file.name === fileName
    );

    if (!uploadedFile) {
      return jsonError("Payment proof file was not found.", 404);
    }

    const actualSize = Number(uploadedFile.metadata?.size);

    if (
      !Number.isFinite(actualSize) ||
      actualSize <= 0 ||
      actualSize > MAX_FILE_SIZE
    ) {
      await supabase.storage.from(BUCKET).remove([proofPath]);
      return jsonError("Invalid payment proof file size.");
    }

    // SAVE PAYMENT DETAILS
    const { error: updateError } = await supabase
      .from("music_release_orders")
      .update({
        payment_method: paymentMethod,
        payment_reference: paymentReference,
        proof_path: proofPath,
        payment_status: "pending_verification",
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId)
      .eq("user_id", user.id)
      .eq("payment_status", order.payment_status);

    if (updateError) {
      console.error("Music Release payment update error:", updateError);
      return jsonError("Unable to submit payment proof.", 500);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Payment proof submitted for verification.",
        order_id: orderId,
        payment_status: "pending_verification",
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    console.error("Music Release payment API error:", error);

    return jsonError("An unexpected error occurred.", 500);
  }
}

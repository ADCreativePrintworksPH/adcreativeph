
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";

const BUCKET = "payment-proofs";
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_REQUEST_SIZE = 6 * 1024 * 1024;

const allowedMethods = ["gcash", "maya"];

const NO_STORE = {
  "Cache-Control": "no-store, max-age=0",
};

function json(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: NO_STORE,
  });
}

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
  return (
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

function detectImageType(bytes: Buffer) {
  // JPEG
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return {
      extension: "jpg",
      contentType: "image/jpeg",
    };
  }

  // PNG
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(
      Buffer.from([
        0x89, 0x50, 0x4e, 0x47,
        0x0d, 0x0a, 0x1a, 0x0a,
      ])
    )
  ) {
    return {
      extension: "png",
      contentType: "image/png",
    };
  }

  // WEBP
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return {
      extension: "webp",
      contentType: "image/webp",
    };
  }

  return null;
}

async function readRequestBodyWithLimit(
  request: NextRequest,
  maxBytes: number
): Promise<Buffer | null> {
  if (!request.body) {
    return Buffer.alloc(0);
  }

  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      totalBytes += value.byteLength;

      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }

      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, totalBytes);
}

export async function GET(request: NextRequest) {
  try {
    const orderId = clean(
      request.nextUrl.searchParams.get("order_id")
    );

    const email = clean(
      request.nextUrl.searchParams.get("email")
    ).toLowerCase();

    if (!validUuid(orderId) || !validEmail(email)) {
      return json(
        {
          success: false,
          error: "Invalid order information.",
        },
        400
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

      return json(
        {
          success: false,
          error: "Unable to load your order.",
        },
        500
      );
    }

    if (!order) {
      return json(
        {
          success: false,
          error: "Order not found. Please check your details.",
        },
        404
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

      return json(
        {
          success: false,
          error: "Unable to load payment settings.",
        },
        500
      );
    }

    return json({
      success: true,
      order,
      payments: payments || [],
    });
  } catch (error) {
    console.error("Music payment GET error:", error);

    return json(
      {
        success: false,
        error: "Unable to load payment information.",
      },
      500
    );
  }
}

export async function POST(request: NextRequest) {
  let uploadedPath: string | null = null;
  let supabase: ReturnType<typeof getSupabase> | null = null;

  try {
    // Reject oversized requests before parsing multipart data.
    const contentLength = Number(
      request.headers.get("content-length")
    );

    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_REQUEST_SIZE
    ) {
      return json(
        {
          success: false,
          error: "Request is too large. Maximum upload size is 5MB.",
        },
        413
      );
    }

    // Enforce the actual request body size as well.
    const requestBytes = await readRequestBodyWithLimit(
      request,
      MAX_REQUEST_SIZE
    );

    if (!requestBytes) {
      return json(
        {
          success: false,
          error: "Request is too large. Maximum upload size is 5MB.",
        },
        413
      );
    }

    // Reconstruct the request for multipart parsing.
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    headers.delete("transfer-encoding");
    headers.delete("host");

    const formRequest = new Request(request.url, {
      method: "POST",
      headers,
      body: new Uint8Array(requestBytes),
    });

    let formData: FormData;

    try {
      formData = await formRequest.formData();
    } catch {
      return json(
        {
          success: false,
          error: "Invalid payment upload request.",
        },
        400
      );
    }

    const orderId = clean(formData.get("order_id"));
    const email = clean(formData.get("email")).toLowerCase();
    const method = clean(
      formData.get("payment_method")
    ).toLowerCase();
    const reference = clean(
      formData.get("payment_reference")
    );

    const proof = formData.get("proof");

    if (
      !validUuid(orderId) ||
      !validEmail(email) ||
      !allowedMethods.includes(method) ||
      !reference ||
      reference.length > 150 ||
      !(proof instanceof File)
    ) {
      return json(
        {
          success: false,
          error: "Please complete all payment details.",
        },
        400
      );
    }

    if (proof.size <= 0 || proof.size > MAX_FILE_SIZE) {
      return json(
        {
          success: false,
          error: "Payment screenshot must be between 1 byte and 5MB.",
        },
        400
      );
    }

    const proofBytes = Buffer.from(
      await proof.arrayBuffer()
    );

    const detectedImage = detectImageType(proofBytes);

    if (!detectedImage) {
      return json(
        {
          success: false,
          error: "Only valid JPEG, PNG, or WEBP images are accepted.",
        },
        400
      );
    }

    supabase = getSupabase();

    // Verify that the order belongs to the supplied email.
    const { data: order, error: orderError } = await supabase
      .from("music_orders")
      .select("id, customer_email, payment_status")
      .eq("id", orderId)
      .eq("customer_email", email)
      .maybeSingle();

    if (orderError) {
      console.error("Music payment lookup error:", orderError);

      return json(
        {
          success: false,
          error: "Unable to verify your order.",
        },
        500
      );
    }

    if (!order) {
      return json(
        {
          success: false,
          error: "Order not found.",
        },
        404
      );
    }

    if (order.payment_status !== "unpaid") {
      return json(
        {
          success: false,
          error: "This order has already submitted payment or has been processed.",
        },
        409
      );
    }

    // Confirm that the selected payment method is active.
    const { data: paymentSetting, error: settingError } =
      await supabase
        .from("payment_settings")
        .select("payment_method")
        .eq("payment_method", method)
        .eq("is_active", true)
        .maybeSingle();

    if (settingError) {
      console.error(
        "Music payment setting error:",
        settingError
      );

      return json(
        {
          success: false,
          error: "Unable to verify the payment method.",
        },
        500
      );
    }

    if (!paymentSetting) {
      return json(
        {
          success: false,
          error: "This payment method is not available.",
        },
        400
      );
    }

    // Generate the storage path on the server.
    const proofPath =
      `music-orders/${orderId}/${randomUUID()}.${detectedImage.extension}`;

    // Upload using the server-side service role.
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(proofPath, proofBytes, {
        contentType: detectedImage.contentType,
        upsert: false,
      });

    if (uploadError) {
      console.error(
        "Music payment upload error:",
        uploadError
      );

      return json(
        {
          success: false,
          error: "Unable to upload your payment screenshot.",
        },
        500
      );
    }

    uploadedPath = proofPath;

    // Only one unpaid submission can win this conditional update.
    const { data: updatedOrder, error: updateError } =
      await supabase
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
      console.error(
        "Music payment update error:",
        updateError
      );

      // Remove the uploaded file if the order update failed.
      const { error: cleanupError } = await supabase.storage
        .from(BUCKET)
        .remove([proofPath]);

      if (cleanupError) {
        console.error(
          "Music payment cleanup error:",
          cleanupError
        );
      }

      uploadedPath = null;

      return json(
        {
          success: false,
          error: "Unable to submit payment proof. Please try again.",
        },
        updateError ? 500 : 409
      );
    }

    uploadedPath = null;

    return json({
      success: true,
      payment_status: "pending_verification",
      message: "Payment proof submitted. Waiting for admin verification.",
    });
  } catch (error) {
    console.error("Music payment POST error:", error);

    // Best-effort cleanup if an error occurs after upload.
    if (uploadedPath && supabase) {
      const { error: cleanupError } = await supabase.storage
        .from(BUCKET)
        .remove([uploadedPath]);

      if (cleanupError) {
        console.error(
          "Music payment cleanup error:",
          cleanupError
        );
      }
    }

    return json(
      {
        success: false,
        error: "An unexpected payment error occurred.",
      },
      500
    );
  }
}

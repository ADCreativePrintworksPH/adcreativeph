
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createHash, timingSafeEqual } from "crypto";

const MONTHLY_PRICE = 100;
const LIFETIME_PRICE = 1500;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const allowedMethods = ["gcash", "maya"] as const;
const allowedPlans = ["monthly", "lifetime"] as const;

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function hashValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function safeCompare(a: string, b: string) {
  if (!/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) {
    return false;
  }

  const first = Buffer.from(a, "hex");
  const second = Buffer.from(b, "hex");

  return first.length === second.length && timingSafeEqual(first, second);
}

async function detectImageType(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export async function POST(request: NextRequest) {
  let uploadedPath: string | null = null;
  let insertedPaymentId: string | null = null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    const contentLength = Number(
      request.headers.get("content-length") || 0
    );

    if (contentLength > 6 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Masyadong malaki ang request. Maximum ay 6MB." },
        { status: 413 }
      );
    }

    if (!supabaseUrl || !serviceRoleKey) {
      console.error("Missing Supabase server environment variables.");

      return NextResponse.json(
        { error: "Server configuration error." },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const formData = await request.formData();

    const promotionId = String(
      formData.get("promotion_id") || ""
    ).trim();

    const email = String(
      formData.get("customer_email") || ""
    ).trim().toLowerCase();

    const paymentPlan = String(
      formData.get("payment_plan") || ""
    ).trim();

    const paymentMethod = String(
      formData.get("payment_method") || ""
    ).trim().toLowerCase();

    const paymentReference = String(
      formData.get("payment_reference") || ""
    ).trim();

    const verificationToken = String(
      formData.get("verification_token") || ""
    ).trim();

    const proofFile = formData.get("proof_file");

    if (!isValidUuid(promotionId)) {
      return NextResponse.json(
        { error: "Invalid promotion ID." },
        { status: 400 }
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Maglagay ng valid email address." },
        { status: 400 }
      );
    }

    if (!/^[a-f0-9]{64}$/i.test(verificationToken)) {
      return NextResponse.json(
        { error: "Kailangan munang i-verify ang email gamit ang OTP." },
        { status: 403 }
      );
    }

    if (
      !allowedPlans.includes(
        paymentPlan as (typeof allowedPlans)[number]
      )
    ) {
      return NextResponse.json(
        { error: "Invalid payment plan." },
        { status: 400 }
      );
    }

    if (
      !allowedMethods.includes(
        paymentMethod as (typeof allowedMethods)[number]
      )
    ) {
      return NextResponse.json(
        { error: "Invalid payment method." },
        { status: 400 }
      );
    }

    if (
      paymentReference.length < 4 ||
      paymentReference.length > 100
    ) {
      return NextResponse.json(
        { error: "Invalid payment reference number." },
        { status: 400 }
      );
    }

    if (
      !(proofFile instanceof File) ||
      proofFile.size === 0 ||
      proofFile.size > MAX_FILE_SIZE
    ) {
      return NextResponse.json(
        { error: "Mag-upload ng valid image proof na hanggang 5MB." },
        { status: 400 }
      );
    }

    const detectedType = await detectImageType(proofFile);

    if (!detectedType) {
      return NextResponse.json(
        { error: "JPG, PNG, o WEBP images lamang ang tinatanggap." },
        { status: 400 }
      );
    }

    // Verify active payment method.
    const { data: paymentSetting, error: settingError } =
      await supabase
        .from("payment_settings")
        .select("payment_method, is_active")
        .eq("payment_method", paymentMethod)
        .maybeSingle();

    if (settingError) throw settingError;

    if (!paymentSetting || paymentSetting.is_active !== true) {
      return NextResponse.json(
        { error: "Hindi available ang napiling payment method." },
        { status: 400 }
      );
    }

    // Find approved promotion.
    const { data: promotion, error: promotionError } =
      await supabase
        .from("promoted_businesses")
        .select(
          "id, promotion_request_id, payment_plan, payment_status"
        )
        .eq("id", promotionId)
        .maybeSingle();

    if (promotionError) throw promotionError;

    if (!promotion || !promotion.promotion_request_id) {
      return NextResponse.json(
        { error: "Approved business promotion not found." },
        { status: 404 }
      );
    }

    // Verify original application.
    const { data: application, error: applicationError } =
      await supabase
        .from("promotion_requests")
        .select("id, email, status")
        .eq("id", promotion.promotion_request_id)
        .maybeSingle();

    if (applicationError) throw applicationError;

    if (!application || application.status !== "approved") {
      return NextResponse.json(
        { error: "Hindi pa approved ang promotion application." },
        { status: 403 }
      );
    }

    if (
      !application.email ||
      application.email.trim().toLowerCase() !== email
    ) {
      return NextResponse.json(
        { error: "Hindi tugma ang email sa approved application." },
        { status: 403 }
      );
    }

    // Lifetime promotion cannot be purchased again.
    if (
      promotion.payment_plan === "lifetime" &&
      promotion.payment_status === "paid"
    ) {
      return NextResponse.json(
        { error: "Lifetime promotion na ang business na ito." },
        { status: 409 }
      );
    }

    // Prevent duplicate pending payments.
    const { data: pendingPayment, error: pendingError } =
      await supabase
        .from("promotion_payments")
        .select("id")
        .eq("promotion_id", promotionId)
        .eq("status", "pending")
        .maybeSingle();

    if (pendingError) throw pendingError;

    if (pendingPayment) {
      return NextResponse.json(
        {
          error:
            "May pending payment submission na ang business na ito. Hintayin muna ang admin review.",
        },
        { status: 409 }
      );
    }

    // Validate OTP verification session.
    const tokenHash = hashValue(verificationToken);
    const now = new Date().toISOString();

    const { data: verification, error: verificationError } =
      await supabase
        .from("promotion_payment_verifications")
        .select(
          "promotion_id, email, verification_token_hash, verified_at, expires_at, consumed_at"
        )
        .eq("promotion_id", promotionId)
        .eq("email", email)
        .maybeSingle();

    if (verificationError) throw verificationError;

    if (
      !verification ||
      !verification.verified_at ||
      verification.consumed_at ||
      !verification.verification_token_hash ||
      new Date(verification.expires_at).getTime() <= Date.now() ||
      !safeCompare(tokenHash, verification.verification_token_hash)
    ) {
      return NextResponse.json(
        {
          error:
            "Expired o invalid na ang OTP verification. Mag-verify ulit ng email.",
        },
        { status: 403 }
      );
    }

    // Determine server-side amount.
    const amount =
      paymentPlan === "monthly"
        ? MONTHLY_PRICE
        : LIFETIME_PRICE;

    const extension =
      detectedType === "image/jpeg"
        ? "jpg"
        : detectedType === "image/png"
          ? "png"
          : "webp";

    const filePath =
      `promotion-payments/${promotionId}/${crypto.randomUUID()}.${extension}`;

    // Upload proof privately.
    const { error: uploadError } = await supabase.storage
      .from("payment-proofs")
      .upload(filePath, proofFile, {
        contentType: detectedType,
        upsert: false,
      });

    if (uploadError) throw uploadError;

    uploadedPath = filePath;

    // Save payment record.
    const { data: payment, error: insertError } = await supabase
      .from("promotion_payments")
      .insert({
        promotion_id: promotionId,
        payment_plan: paymentPlan,
        amount,
        payment_method: paymentMethod,
        payment_reference: paymentReference,
        payment_proof_url: filePath,
        status: "pending",
      })
      .select("id, status, amount, payment_plan")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        const { error: cleanupError } = await supabase.storage
          .from("payment-proofs")
          .remove([filePath]);

        if (cleanupError) {
          console.error("Duplicate proof cleanup error:", cleanupError);
        } else {
          uploadedPath = null;
        }

        return NextResponse.json(
          {
            error:
              "May pending payment submission na ang business na ito. Hintayin muna ang admin review.",
          },
          { status: 409 }
        );
      }

      throw insertError;
    }

    insertedPaymentId = payment.id;

    // Consume OTP only after successful payment insertion.
    // Conditional update prevents reuse of the same token.
    const { data: consumed, error: consumeError } = await supabase
      .from("promotion_payment_verifications")
      .update({
        consumed_at: new Date().toISOString(),
      })
      .eq("promotion_id", promotionId)
      .eq("email", email)
      .eq("verification_token_hash", tokenHash)
      .is("consumed_at", null)
      .not("verified_at", "is", null)
      .gt("expires_at", new Date().toISOString())
      .select("promotion_id")
      .maybeSingle();

    if (consumeError) throw consumeError;

    if (!consumed) {
      // Roll back payment and proof if token could not be consumed.
      const { error: deletePaymentError } = await supabase
        .from("promotion_payments")
        .delete()
        .eq("id", payment.id);

      if (deletePaymentError) {
        console.error("Payment rollback error:", deletePaymentError);
        throw deletePaymentError;
      }

      insertedPaymentId = null;

      const { error: deleteProofError } = await supabase.storage
        .from("payment-proofs")
        .remove([filePath]);

      if (deleteProofError) {
        console.error("Proof rollback error:", deleteProofError);
        throw deleteProofError;
      }

      uploadedPath = null;

      return NextResponse.json(
        {
          error:
            "Nag-expire o nagamit na ang verification session. Mag-verify ulit ng OTP.",
        },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Matagumpay na naisumite ang payment proof.",
        payment,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create promotion payment error:", error);

    // Roll back inserted payment if needed.
    if (insertedPaymentId && supabaseUrl && serviceRoleKey) {
      const cleanupClient = createClient(
        supabaseUrl,
        serviceRoleKey,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        }
      );

      const { error: paymentCleanupError } = await cleanupClient
        .from("promotion_payments")
        .delete()
        .eq("id", insertedPaymentId);

      if (paymentCleanupError) {
        console.error("Payment cleanup error:", paymentCleanupError);
      }
    }

    // Remove uploaded proof if submission failed.
    if (uploadedPath && supabaseUrl && serviceRoleKey) {
      const cleanupClient = createClient(
        supabaseUrl,
        serviceRoleKey,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        }
      );

      const { error: cleanupError } = await cleanupClient.storage
        .from("payment-proofs")
        .remove([uploadedPath]);

      if (cleanupError) {
        console.error("Payment proof cleanup error:", cleanupError);
      }
    }

    return NextResponse.json(
      { error: "Hindi naisumite ang payment. Pakisubukan muli." },
      { status: 500 }
    );
  }
}

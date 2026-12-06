
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes, timingSafeEqual } from "crypto";

const MAX_ATTEMPTS = 5;
const SESSION_MINUTES = 15;

function hashValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function safeCompare(a: string, b: string) {
  const first = Buffer.from(a, "hex");
  const second = Buffer.from(b, "hex");

  return (
    first.length === second.length &&
    timingSafeEqual(first, second)
  );
}

function isValidUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const promotionId = String(body.promotion_id || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const otp = String(body.otp || "").trim();

    if (!isValidUuid(promotionId) || !isValidEmail(email)) {
      return NextResponse.json(
        { error: "Invalid promotion ID or email." },
        { status: 400 }
      );
    }

    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { error: "Maglagay ng valid 6-digit OTP." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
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

    // Confirm that this is still the registered email.
    const { data: promotion, error: promotionError } = await supabase
      .from("promoted_businesses")
      .select("id, promotion_request_id")
      .eq("id", promotionId)
      .maybeSingle();

    if (promotionError) throw promotionError;

    if (!promotion?.promotion_request_id) {
      return NextResponse.json(
        { error: "Approved promotion not found." },
        { status: 404 }
      );
    }

    const { data: application, error: applicationError } = await supabase
      .from("promotion_requests")
      .select("email, status")
      .eq("id", promotion.promotion_request_id)
      .maybeSingle();

    if (applicationError) throw applicationError;

    if (
      !application ||
      application.status !== "approved" ||
      !application.email ||
      application.email.trim().toLowerCase() !== email
    ) {
      return NextResponse.json(
        { error: "Hindi tugma ang registered email." },
        { status: 403 }
      );
    }

    const { data: verification, error: verificationError } =
      await supabase
        .from("promotion_payment_verifications")
        .select("otp_hash, expires_at, attempts, verified_at, verification_token_hash, consumed_at")
        .eq("promotion_id", promotionId)
        .eq("email", email)
        .maybeSingle();

    if (verificationError) throw verificationError;

    if (!verification) {
      return NextResponse.json(
        { error: "Walang active OTP. Humingi muna ng bagong OTP." },
        { status: 404 }
      );
    }

    if (verification.verified_at && verification.verification_token_hash) {
      return NextResponse.json(
        { error: "Na-verify na ang email na ito. I-refresh ang payment page." },
        { status: 409 }
      );
    }

    if (verification.consumed_at) {
      return NextResponse.json(
        { error: "Nagamit na ang verification session. Humingi ng bagong OTP." },
        { status: 409 }
      );
    }

    if (verification.attempts >= MAX_ATTEMPTS) {
      return NextResponse.json(
        { error: "Naabot na ang maximum attempts. Humingi ng bagong OTP." },
        { status: 429 }
      );
    }

    if (new Date(verification.expires_at).getTime() <= Date.now()) {
      return NextResponse.json(
        { error: "Expired na ang OTP. Humingi ng bagong OTP." },
        { status: 410 }
      );
    }

    const submittedHash = hashValue(`${promotionId}:${email}:${otp}`);

    if (!safeCompare(submittedHash, verification.otp_hash)) {
      const nextAttempts = verification.attempts + 1;

      const { error: updateError } = await supabase
        .from("promotion_payment_verifications")
        .update({ attempts: nextAttempts })
        .eq("promotion_id", promotionId)
        .eq("email", email);

      if (updateError) throw updateError;

      return NextResponse.json(
        {
          error:
            nextAttempts >= MAX_ATTEMPTS
              ? "Mali ang OTP. Naabot mo na ang maximum attempts. Humingi ng bagong OTP."
              : `Mali ang OTP. May ${MAX_ATTEMPTS - nextAttempts} attempts ka pa.`,
        },
        { status: 400 }
      );
    }

    const verificationToken = randomBytes(32).toString("hex");
    const tokenHash = hashValue(verificationToken);
    const sessionExpiresAt = new Date(
      Date.now() + SESSION_MINUTES * 60 * 1000
    ).toISOString();

    const { data: updated, error: updateError } = await supabase
      .from("promotion_payment_verifications")
      .update({
        verified_at: new Date().toISOString(),
        verification_token_hash: tokenHash,
        expires_at: sessionExpiresAt,
        otp_hash: "",
      })
      .eq("promotion_id", promotionId)
      .eq("email", email)
      .is("verified_at", null)
      .select("promotion_id")
      .maybeSingle();

    if (updateError) throw updateError;

    if (!updated) {
      return NextResponse.json(
        { error: "Hindi na valid ang OTP. Humingi ng bagong code." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Email successfully verified.",
      verification_token: verificationToken,
      expires_in_minutes: SESSION_MINUTES,
    });
  } catch (error) {
    console.error("Verify promotion OTP error:", error);

    return NextResponse.json(
      { error: "Hindi ma-verify ang OTP. Pakisubukan muli." },
      { status: 500 }
    );
  }
}

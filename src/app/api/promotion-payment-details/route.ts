
import { connection, NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createHash, timingSafeEqual } from "crypto";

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

export async function GET(request: NextRequest) {
  await connection();

  try {
    const promotionId = request.nextUrl.searchParams.get("promotion_id");
    const email = request.nextUrl.searchParams.get("email")?.trim().toLowerCase();
    const verificationToken = request.nextUrl.searchParams.get("verification_token");

    if (!promotionId || !email || !verificationToken) {
      return NextResponse.json(
        { error: "Promotion ID, email, at verified session ay required." },
        { status: 400 }
      );
    }

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (
      !uuidPattern.test(promotionId) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !/^[a-f0-9]{64}$/i.test(verificationToken)
    ) {
      return NextResponse.json(
        { error: "Invalid payment details." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Missing Supabase server environment variables.");
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Verify the OTP session before revealing payment information.
    const { data: verification, error: verificationError } = await supabase
      .from("promotion_payment_verifications")
      .select("verification_token_hash, verified_at, expires_at, consumed_at")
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
      !safeCompare(
        hashValue(verificationToken),
        verification.verification_token_hash
      )
    ) {
      return NextResponse.json(
        { error: "Hindi valid o expired ang verification session. Mag-verify ulit ng OTP." },
        { status: 403 }
      );
    }

    const { data: promotion, error: promotionError } = await supabase
      .from("promoted_businesses")
      .select(
        "id, business_name, title, package_name, payment_plan, payment_status, promotion_request_id"
      )
      .eq("id", promotionId)
      .maybeSingle();

    if (promotionError) throw promotionError;

    if (!promotion || !promotion.promotion_request_id) {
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
        { error: "Hindi ma-verify ang approved application." },
        { status: 403 }
      );
    }

    if (
      promotion.payment_plan === "lifetime" &&
      promotion.payment_status === "paid"
    ) {
      return NextResponse.json(
        { error: "Lifetime promotion na ang business na ito." },
        { status: 409 }
      );
    }

    const { data: paymentSettings, error: settingsError } = await supabase
      .from("payment_settings")
      .select(
        "payment_method, account_name, account_number, instructions, is_active, qr_code_url"
      )
      .in("payment_method", ["gcash", "maya"])
      .eq("is_active", true);

    if (settingsError) throw settingsError;

    return NextResponse.json({
      promotion: {
        id: promotion.id,
        business_name: promotion.business_name,
        title: promotion.title,
        package_name: promotion.package_name,
        payment_plan: promotion.payment_plan,
        payment_status: promotion.payment_status,
      },
      payment_settings: paymentSettings || [],
      prices: {
        monthly: 100,
        lifetime: 1500,
      },
    });
  } catch (error) {
    console.error("Promotion payment details error:", error);

    return NextResponse.json(
      { error: "Hindi makuha ang payment details. Pakisubukan muli." },
      { status: 500 }
    );
  }
}

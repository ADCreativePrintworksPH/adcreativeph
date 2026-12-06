

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { createHash, randomInt } from "crypto";

const OTP_EXPIRY_MINUTES = 5;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;

function hashValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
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

    if (!isValidUuid(promotionId) || !isValidEmail(email)) {
      return NextResponse.json(
        { error: "Invalid promotion ID or email." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const gmailUser = process.env.GMAIL_USER;
    const gmailPassword = process.env.GMAIL_APP_PASSWORD;

    if (!supabaseUrl || !serviceRoleKey || !gmailUser || !gmailPassword) {
      console.error("Missing OTP server configuration.");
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

    const { data: promotion, error: promotionError } = await supabase
      .from("promoted_businesses")
      .select("id, promotion_request_id")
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
      .select("id, email, status")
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
        { error: "Hindi tugma ang email sa approved application." },
        { status: 403 }
      );
    }

    const { data: existing, error: existingError } = await supabase
      .from("promotion_payment_verifications")
      .select("id, last_sent_at, attempts, verified_at, verification_token_hash, expires_at")
      .eq("promotion_id", promotionId)
      .eq("email", email)
      .maybeSingle();

    if (existingError) throw existingError;

    if (existing?.verified_at && existing?.verification_token_hash) {
      return NextResponse.json(
        { error: "May verified session ka na. I-refresh ang payment page." },
        { status: 409 }
      );
    }

    if (existing) {
      const lastSent = new Date(existing.last_sent_at).getTime();
      const elapsedSeconds = (Date.now() - lastSent) / 1000;

      if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
        return NextResponse.json(
          {
            error: `Maghintay muna ng ${Math.ceil(RESEND_COOLDOWN_SECONDS - elapsedSeconds)} segundo bago mag-resend.`,
          },
          { status: 429 }
        );
      }
    }

    const otp = String(randomInt(100000, 1000000));
    const otpHash = hashValue(`${promotionId}:${email}:${otp}`);
    const expiresAt = new Date(
      Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000
    ).toISOString();

    const verificationData = {
      promotion_id: promotionId,
      email,
      otp_hash: otpHash,
      expires_at: expiresAt,
      attempts: 0,
      last_sent_at: new Date().toISOString(),
      verified_at: null,
      verification_token_hash: null,
      consumed_at: null,
    };

    const { error: saveError } = await supabase
      .from("promotion_payment_verifications")
      .upsert(verificationData, { onConflict: "promotion_id" });

    if (saveError) throw saveError;

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: gmailPassword,
      },
    });

    try {
      await transporter.sendMail({
        from: `"ADCreativePH" <${gmailUser}>`,
        to: email,
        subject: "Your Business Promotion Verification Code",
        text: `Your ADCreativePH verification code is ${otp}.\n\nThis code expires in ${OTP_EXPIRY_MINUTES} minutes.\n\nDo not share this code with anyone.`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#243b32">
            <h2 style="color:#047857">ADCreativePH</h2>
            <p>Hello!</p>
            <p>Use this verification code to continue with your Business Promotion payment.</p>
            <div style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;padding:20px;background:#fdf2f8;border-radius:12px;color:#047857">
              ${otp}
            </div>
            <p>This code expires in <strong>${OTP_EXPIRY_MINUTES} minutes</strong>.</p>
            <p>If you did not request this code, you can ignore this email.</p>
            <hr />
            <p style="font-size:12px;color:#777">© 2026 ADCreativePH</p>
          </div>
        `,
      });
    } catch (emailError) {
      await supabase
        .from("promotion_payment_verifications")
        .delete()
        .eq("promotion_id", promotionId)
        .eq("email", email)
        .eq("otp_hash", otpHash);

      throw emailError;
    }

    return NextResponse.json({
      success: true,
      message: "OTP sent successfully. Please check your registered email.",
      expires_in_minutes: OTP_EXPIRY_MINUTES,
    });
  } catch (error) {
    console.error("Send promotion OTP error:", error);

    return NextResponse.json(
      { error: "Hindi naipadala ang OTP. Pakisubukan muli." },
      { status: 500 }
    );
  }
}

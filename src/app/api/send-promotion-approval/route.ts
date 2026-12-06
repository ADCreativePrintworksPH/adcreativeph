
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import nodemailer from "nodemailer";

export async function POST(request: NextRequest) {
  try {
    // Verify that the caller is an authenticated admin.
    const cookieStore = await cookies();

    const authClient = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          },
        },
      }
    );

    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      );
    }

    const { data: isAdmin } = await authClient.rpc("is_admin");

    if (!isAdmin) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const { request_id } = await request.json();

    if (
      typeof request_id !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(request_id)
    ) {
      return NextResponse.json(
        { error: "Invalid request ID." },
        { status: 400 }
      );
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { data: application, error: applicationError } =
      await supabase
        .from("promotion_requests")
        .select("id, business_name, contact_name, email, status")
        .eq("id", request_id)
        .single();

    if (applicationError || !application) {
      return NextResponse.json(
        { error: "Application not found." },
        { status: 404 }
      );
    }

    if (application.status !== "approved" || !application.email) {
      return NextResponse.json(
        { error: "Application is not approved or has no email." },
        { status: 400 }
      );
    }

    const { data: promotion, error: promotionError } =
      await supabase
        .from("promoted_businesses")
        .select("id")
        .eq("promotion_request_id", request_id)
        .single();

    if (promotionError || !promotion) {
      return NextResponse.json(
        { error: "Business promotion listing not found." },
        { status: 404 }
      );
    }

    const gmailUser = process.env.GMAIL_USER;
    const gmailPassword = process.env.GMAIL_APP_PASSWORD;

    if (!gmailUser || !gmailPassword) {
      return NextResponse.json(
        { error: "Email configuration is missing." },
        { status: 500 }
      );
    }

    const siteUrl = (
      process.env.NEXT_PUBLIC_SITE_URL ||
      request.nextUrl.origin
    ).replace(/\/$/, "");

    const paymentUrl = `${siteUrl}/promotion-payment`;

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: gmailPassword,
      },
    });

    await transporter.sendMail({
      from: `"ADCreativePH" <${gmailUser}>`,
      to: application.email,
      subject: "Your Business Promotion Application is Approved!",
      text: `Hello ${application.contact_name},

Your Business Promotion application for ${application.business_name} has been approved!

Your Promotion ID:
${promotion.id}

Continue to the payment page:
${paymentUrl}

Use the same email address where you received this message to request your OTP.

Monthly Promotion: PHP 100
Lifetime Promotion: PHP 1,500

Your listing will become active after payment approval.

Thank you,
ADCreativePH`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#243b32">
          <h2 style="color:#047857">ADCreativePH</h2>
          <h3>Your Business Promotion is Approved!</h3>
          <p>Hello ${application.contact_name},</p>
          <p>Your application for <strong>${application.business_name}</strong> has been approved.</p>
          <p>Your Promotion ID:</p>
          <div style="padding:15px;background:#fdf2f8;border-radius:10px;word-break:break-all;font-weight:bold">
            ${promotion.id}
          </div>
          <h3>Choose your promotion plan</h3>
          <p>Monthly: <strong>₱100</strong></p>
          <p>Lifetime: <strong>₱1,500</strong></p>
          <p>Click below to continue with payment verification.</p>
          <p>
            <a href="${paymentUrl}" style="display:inline-block;background:#047857;color:white;padding:13px 22px;border-radius:9px;text-decoration:none;font-weight:bold">
              Continue to Payment
            </a>
          </p>
          <p>Use the same email address where you received this message to request your OTP.</p>
          <p>Your business listing will become active after payment approval.</p>
          <hr />
          <p style="font-size:12px;color:#777">© 2026 ADCreativePH</p>
        </div>
      `,
    });

    return NextResponse.json({
      success: true,
      message: "Approval email sent successfully.",
    });
  } catch (error) {
    console.error("Promotion approval email error:", error);

    return NextResponse.json(
      { error: "Could not send approval email." },
      { status: 500 }
    );
  }
}

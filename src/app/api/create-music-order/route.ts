
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/Lib/supabase/server";
import nodemailer from "nodemailer";

const packages: Record<string, number> = {
  "Basic AI Song": 199,
  "Custom AI Song": 499,
  "Premium AI Song": 849,
};

const allowedLyrics = ["own_lyrics", "create_lyrics"];

const allowedRelease = [
  "client_account",
  "adcreativeph_account",
  "not_sure",
];

const allowedRoyalty = [
  "client_100",
  "client_80_producer_20",
  "split_50_50",
  "discuss",
];

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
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

    const customer_name = clean(body.customer_name);
    const customer_email = clean(body.customer_email).toLowerCase();
    const customer_phone = clean(body.customer_phone);
    const package_name = clean(body.package_name);
    const song_title = clean(body.song_title);
    const song_concept = clean(body.song_concept);
    const lyrics_option = clean(body.lyrics_option);
    const client_lyrics = clean(body.client_lyrics);
    const release_method = clean(body.release_method);
    const royalty_option = clean(body.royalty_option);

    if (
      !customer_name ||
      !customer_email ||
      !package_name ||
      !song_concept ||
      !lyrics_option ||
      !release_method ||
      !royalty_option
    ) {
      return NextResponse.json(
        { success: false, error: "Please complete all required fields." },
        { status: 400 }
      );
    }

    if (
      customer_name.length > 150 ||
      customer_email.length > 254 ||
      customer_phone.length > 40 ||
      song_title.length > 200 ||
      song_concept.length > 5000 ||
      client_lyrics.length > 10000
    ) {
      return NextResponse.json(
        { success: false, error: "Some information is too long." },
        { status: 400 }
      );
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer_email) ||
      !Object.prototype.hasOwnProperty.call(packages, package_name) ||
      !allowedLyrics.includes(lyrics_option) ||
      !allowedRelease.includes(release_method) ||
      !allowedRoyalty.includes(royalty_option)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid order information." },
        { status: 400 }
      );
    }

    if (lyrics_option === "own_lyrics" && !client_lyrics) {
      return NextResponse.json(
        { success: false, error: "Please provide your lyrics." },
        { status: 400 }
      );
    }

    if (
      body.release_assistance !== undefined &&
      typeof body.release_assistance !== "boolean"
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid release assistance option." },
        { status: 400 }
      );
    }

    // 80/20 and 50/50 automatically require release assistance.
    const isSharedRoyalty =
      royalty_option === "client_80_producer_20" ||
      royalty_option === "split_50_50";

    const release_assistance =
      isSharedRoyalty || body.release_assistance === true;

    const basePrice = packages[package_name];

    // Premium includes assistance at no extra cost.
    // Basic and Custom have an optional PHP 299 assistance fee.
    const assistanceFee =
      release_assistance && package_name !== "Premium AI Song"
        ? 299
        : 0;

    const package_price = basePrice + assistanceFee;

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { success: false, error: "Server configuration is incomplete." },
        { status: 500 }
      );
    }

    const authSupabase = await createServerClient();

    const {
      data: { user },
      error: authError,
    } = await authSupabase.auth.getUser();

    if (authError) {
      return NextResponse.json(
        { success: false, error: "Unable to verify your account. Please try again." },
        { status: 401 }
      );
    }

    // Logged-in customers must use their verified account email.
    if (user && (!user.email || !user.email_confirmed_at)) {
      return NextResponse.json(
        {
          success: false,
          error: "Please verify your account email before checkout.",
        },
        { status: 403 }
      );
    }

    if (
      user &&
      user.email?.trim().toLowerCase() !== customer_email
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Please use the email address registered to your account.",
        },
        { status: 403 }
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Block guest checkout when the email already has an account.
    if (!user) {
      const {
        data: registeredEmail,
        error: emailCheckError,
      } = await supabase.rpc("is_registered_customer_email", {
        p_email: customer_email,
      });

      if (emailCheckError) {
        console.error(
          "Registered email check failed:",
          emailCheckError
        );

        return NextResponse.json(
          {
            success: false,
            error: "Unable to verify email. Please try again.",
          },
          { status: 500 }
        );
      }

      if (registeredEmail === true) {
        return NextResponse.json(
          {
            success: false,
            error:
              "This email already has an account. Please log in before placing your order.",
            require_login: true,
          },
          { status: 409 }
        );
      }
    }

    // Save AI Music order.
    const { data: order, error: orderError } = await supabase
      .from("music_orders")
      .insert({
        user_id: user?.id ?? null,
        customer_name,
        customer_email,
        customer_phone: customer_phone || null,
        package_name,
        package_price,
        song_title: song_title || null,
        song_concept,
        lyrics_option,
        client_lyrics: client_lyrics || null,
        release_assistance,
        release_method,
        royalty_option,
        status: "pending",
        payment_status: "unpaid",
      })
      .select("id")
      .single();

    if (orderError || !order) {
      console.error("Music order database error:", orderError);

      return NextResponse.json(
        { success: false, error: "Unable to save your music order." },
        { status: 500 }
      );
    }

    // Create admin dashboard notification.
    let notificationSent = false;

    const { error: notificationError } = await supabase
      .from("admin_notifications")
      .insert({
        title: "New AI Music Order",
        message: `${customer_name} submitted a new ${package_name} order worth PHP ${package_price}. Order ID: ${order.id}`,
        type: "new_music_order",
        order_id: null,
        is_read: false,
      });

    if (notificationError) {
      console.error(
        "AI Music notification error:",
        notificationError
      );
    } else {
      notificationSent = true;
    }

    // Email delivery status.
    let emailSent = false;
    let customerEmailSent = false;

    const gmailUser = process.env.GMAIL_USER;
    const gmailPassword = process.env.GMAIL_APP_PASSWORD;

    if (gmailUser && gmailPassword) {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: gmailUser,
          pass: gmailPassword,
        },
      });

      const safeName = escapeHtml(customer_name);
      const safeEmail = escapeHtml(customer_email);
      const safePackage = escapeHtml(package_name);
      const safeTitle = escapeHtml(song_title || "Not provided");
      const safeConcept = escapeHtml(song_concept);
      const safePhone = escapeHtml(customer_phone || "Not provided");
      const safeOrderId = escapeHtml(String(order.id));

      const siteUrl = (
        process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin
      ).replace(/\/+$/, "");

      const paymentUrl = new URL(
        `/music-payment?order_id=${encodeURIComponent(String(order.id))}`,
        siteUrl
      ).toString();

      // 1. Send new order notification to admin.
      try {
        await transporter.sendMail({
          from: `"ADCreativePH Music Orders" <${gmailUser}>`,
          to: gmailUser,
          subject: `New AI Music Order - ${package_name}`,
          text: `
NEW AI MUSIC ORDER

Customer: ${customer_name}
Email: ${customer_email}
Phone: ${customer_phone || "Not provided"}

Package: ${package_name}
Total: PHP ${package_price}

Song Title: ${song_title || "Not provided"}
Song Concept: ${song_concept}

Lyrics Option: ${lyrics_option}
Release Assistance: ${release_assistance ? "Yes" : "No"}
Release Method: ${release_method}
Royalty Arrangement: ${royalty_option}

Order ID: ${order.id}
Payment Status: UNPAID
Order Status: PENDING

Please review this order in your Admin Dashboard.
          `,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#12352b">
              <h2 style="color:#064e3b">New AI Music Order!</h2>
              <p>A customer submitted a new music order on ADCreativePH.</p>
              <p><b>Customer:</b> ${safeName}</p>
              <p><b>Email:</b> ${safeEmail}</p>
              <p><b>Phone:</b> ${safePhone}</p>
              <p><b>Package:</b> ${safePackage}</p>
              <p><b>Total:</b> PHP ${package_price.toLocaleString("en-PH")}</p>
              <p><b>Song Title:</b> ${safeTitle}</p>
              <p><b>Song Concept:</b> ${safeConcept}</p>
              <p><b>Lyrics Option:</b> ${escapeHtml(lyrics_option)}</p>
              <p><b>Release Assistance:</b> ${release_assistance ? "Yes" : "No"}</p>
              <p><b>Release Method:</b> ${escapeHtml(release_method)}</p>
              <p><b>Royalty:</b> ${escapeHtml(royalty_option)}</p>
              <p><b>Order ID:</b> ${safeOrderId}</p>
              <p><b>Payment:</b> UNPAID</p>
              <p style="color:#a16207;font-weight:bold">Order Status: PENDING</p>
            </div>
          `,
        });

        emailSent = true;
      } catch (emailError) {
        console.error("Admin music order email error:", emailError);
      }

      // 2. Send order confirmation and payment link to customer.
      try {
        await transporter.sendMail({
          from: `"ADCreativePH" <${gmailUser}>`,
          to: customer_email,
          subject: "Your AI Music Order Has Been Received - ADCreativePH",
          text: `
Hello ${customer_name}!

Thank you for choosing ADCreativePH AI Music Services.

Your order has been successfully received.

ORDER DETAILS

Order ID: ${order.id}
Package: ${package_name}
Song Title: ${song_title || "Not provided"}
Total Amount: PHP ${package_price}

Payment Status: UNPAID
Order Status: PENDING

NEXT STEP:
Please complete your payment using this link:

${paymentUrl}

Your order will be processed after payment verification.

Thank you for trusting ADCreativePH!

ADCreativePH Team
          `,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:25px;color:#12352b;background:#ffffff">
              <h2 style="color:#047857">Thank you for your order!</h2>

              <p>Hello ${safeName}!</p>

              <p>Your AI Music order has been successfully received by ADCreativePH.</p>

              <div style="background:#fdf2f8;padding:20px;border-radius:12px;margin:20px 0">
                <h3 style="color:#065f46">Order Details</h3>
                <p><b>Order ID:</b> ${safeOrderId}</p>
                <p><b>Package:</b> ${safePackage}</p>
                <p><b>Song Title:</b> ${safeTitle}</p>
                <p><b>Total Amount:</b> PHP ${package_price.toLocaleString("en-PH")}</p>
                <p><b>Payment Status:</b> <span style="color:#b45309">UNPAID</span></p>
                <p><b>Order Status:</b> PENDING</p>
              </div>

              <h3>Next Step: Complete Your Payment</h3>

              <p>Please proceed to the payment page using the button below.</p>

              <p style="text-align:center;margin:30px 0">
                <a href="${escapeHtml(paymentUrl)}"
                  style="background:#047857;color:white;text-decoration:none;padding:14px 25px;border-radius:8px;font-weight:bold">
                  Proceed to Payment
                </a>
              </p>

              <p>Your order will be processed after payment verification.</p>

              <p>Thank you for trusting ADCreativePH!</p>

              <p style="color:#047857;font-weight:bold">ADCreativePH Team</p>
            </div>
          `,
        });

        customerEmailSent = true;
      } catch (customerEmailError) {
        console.error(
          "Customer music order email error:",
          customerEmailError
        );
      }
    } else {
      console.error(
        "GMAIL_USER or GMAIL_APP_PASSWORD is missing."
      );
    }

    return NextResponse.json({
      success: true,
      order_id: order.id,
      package_price,
      email_sent: emailSent,
      customer_email_sent: customerEmailSent,
      notification_sent: notificationSent,
      payment_status: "unpaid",
      redirect_url: `/music-payment?order_id=${encodeURIComponent(String(order.id))}`,
      message: "Your AI Music order has been saved. Please proceed to payment.",
    });
  } catch (error) {
    console.error("Create music order error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "An unexpected error occurred while submitting your order.",
      },
      { status: 500 }
    );
  }
}

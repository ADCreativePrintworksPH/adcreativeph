
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/Lib/supabase/server";
import nodemailer from "nodemailer";

function escapeHtml(value: string) {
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
    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: "Invalid request." },
        { status: 400 }
      );
    }

    const {
      customer_name,
      customer_email,
      product_id,
      product_name,
      selected_plan,
      amount,
      payment_method,
      payment_reference,
      proof_url,
    } = body;

    if (
      typeof customer_name !== "string" ||
      typeof customer_email !== "string" ||
      typeof product_name !== "string" ||
      typeof payment_reference !== "string" ||
      typeof proof_url !== "string" ||
      !customer_name.trim() ||
      !customer_email.trim() ||
      !product_id ||
      !product_name.trim() ||
      !selected_plan ||
      !payment_method ||
      !payment_reference.trim() ||
      !Number.isFinite(Number(amount)) ||
      Number(amount) <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Please complete all required order details.",
        },
        { status: 400 }
      );
    }

    if (
      customer_name.length > 150 ||
      customer_email.length > 254 ||
      product_name.length > 200 ||
      payment_reference.length > 150
    ) {
      return NextResponse.json(
        { success: false, error: "Some information is too long." },
        { status: 400 }
      );
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer_email.trim()) ||
      !["gcash", "maya"].includes(payment_method) ||
      !["lifetime", "monthly"].includes(selected_plan) ||
      typeof product_id !== "string"
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid order information." },
        { status: 400 }
      );
    }

    // Validate payment screenshot filename.
    // Only JPEG, PNG, and WEBP are allowed.
    if (
      proof_url.length > 255 ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-.+\.(jpg|jpeg|png|webp)$/i.test(
        proof_url
      )
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid payment screenshot." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { success: false, error: "Server configuration is incomplete." },
        { status: 500 }
      );
    }

    // Get the authenticated customer from the server-side session.
    // Guest checkout remains supported.
    const authSupabase = await createServerClient();
    const {
      data: { user },
    } = await authSupabase.auth.getUser();

    const customerUserId = user?.id ?? null;

    // Service-role client for secure server-side database operations.
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Verify product and actual price.
    const { data: product, error: productError } = await supabase
      .from("apps")
      .select("id, name, price, lifetime, monthly")
      .eq("id", product_id)
      .maybeSingle();

    if (productError || !product) {
      return NextResponse.json(
        { success: false, error: "Product not found." },
        { status: 404 }
      );
    }

    const actualAmount =
      selected_plan === "lifetime"
        ? Number(product.lifetime || product.price || 0)
        : Number(product.monthly || 0);

    if (
      actualAmount <= 0 ||
      Number(amount) !== actualAmount ||
      product.name !== product_name
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Product price or details have changed. Please refresh checkout.",
        },
        { status: 400 }
      );
    }

    // Verify uploaded payment screenshot exists.
    const { data: proof, error: proofError } = await supabase.storage
      .from("payment-proofs")
      .list("", { search: proof_url, limit: 100 });

    const proofExists = (proof || []).some(
      (file) => file.name === proof_url
    );

    if (proofError || !proofExists) {
      return NextResponse.json(
        {
          success: false,
          error: "Payment screenshot could not be verified.",
        },
        { status: 400 }
      );
    }

    const trackingCode = crypto.randomUUID();

    // Save order using server-side service role.
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        tracking_code: trackingCode,
        user_id: customerUserId,
        customer_name: customer_name.trim(),
        customer_email: customer_email.trim().toLowerCase(),
        product_id: product.id,
        product_name: product.name,
        selected_plan,
        amount: actualAmount,
        payment_method,
        payment_reference: payment_reference.trim(),
        proof_url,
        status: "pending",
      })
      .select("id")
      .single();

    if (orderError || !order) {
      console.error("Create order database error:", orderError);

      return NextResponse.json(
        { success: false, error: "Unable to save your order." },
        { status: 500 }
      );
    }

    // Send admin Gmail notification from the server.
    let emailSent = false;

    const gmailUser = process.env.GMAIL_USER;
    const gmailPassword = process.env.GMAIL_APP_PASSWORD;

    if (gmailUser && gmailPassword) {
      try {
        const transporter = nodemailer.createTransport({
          service: "gmail",
          auth: {
            user: gmailUser,
            pass: gmailPassword,
          },
        });

        const safeName = escapeHtml(customer_name.trim());
        const safeEmail = escapeHtml(customer_email.trim());
        const safeProduct = escapeHtml(product.name);
        const safePlan = escapeHtml(selected_plan);
        const safeMethod = escapeHtml(payment_method.toUpperCase());
        const safeReference = escapeHtml(payment_reference.trim());
        const safeTracking = escapeHtml(trackingCode);

        await transporter.sendMail({
          from: `"ADCreativePH Orders" <${gmailUser}>`,
          to: gmailUser,
          subject: `New Order Received - ${product.name}`,
          text: `
A new order has been submitted.

Customer: ${customer_name.trim()}
Email: ${customer_email.trim()}
Product: ${product.name}
Plan: ${selected_plan}
Amount: PHP ${actualAmount.toLocaleString("en-PH")}
Payment Method: ${payment_method.toUpperCase()}
Payment Reference: ${payment_reference.trim()}
Tracking Code: ${trackingCode}
Order ID: ${order.id}

Status: PENDING

Please review this order in your Admin Dashboard.
          `,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#12352b">
              <h2 style="color:#064e3b">New Order Received!</h2>
              <p>A customer has submitted a new order on ADCreativePH.</p>
              <table style="width:100%;border-collapse:collapse">
                <tr><td style="padding:9px;border-bottom:1px solid #ddd"><b>Customer</b></td><td style="padding:9px;border-bottom:1px solid #ddd">${safeName}</td></tr>
                <tr><td style="padding:9px;border-bottom:1px solid #ddd"><b>Email</b></td><td style="padding:9px;border-bottom:1px solid #ddd">${safeEmail}</td></tr>
                <tr><td style="padding:9px;border-bottom:1px solid #ddd"><b>Product</b></td><td style="padding:9px;border-bottom:1px solid #ddd">${safeProduct}</td></tr>
                <tr><td style="padding:9px;border-bottom:1px solid #ddd"><b>Plan</b></td><td style="padding:9px;border-bottom:1px solid #ddd">${safePlan}</td></tr>
                <tr><td style="padding:9px;border-bottom:1px solid #ddd"><b>Amount</b></td><td style="padding:9px;border-bottom:1px solid #ddd">₱${actualAmount.toLocaleString("en-PH")}</td></tr>
                <tr><td style="padding:9px;border-bottom:1px solid #ddd"><b>Payment</b></td><td style="padding:9px;border-bottom:1px solid #ddd">${safeMethod}</td></tr>
                <tr><td style="padding:9px;border-bottom:1px solid #ddd"><b>Reference</b></td><td style="padding:9px;border-bottom:1px solid #ddd">${safeReference}</td></tr>
                <tr><td style="padding:9px;border-bottom:1px solid #ddd"><b>Tracking Code</b></td><td style="padding:9px;border-bottom:1px solid #ddd">${safeTracking}</td></tr>
              </table>
              <p style="margin-top:24px;color:#a16207;font-weight:bold">Order Status: PENDING</p>
              <p>Please review the order in your Admin Dashboard.</p>
            </div>
          `,
        });

        emailSent = true;
      } catch (emailError) {
        console.error("Admin new order email error:", emailError);
      }
    } else {
      console.error("Gmail environment variables are missing.");
    }

    return NextResponse.json({
      success: true,
      order_id: order.id,
      tracking_code: trackingCode,
      email_sent: emailSent,
    });
  } catch (error) {
    console.error("Create order error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "An unexpected error occurred while creating your order.",
      },
      { status: 500 }
    );
  }
}
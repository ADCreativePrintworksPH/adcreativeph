
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import nodemailer from "nodemailer";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const orderId =
      typeof body.order_id === "string" ? body.order_id.trim() : "";

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: "Order ID is required." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !publishableKey) {
      return NextResponse.json(
        { success: false, error: "Server configuration is incomplete." },
        { status: 500 }
      );
    }

    const cookieStore = await cookies();

    const authClient = createServerClient(
      supabaseUrl,
      publishableKey,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options);
              });
            } catch {}
          },
        },
      }
    );

    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Please log in first." },
        { status: 401 }
      );
    }

    const { data: isAdmin, error: adminError } =
      await authClient.rpc("is_admin");

    if (adminError || !isAdmin) {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!serviceRoleKey) {
      return NextResponse.json(
        { success: false, error: "Server configuration is incomplete." },
        { status: 500 }
      );
    }

    const supabase = createSupabaseClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // Approve only pending orders.
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .update({
        status: "paid",
        paid_at: new Date().toISOString(),
      })
      .eq("id", orderId)
      .eq("status", "pending")
      .select(
        "id, customer_name, customer_email, product_id, product_name, tracking_code, selected_plan, amount, payment_method"
      )
      .maybeSingle();

    if (orderError) {
      console.error("Approve order database error:", orderError);
      return NextResponse.json(
        { success: false, error: "Unable to approve order." },
        { status: 500 }
      );
    }

    if (!order) {
      return NextResponse.json(
        {
          success: false,
          error: "Order not found or it has already been processed.",
        },
        { status: 409 }
      );
    }

    const gmailUser = process.env.GMAIL_USER;
    const gmailPassword = process.env.GMAIL_APP_PASSWORD;

    if (!gmailUser || !gmailPassword) {
      return NextResponse.json({
        success: true,
        customer_email_sent: false,
        admin_email_sent: false,
        message: "Payment approved, but Gmail settings are incomplete.",
      });
    }

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: gmailPassword,
      },
    });

    const downloadPage = `${request.nextUrl.origin}/download`;

    let deliveryInstructions = "";

    if (order.product_id) {
      const { data: product, error: productError } = await supabase
        .from("apps")
        .select(
          "delivery_method, google_drive_url, digital_file_path, digital_file_name"
        )
        .eq("id", order.product_id)
        .maybeSingle();

      if (productError) {
        console.error("Product lookup error:", productError);
      }

      const deliveryMethod = product?.delivery_method || "upload";

      if (
        (deliveryMethod === "drive" || deliveryMethod === "both") &&
        product?.google_drive_url
      ) {
        deliveryInstructions +=
          "\n\nGOOGLE DRIVE DELIVERY\n" +
          "Open your product here:\n" +
          product.google_drive_url +
          "\n";
      }

      if (
        deliveryMethod === "upload" ||
        deliveryMethod === "both"
      ) {
        deliveryInstructions +=
          "\n\nSECURE DOWNLOAD DELIVERY\n" +
          "Visit this page:\n" +
          downloadPage +
          "\n\nEnter your tracking code and the email address used during checkout.\n";
      }
    }

    if (!deliveryInstructions) {
      deliveryInstructions =
        "\n\nPlease contact ADCreativePH for assistance with your product delivery.\n";
    }

    // Send customer delivery email.
    let customerEmailSent = false;

    try {
      await transporter.sendMail({
        from: `"ADCreativePH" <${gmailUser}>`,
        to: order.customer_email,
        subject: "Payment Approved - Your Product is Ready!",
        text: `
Hello ${order.customer_name},

Good news! Your payment has been approved.

ORDER DETAILS
Product: ${order.product_name}
Tracking Code: ${order.tracking_code}

${deliveryInstructions}

Thank you for purchasing from ADCreativePH!

ADCreativePH
`,
      });

      customerEmailSent = true;
      console.log("Customer delivery email sent.");
    } catch (emailError) {
      console.error("Customer email error:", emailError);
    }

    // Send admin Gmail notification.
    let adminEmailSent = false;

    try {
      await transporter.sendMail({
        from: `"ADCreativePH" <${gmailUser}>`,
        to: gmailUser,
        subject: "Order Approved - ADCreativePH",
        text: `
An order has just been approved!

ORDER DETAILS
Customer: ${order.customer_name}
Customer Email: ${order.customer_email}
Product: ${order.product_name}
Plan: ${order.selected_plan}
Amount: ${order.amount}
Payment Method: ${order.payment_method}
Tracking Code: ${order.tracking_code}
Order ID: ${order.id}

Order Status: PAID

View your admin orders:
${request.nextUrl.origin}/admin/orders

ADCreativePH Admin Notification
`,
      });

      adminEmailSent = true;
      console.log("Admin approval notification sent.");
    } catch (emailError) {
      console.error("Admin notification email error:", emailError);
    }

    return NextResponse.json({
      success: true,
      customer_email_sent: customerEmailSent,
      admin_email_sent: adminEmailSent,
      message: "Payment approved. Email notifications processed.",
    });
  } catch (error) {
    console.error("Approve order unexpected error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "An unexpected server error occurred.",
      },
      { status: 500 }
    );
  }
}

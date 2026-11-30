
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import nodemailer from "nodemailer";

export async function POST(request: Request) {
  try {
    // VERIFY ADMIN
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
        { success: false, error: "Unauthorized. Please log in." },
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

    // READ ORDER ID
    const body = await request.json();
    const orderId = body.order_id;

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: "Missing order ID." },
        { status: 400 }
      );
    }

    // SERVER-ONLY SUPABASE CLIENT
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

    // FIND PAID ORDER
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .single();

    if (orderError || !order) {
      return NextResponse.json(
        { success: false, error: "Order not found." },
        { status: 404 }
      );
    }

    if (order.status !== "paid") {
      return NextResponse.json(
        { success: false, error: "Only paid orders can receive delivery email." },
        { status: 400 }
      );
    }

    // FIND PRODUCT
    if (!order.product_id) {
      return NextResponse.json(
        { success: false, error: "No product is linked to this order." },
        { status: 400 }
      );
    }

    const { data: product, error: productError } = await supabase
      .from("apps")
      .select(
        "id, name, delivery_method, google_drive_url, digital_file_path"
      )
      .eq("id", order.product_id)
      .single();

    if (productError || !product) {
      return NextResponse.json(
        { success: false, error: "Product not found." },
        { status: 404 }
      );
    }

    // BUILD DELIVERY INSTRUCTIONS
    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

    let deliveryInstructions = "";

    if (
      (product.delivery_method === "drive" ||
        product.delivery_method === "both") &&
      product.google_drive_url
    ) {
      deliveryInstructions += `
Google Drive access:
${product.google_drive_url}

`;
    }

    if (
      (product.delivery_method === "upload" ||
        product.delivery_method === "both") &&
      product.digital_file_path
    ) {
      deliveryInstructions += `
Secure download page:
${siteUrl}/download

Use your tracking code and email address to access your download.
`;
    }

    if (!deliveryInstructions.trim()) {
      return NextResponse.json(
        {
          success: false,
          error: "No delivery link or uploaded file is configured for this product.",
        },
        { status: 400 }
      );
    }

    // SEND EMAIL
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });

    await transporter.sendMail({
      from: `"ADCreativePH" <${process.env.GMAIL_USER}>`,
      to: order.customer_email,
      subject: "Your Digital Product Delivery - ADCreativePH",
      text: `
Hello ${order.customer_name},

Your payment has already been confirmed.

Thank you for purchasing ${order.product_name}.

Here are your product delivery instructions:

${deliveryInstructions}

If you need assistance, please contact ADCreativePH.

Thank you!
ADCreativePH
`,
    });

    return NextResponse.json({
      success: true,
      email_sent: true,
      message: `Delivery email successfully sent to ${order.customer_email}.`,
    });
  } catch (error) {
    console.error("RESEND DELIVERY EMAIL ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to resend delivery email. Please check the server terminal.",
      },
      { status: 500 }
    );
  }
}

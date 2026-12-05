
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 4096) {
      return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    }
    let body: any;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid request format." }, { status: 400 });
    }

    const orderId =
      typeof body.order_id === "string"
        ? body.order_id.trim()
        : "";

    const trackingCode =
      typeof body.tracking_code === "string"
        ? body.tracking_code.trim()
        : "";

    const customerEmail =
      typeof body.customer_email === "string"
        ? body.customer_email.trim().toLowerCase()
        : "";

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
      return NextResponse.json(
        { error: "Server configuration is incomplete." },
        { status: 500 }
      );
    }

    // VERIFY LOGGED-IN CUSTOMER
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
      error: authError,
    } = await authClient.auth.getUser();

    // ADMIN CLIENT
    const supabase = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    let order: any = null;

    // METHOD 1: LOGGED-IN CUSTOMER
    if (orderId) {
      if (authError || !user) {
        return NextResponse.json(
          { error: "Please log in to access this order." },
          { status: 401 }
        );
      }

      const { data, error } = await supabase
        .from("orders")
        .select("id, user_id, customer_email, product_id, status")
        .eq("id", orderId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) {
        return NextResponse.json(
          { error: "Unable to verify your order." },
          { status: 500 }
        );
      }

      order = data;
    }

    // METHOD 2: GUEST CUSTOMER
    else if (trackingCode && customerEmail) {
      if (trackingCode.length > 100 || customerEmail.length > 254) {
        return NextResponse.json(
          { error: "Invalid tracking details." },
          { status: 400 }
        );
      }

      const { data, error } = await supabase
        .from("orders")
        .select("id, customer_email, product_id, status")
        .eq("tracking_code", trackingCode)
        .maybeSingle();

      if (error) {
        return NextResponse.json(
          { error: "Unable to verify order." },
          { status: 500 }
        );
      }

      if (
        !data ||
        data.customer_email?.toLowerCase() !== customerEmail
      ) {
        return NextResponse.json(
          { error: "Invalid tracking code or email." },
          { status: 404 }
        );
      }

      order = data;
    } else {
      return NextResponse.json(
        { error: "Order information is required." },
        { status: 400 }
      );
    }

    // VERIFY ORDER
    if (!order) {
      return NextResponse.json(
        { error: "Order not found or you do not have access." },
        { status: 404 }
      );
    }

    if (order.status !== "paid") {
      return NextResponse.json(
        { error: "Your payment has not been approved yet." },
        { status: 403 }
      );
    }

    if (!order.product_id) {
      return NextResponse.json(
        { error: "Product is unavailable." },
        { status: 404 }
      );
    }

    // GET PRODUCT
    const { data: product, error: productError } = await supabase
      .from("apps")
      .select(
        "id, name, digital_file_path, digital_file_name, delivery_method, google_drive_url"
      )
      .eq("id", order.product_id)
      .maybeSingle();

    if (productError) {
      return NextResponse.json(
        { error: "Unable to load product." },
        { status: 500 }
      );
    }

    if (!product) {
      return NextResponse.json(
        { error: "Product not found." },
        { status: 404 }
      );
    }

    // CREATE DOWNLOAD LINK
    let downloadUrl: string | null = null;
    let driveUrl: string | null = null;

    if (product.google_drive_url) {
      driveUrl = product.google_drive_url;
    }

    if (product.digital_file_path) {
      const { data: signedFile, error: signedError } =
        await supabase.storage
          .from("digital-products")
          .createSignedUrl(
            product.digital_file_path,
            300,
            {
              download: product.digital_file_name || true,
            }
          );

      if (signedError || !signedFile?.signedUrl) {
        return NextResponse.json(
          { error: "Unable to create download link." },
          { status: 500 }
        );
      }

      downloadUrl = signedFile.signedUrl;
    }

    if (!downloadUrl && !driveUrl) {
      return NextResponse.json(
        {
          error:
            "This product does not have an uploaded file or Google Drive link yet.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      download_url: downloadUrl,
      drive_url: driveUrl,
      file_name:
        product.digital_file_name || product.name || "Digital Product",
      expires_in: downloadUrl ? 300 : null,
    }, { headers: { "Cache-Control": "no-store" } });

  } catch (error) {
    console.error("DOWNLOAD API ERROR:", error);

    return NextResponse.json(
      { error: "A server error occurred while accessing your product." },
      { status: 500 }
    );
  }
}

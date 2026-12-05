
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/Lib/supabase/server";
import nodemailer from "nodemailer";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_REQUEST_SIZE = 6 * 1024 * 1024;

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

function detectImageType(
  bytes: Uint8Array
): { mimeType: string; extension: string } | null {
  // JPEG
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  // PNG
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
    return { mimeType: "image/png", extension: "png" };
  }

  // WEBP
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp" };
  }

  return null;
}

function getFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function readRequestBodyWithLimit(
  request: Request,
  maxBytes: number
): Promise<Uint8Array | null> {
  if (!request.body) {
    return new Uint8Array(0);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      totalBytes += value.byteLength;

      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const result = new Uint8Array(totalBytes);
  let offset = 0;

  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return result;
}

export async function POST(request: NextRequest) {
  try {
    // Check Content-Length when available.
    const contentLengthHeader = request.headers.get("content-length");
    const contentLength = contentLengthHeader
      ? Number(contentLengthHeader)
      : 0;

    if (
      contentLengthHeader &&
      (!Number.isFinite(contentLength) || contentLength < 0)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid request size." },
        { status: 400 }
      );
    }

    if (contentLength > MAX_REQUEST_SIZE) {
      return NextResponse.json(
        { success: false, error: "Request is too large." },
        { status: 413 }
      );
    }

    // Enforce actual request body size.
    const requestBody = await readRequestBodyWithLimit(
      request,
      MAX_REQUEST_SIZE
    );

    if (requestBody === null) {
      return NextResponse.json(
        { success: false, error: "Request is too large." },
        { status: 413 }
      );
    }

    // Convert Uint8Array to a guaranteed ArrayBuffer.
    const requestBodyArrayBuffer = new ArrayBuffer(
      requestBody.byteLength
    );

    new Uint8Array(requestBodyArrayBuffer).set(requestBody);

    // Reconstruct request for multipart parsing.
    const headers = new Headers(request.headers);

    headers.delete("content-length");
    headers.delete("transfer-encoding");
    headers.delete("host");

    const boundedRequest = new Request(request.url, {
      method: "POST",
      headers,
      body: requestBodyArrayBuffer,
    });

    let formData: FormData;

    try {
      formData = await boundedRequest.formData();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid form data." },
        { status: 400 }
      );
    }

    const customer_name = getFormString(formData, "customer_name");
    const customer_email = getFormString(
      formData,
      "customer_email"
    ).toLowerCase();

    const product_id = getFormString(formData, "product_id");
    const product_name = getFormString(formData, "product_name");
    const selected_plan = getFormString(formData, "selected_plan");
    const amount = getFormString(formData, "amount");
    const payment_method = getFormString(formData, "payment_method");
    const payment_reference = getFormString(
      formData,
      "payment_reference"
    );

    const proofEntry = formData.get("proof_file");

    if (!(proofEntry instanceof File)) {
      return NextResponse.json(
        {
          success: false,
          error: "Please upload your payment screenshot.",
        },
        { status: 400 }
      );
    }

    const proofFile = proofEntry;

    // Validate required fields.
    if (
      !customer_name ||
      !customer_email ||
      !product_id ||
      !product_name ||
      !selected_plan ||
      !amount ||
      !payment_method ||
      !payment_reference
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Please complete all required fields.",
        },
        { status: 400 }
      );
    }

    // Validate field lengths.
    if (
      customer_name.length > 150 ||
      customer_email.length > 254 ||
      product_id.length > 100 ||
      product_name.length > 200 ||
      amount.length > 30 ||
      payment_reference.length > 150
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "One or more fields are too long.",
        },
        { status: 400 }
      );
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(customer_email)) {
      return NextResponse.json(
        {
          success: false,
          error: "Please enter a valid email address.",
        },
        { status: 400 }
      );
    }

    if (!["lifetime", "monthly"].includes(selected_plan)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid subscription plan.",
        },
        { status: 400 }
      );
    }

    if (!["gcash", "maya"].includes(payment_method)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid payment method.",
        },
        { status: 400 }
      );
    }

    const submittedAmount = Number(amount);

    if (
      !Number.isFinite(submittedAmount) ||
      submittedAmount <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid payment amount.",
        },
        { status: 400 }
      );
    }

    // Validate screenshot size.
    if (proofFile.size <= 0 || proofFile.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: "Payment screenshot must be 5MB or smaller.",
        },
        { status: 400 }
      );
    }

    // Verify actual image signature.
    const proofBuffer = Buffer.from(
      await proofFile.arrayBuffer()
    );

    const detectedImage = detectImageType(proofBuffer);

    if (!detectedImage) {
      return NextResponse.json(
        {
          success: false,
          error: "Only valid JPG, PNG, and WEBP images are allowed.",
        },
        { status: 400 }
      );
    }

    // Check Supabase environment variables.
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      console.error(
        "Supabase server environment variables are missing."
      );

      return NextResponse.json(
        {
          success: false,
          error: "Server configuration is incomplete.",
        },
        { status: 500 }
      );
    }

    // Get authenticated customer.
    // Guest checkout remains supported.
    const authSupabase = await createServerClient();

    const {
      data: { user },
      error: authError,
    } = await authSupabase.auth.getUser();

    if (authError) {
      console.error(
        "Checkout authentication error:",
        authError
      );
    }

    const customerUserId = user?.id ?? null;

    // Require verified account email and matching checkout email.
    if (user) {
      if (!user.email || !user.email_confirmed_at) {
        return NextResponse.json(
          { success: false, error: "Please verify your account email before checkout." },
          { status: 403 }
        );
      }

      if (user.email.trim().toLowerCase() !== customer_email.trim().toLowerCase()) {
        return NextResponse.json(
          { success: false, error: "Checkout email must match your verified account email." },
          { status: 403 }
        );
      }
    }

    // Server-side Supabase service-role client.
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
        // Block guest checkout when the email already has an account.
    if (!user) {
      const { data: registeredEmail, error: emailCheckError } =
        await supabase.rpc("is_registered_customer_email", {
          p_email: customer_email,
        });

      if (emailCheckError) {
        console.error("Registered email check failed:", emailCheckError);

        return NextResponse.json(
          { success: false, error: "Unable to verify email. Please try again." },
          { status: 500 }
        );
      }

      if (registeredEmail === true) {
        return NextResponse.json(
          {
            success: false,
            error: "This email already has an account. Please log in before placing your order.",
            require_login: true,
          },
          { status: 409 }
        );
      }
    }

    // Verify product and price from database.
    const { data: product, error: productError } = await supabase
      .from("apps")
      .select("id, name, price, lifetime, monthly")
      .eq("id", product_id)
      .maybeSingle();

    if (productError || !product) {
      console.error(
        "Checkout product lookup error:",
        productError
      );

      return NextResponse.json(
        {
          success: false,
          error: "Product not found.",
        },
        { status: 404 }
      );
    }

    const actualAmount =
      selected_plan === "lifetime"
        ? Number(product.lifetime || product.price || 0)
        : Number(product.monthly || 0);

    if (
      !Number.isFinite(actualAmount) ||
      actualAmount <= 0 ||
      submittedAmount !== actualAmount ||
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

    // Generate tracking code and unique proof path.
    const trackingCode = crypto.randomUUID();

    const proofPath =
      `${trackingCode}/${crypto.randomUUID()}.${detectedImage.extension}`;

    // Upload payment screenshot to private bucket.
    const { error: uploadError } = await supabase.storage
      .from("payment-proofs")
      .upload(proofPath, proofBuffer, {
        contentType: detectedImage.mimeType,
        upsert: false,
      });

    if (uploadError) {
      console.error(
        "Payment proof upload error:",
        uploadError
      );

      return NextResponse.json(
        {
          success: false,
          error: "Payment screenshot upload failed. Please try again.",
        },
        { status: 500 }
      );
    }

    // Create pending order.
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        tracking_code: trackingCode,
        user_id: customerUserId,
        customer_name,
        customer_email,
        product_id: product.id,
        product_name: product.name,
        selected_plan,
        amount: actualAmount,
        payment_method,
        payment_reference,
        proof_url: proofPath,
        status: "pending",
      })
      .select("id")
      .single();

    if (orderError || !order) {
      console.error(
        "Create order database error:",
        orderError
      );

      // Remove uploaded proof if order creation fails.
      const { error: cleanupError } = await supabase.storage
        .from("payment-proofs")
        .remove([proofPath]);

      if (cleanupError) {
        console.error(
          "Payment proof cleanup error:",
          cleanupError
        );
      }

      return NextResponse.json(
        {
          success: false,
          error: "Unable to save your order.",
        },
        { status: 500 }
      );
    }

    // Send admin Gmail notification.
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

        const safeName = escapeHtml(customer_name);
        const safeEmail = escapeHtml(customer_email);
        const safeProduct = escapeHtml(product.name);
        const safePlan = escapeHtml(selected_plan);
        const safeMethod = escapeHtml(
          payment_method.toUpperCase()
        );
        const safeReference = escapeHtml(payment_reference);
        const safeTracking = escapeHtml(trackingCode);

        await transporter.sendMail({
          from: `"ADCreativePH Orders" <${gmailUser}>`,
          to: gmailUser,
          subject: `New Order Received - ${product.name}`,

          text: `
A new order has been submitted.

Customer: ${customer_name}
Email: ${customer_email}
Product: ${product.name}
Plan: ${selected_plan}
Amount: PHP ${actualAmount.toLocaleString("en-PH")}
Payment Method: ${payment_method.toUpperCase()}
Payment Reference: ${payment_reference}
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
                <tr>
                  <td style="padding:9px;border-bottom:1px solid #ddd"><b>Customer</b></td>
                  <td style="padding:9px;border-bottom:1px solid #ddd">${safeName}</td>
                </tr>
                <tr>
                  <td style="padding:9px;border-bottom:1px solid #ddd"><b>Email</b></td>
                  <td style="padding:9px;border-bottom:1px solid #ddd">${safeEmail}</td>
                </tr>
                <tr>
                  <td style="padding:9px;border-bottom:1px solid #ddd"><b>Product</b></td>
                  <td style="padding:9px;border-bottom:1px solid #ddd">${safeProduct}</td>
                </tr>
                <tr>
                  <td style="padding:9px;border-bottom:1px solid #ddd"><b>Plan</b></td>
                  <td style="padding:9px;border-bottom:1px solid #ddd">${safePlan}</td>
                </tr>
                <tr>
                  <td style="padding:9px;border-bottom:1px solid #ddd"><b>Amount</b></td>
                  <td style="padding:9px;border-bottom:1px solid #ddd">₱${actualAmount.toLocaleString("en-PH")}</td>
                </tr>
                <tr>
                  <td style="padding:9px;border-bottom:1px solid #ddd"><b>Payment</b></td>
                  <td style="padding:9px;border-bottom:1px solid #ddd">${safeMethod}</td>
                </tr>
                <tr>
                  <td style="padding:9px;border-bottom:1px solid #ddd"><b>Reference</b></td>
                  <td style="padding:9px;border-bottom:1px solid #ddd">${safeReference}</td>
                </tr>
                <tr>
                  <td style="padding:9px;border-bottom:1px solid #ddd"><b>Tracking Code</b></td>
                  <td style="padding:9px;border-bottom:1px solid #ddd">${safeTracking}</td>
                </tr>
              </table>

              <p style="margin-top:24px;color:#a16207;font-weight:bold">
                Order Status: PENDING
              </p>

              <p>Please review the order in your Admin Dashboard.</p>
            </div>
          `,
        });

        emailSent = true;
      } catch (emailError) {
        console.error(
          "Admin new order email error:",
          emailError
        );
      }
    } else {
      console.error(
        "Gmail environment variables are missing."
      );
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


import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/Lib/supabase/server";
import nodemailer from "nodemailer";

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  try {
    // VERIFY ADMIN
    const authClient = await createServerClient();
    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return jsonError("Unauthorized.", 401);
    }

    const { data: isAdmin, error: adminError } =
      await authClient.rpc("is_admin");

    if (adminError || !isAdmin) {
      return jsonError("Admin access required.", 403);
    }

    // VALIDATE REQUEST
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return jsonError("Invalid request.");
    }

    const orderId = String(body.order_id ?? "").trim();
    const hyperfollowUrl = String(body.hyperfollow_url ?? "").trim();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        orderId
      )
    ) {
      return jsonError("Invalid order ID.");
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(hyperfollowUrl);
    } catch {
      return jsonError("Please enter a valid HyperFollow URL.");
    }

    const hostname = parsedUrl.hostname.toLowerCase();

const isValidHyperFollow =
  hostname === "hyperfollow.com" ||
  hostname.endsWith(".hyperfollow.com") ||
  hostname === "distrokid.com" ||
  hostname.endsWith(".distrokid.com");

if (
  parsedUrl.protocol !== "https:" ||
  !isValidHyperFollow ||
  !parsedUrl.pathname.startsWith("/hyperfollow/")
) {
  return jsonError("Please enter a valid HTTPS HyperFollow link.");
}

    // VERIFY SERVER CONFIGURATION
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const gmailUser = process.env.GMAIL_USER;
    const gmailPassword = process.env.GMAIL_APP_PASSWORD;

    if (!supabaseUrl || !serviceKey || !gmailUser || !gmailPassword) {
      return jsonError("Server email or database configuration is missing.", 500);
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // LOAD ORDER
    const { data: order, error: orderError } = await supabase
      .from("music_release_orders")
      .select(
        "id, customer_name, customer_email, release_email, package_name, song_count, artist_identity, payment_status, delivery_status"
      )
      .eq("id", orderId)
      .maybeSingle();

    if (orderError || !order) {
      return jsonError("Music Release Only order not found.", 404);
    }

    if (String(order.payment_status).toLowerCase() !== "paid") {
      return jsonError("Payment must be approved before sending the release email.", 400);
    }

    const releaseEmail = String(order.release_email ?? "").trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(releaseEmail)) {
      return jsonError("The customer release email is missing or invalid.");
    }

    const artistIdentity = String(order.artist_identity ?? "");

    if (!["Donum Music", "Lyra Verse"].includes(artistIdentity)) {
      return jsonError("Please assign Donum Music or Lyra Verse before sending.");
    }

    // SAVE LINK BEFORE SENDING
    const { error: saveError } = await supabase
      .from("music_release_orders")
      .update({
        hyperfollow_url: parsedUrl.toString(),
      })
      .eq("id", orderId);

    if (saveError) {
      return jsonError("Could not save the HyperFollow link.", 500);
    }

    // SEND EMAIL
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: gmailUser,
        pass: gmailPassword,
      },
    });

    await transporter.sendMail({
      from: `"ADCreativePH" <${gmailUser}>`,
      to: releaseEmail,
      subject: "Your Music Release Link Is Ready – ADCreativePH",
      text: `Hello ${order.customer_name || "there"},

Your music release link is ready!

Artist: ${artistIdentity}
Package: ${order.package_name || "Music Release Only"}
Number of songs: ${Number(order.song_count || 0)}

Open your HyperFollow link:
${parsedUrl.toString()}

Thank you for choosing ADCreativePH!`,
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#333">
          <h2>Your Music Release Link Is Ready!</h2>
          <p>Hello ${String(order.customer_name || "there").replace(/[<>&"]/g, "")},</p>
          <p>Your music release link is ready.</p>
          <p><strong>Artist:</strong> ${artistIdentity}</p>
          <p><strong>Package:</strong> ${String(order.package_name || "Music Release Only").replace(/[<>&"]/g, "")}</p>
          <p><strong>Number of songs:</strong> ${Number(order.song_count || 0)}</p>
          <p>
            <a href="${parsedUrl.toString()}"
              style="display:inline-block;background:#db2777;color:#fff;padding:12px 20px;text-decoration:none;border-radius:8px">
              Open Your HyperFollow Link
            </a>
          </p>
          <p>Thank you for choosing ADCreativePH!</p>
        </div>
      `,
    });

    // MARK DELIVERED ONLY AFTER EMAIL SUCCESS
    const { error: updateError } = await supabase
      .from("music_release_orders")
      .update({
        delivery_status: "delivered",
        delivered_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId);

    if (updateError) {
      return NextResponse.json(
        {
          error:
            "Email was sent successfully, but the order delivery status could not be updated. Please check the order before retrying.",
          emailSent: true,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Release email sent successfully to ${releaseEmail}.`,
    });
  } catch (error) {
    console.error("Music release delivery error:", error);
    return jsonError("Failed to send the release email.", 500);
  }
}

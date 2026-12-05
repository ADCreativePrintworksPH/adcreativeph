
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/Lib/supabase/server";
import nodemailer from "nodemailer";
import { randomUUID } from "node:crypto";

const BUCKET = "digital-products";
const MAX_FILE_SIZE = 49 * 1024 * 1024;
const MAX_REQUEST_SIZE = 55 * 1024 * 1024;
const SIGNED_URL_EXPIRY = 7 * 24 * 60 * 60;

const ALLOWED_EXTENSIONS = ["mp3", "wav", "m4a", "aac", "flac"];

async function verifyAdmin() {
  const supabase = await createServerClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return false;

  const { data: isAdmin, error: adminError } =
    await supabase.rpc("is_admin");

  return !adminError && isAdmin === true;
}

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("Missing Supabase server environment variables.");
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function jsonError(message: string, status = 400) {
  return NextResponse.json(
    { success: false, error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

function isValidUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

function isValidEmail(value: string) {
  return (
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  );
}

function isValidDriveUrl(value: string) {
  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      (url.hostname === "drive.google.com" ||
        url.hostname === "docs.google.com")
    );
  } catch {
    return false;
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const replacements: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return replacements[character];
  });
}

function getContentType(extension: string) {
  const types: Record<string, string> = {
    mp3: "audio/mpeg",
    wav: "audio/wav",
    m4a: "audio/mp4",
    aac: "audio/aac",
    flac: "audio/flac",
  };

  return types[extension] || "application/octet-stream";
}

function hasValidAudioSignature(
  buffer: Buffer,
  extension: string
): boolean {
  switch (extension) {
    case "mp3": {
      if (
        buffer.length >= 10 &&
        buffer.subarray(0, 3).toString("ascii") === "ID3"
      ) {
        const size =
          ((buffer[6] & 0x7f) << 21) |
          ((buffer[7] & 0x7f) << 14) |
          ((buffer[8] & 0x7f) << 7) |
          (buffer[9] & 0x7f);

        const frameOffset = 10 + size;

        return (
          frameOffset + 1 < buffer.length &&
          buffer[frameOffset] === 0xff &&
          (buffer[frameOffset + 1] & 0xe0) === 0xe0
        );
      }

      return (
        buffer.length >= 2 &&
        buffer[0] === 0xff &&
        (buffer[1] & 0xe0) === 0xe0
      );
    }

    case "wav":
      return (
        buffer.length >= 12 &&
        (buffer.subarray(0, 4).toString("ascii") === "RIFF" ||
          buffer.subarray(0, 4).toString("ascii") === "RF64") &&
        buffer.subarray(8, 12).toString("ascii") === "WAVE"
      );

    case "m4a":
      return (
        buffer.length >= 12 &&
        buffer.subarray(4, 8).toString("ascii") === "ftyp"
      );

    case "aac":
      return (
        buffer.length >= 2 &&
        buffer[0] === 0xff &&
        (buffer[1] & 0xf6) === 0xf0
      );

    case "flac":
      return (
        buffer.length >= 4 &&
        buffer.subarray(0, 4).toString("ascii") === "fLaC"
      );

    default:
      return false;
  }
}

// CLEANUP UPLOADED AUDIO
async function removeUploadedAudio(
  supabase: any,
  filePath: string
) {
  const { error } = await supabase.storage
    .from(BUCKET)
    .remove([filePath]);

  if (error) {
    console.error("Uploaded audio cleanup error:", error);
  }
}

export async function POST(request: NextRequest) {
  try {
    // VERIFY ADMIN
    const authorized = await verifyAdmin();

    if (!authorized) {
      return jsonError("Unauthorized. Admin access required.", 401);
    }

    const supabase = getAdminClient();
    const contentType = request.headers.get("content-type") || "";

    // TUS RESUMABLE UPLOAD ACTIONS
    if (contentType.toLowerCase().includes("application/json")) {
      const parsedBody = await request.clone().json().catch(() => null);

      // PREPARE TUS UPLOAD
      if (
        parsedBody &&
        typeof parsedBody === "object" &&
        !Array.isArray(parsedBody) &&
        parsedBody.action === "prepare_upload"
      ) {
        const orderId =
          typeof parsedBody.order_id === "string"
            ? parsedBody.order_id.trim()
            : "";

        const originalName =
          typeof parsedBody.file_name === "string"
            ? parsedBody.file_name.trim()
            : "";

        const fileSize = parsedBody.file_size;

        const requestedType =
          typeof parsedBody.content_type === "string"
            ? parsedBody.content_type
            : "";

        const driveUrl =
          typeof parsedBody.google_drive_url === "string"
            ? parsedBody.google_drive_url.trim()
            : "";

        if (!isValidUuid(orderId)) {
          return jsonError("Invalid music order ID.");
        }

        if (
          !originalName ||
          originalName.length > 255 ||
          /[\\/]/.test(originalName)
        ) {
          return jsonError("Invalid audio file name.");
        }

        if (
          !Number.isInteger(fileSize) ||
          fileSize <= 0 ||
          fileSize > MAX_FILE_SIZE
        ) {
          return jsonError(
            "Audio file must be larger than 0 and no more than 49 MB."
          );
        }

        const extension =
          originalName.split(".").pop()?.toLowerCase() || "";

        if (!ALLOWED_EXTENSIONS.includes(extension)) {
          return jsonError(
            "Allowed audio formats: MP3, WAV, M4A, AAC, and FLAC."
          );
        }

        const allowedTypes = [
          "audio/mpeg",
          "audio/mp3",
          "audio/wav",
          "audio/x-wav",
          "audio/mp4",
          "audio/x-m4a",
          "audio/aac",
          "audio/flac",
          "application/octet-stream",
        ];

        if (requestedType && !allowedTypes.includes(requestedType)) {
          return jsonError("Unsupported audio content type.");
        }

        if (driveUrl.length > 2048) {
          return jsonError("Google Drive URL is too long.");
        }

        if (driveUrl && !isValidDriveUrl(driveUrl)) {
          return jsonError(
            "Please enter a valid Google Drive or Google Docs HTTPS link."
          );
        }

        const { data: order, error: orderError } = await supabase
          .from("music_orders")
          .select("id, payment_status")
          .eq("id", orderId)
          .maybeSingle();

        if (orderError) {
          console.error("Music order lookup error:", orderError);
          return jsonError("Unable to verify the music order.", 500);
        }

        if (!order) {
          return jsonError("Music order not found.", 404);
        }

        if (order.payment_status !== "paid") {
          return jsonError(
            "Approve the customer's payment before uploading the final audio."
          );
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

        if (!supabaseUrl) {
          return jsonError("Supabase URL is missing.", 500);
        }

        const projectRef = new URL(supabaseUrl).hostname.split(".")[0];

        if (!projectRef) {
          return jsonError("Invalid Supabase project URL.", 500);
        }

        const safeName = originalName
          .replace(/[^a-zA-Z0-9._-]/g, "_")
          .slice(-100);

        const filePath =
          `music-orders/${orderId}/${randomUUID()}-${safeName}`;

        const { data: signedUpload, error: signedError } =
          await supabase.storage
            .from(BUCKET)
            .createSignedUploadUrl(filePath);

        if (signedError || !signedUpload?.token) {
          console.error("TUS signed upload creation error:", signedError);
          return jsonError("Unable to prepare the audio upload.", 500);
        }

        // SAFE TUS TOKEN DIAGNOSTICS
        // NEVER LOG THE ACTUAL TOKEN OR SECRET KEY
        const tokenParts = signedUpload.token.split(".");

        let tokenClaims: Record<string, unknown> = {};
        let tokenHeader: Record<string, unknown> = {};

        try {
          if (tokenParts.length === 3) {
            tokenHeader = JSON.parse(
              Buffer.from(tokenParts[0], "base64url").toString("utf8")
            );

            tokenClaims = JSON.parse(
              Buffer.from(tokenParts[1], "base64url").toString("utf8")
            );
          }
        } catch {
          console.error(
            "[TUS TOKEN CHECK] Unable to decode token."
          );
        }

        console.log("[TUS TOKEN CHECK]", {
          tokenType: typeof signedUpload.token,
          tokenLength: signedUpload.token.length,
          tokenSegments: tokenParts.length,
          algorithm: tokenHeader.alg,
          tokenClaimNames: Object.keys(tokenClaims),
          issuer: tokenClaims.iss,
          projectRef: tokenClaims.ref,
          expiresAt: tokenClaims.exp,
          projectHost: new URL(supabaseUrl).hostname,
          storageHost: `${projectRef}.storage.supabase.co`,
        });

        return NextResponse.json(
          {
            success: true,
            token: signedUpload.token,
            path: filePath,
            endpoint: `https://${projectRef}.storage.supabase.co/storage/v1/upload/resumable`,
            bucket: BUCKET,
            content_type: getContentType(extension),
            file_size: fileSize,
            file_name: originalName,
            google_drive_url: driveUrl,
          },
          {
            headers: { "Cache-Control": "no-store" },
          }
        );
      }

      // COMPLETE AND VERIFY TUS UPLOAD
      if (
        parsedBody &&
        typeof parsedBody === "object" &&
        !Array.isArray(parsedBody) &&
        parsedBody.action === "complete_upload"
      ) {
        const orderId =
          typeof parsedBody.order_id === "string"
            ? parsedBody.order_id.trim()
            : "";

        const filePath =
          typeof parsedBody.path === "string"
            ? parsedBody.path.trim()
            : "";

        const originalName =
          typeof parsedBody.file_name === "string"
            ? parsedBody.file_name.trim()
            : "";

        const fileSize = parsedBody.file_size;

        const requestedType =
          typeof parsedBody.content_type === "string"
            ? parsedBody.content_type
            : "";

        const driveUrl =
          typeof parsedBody.google_drive_url === "string"
            ? parsedBody.google_drive_url.trim()
            : "";

        if (!isValidUuid(orderId)) {
          return jsonError("Invalid music order ID.");
        }

        const prefix = `music-orders/${orderId}/`;

        if (
          !filePath.startsWith(prefix) ||
          filePath.length > 512 ||
          filePath.includes("..") ||
          filePath.includes("\\")
        ) {
          return jsonError("Invalid audio upload path.");
        }

        if (
          !originalName ||
          originalName.length > 255 ||
          /[\\/]/.test(originalName)
        ) {
          return jsonError("Invalid audio file name.");
        }

        if (
          !Number.isInteger(fileSize) ||
          fileSize <= 0 ||
          fileSize > MAX_FILE_SIZE
        ) {
          return jsonError("Invalid audio file size.");
        }

        if (driveUrl.length > 2048) {
          return jsonError("Google Drive URL is too long.");
        }

        if (driveUrl && !isValidDriveUrl(driveUrl)) {
          return jsonError("Invalid Google Drive URL.");
        }

        const extension =
          originalName.split(".").pop()?.toLowerCase() || "";

        if (!ALLOWED_EXTENSIONS.includes(extension)) {
          return jsonError("Unsupported audio format.");
        }

        const expectedType = getContentType(extension);

        if (requestedType !== expectedType) {
          return jsonError(
            "Audio content type does not match the file."
          );
        }

        const { data: order, error: orderError } = await supabase
          .from("music_orders")
          .select("id, payment_status")
          .eq("id", orderId)
          .maybeSingle();

        if (orderError) {
          console.error("Music order lookup error:", orderError);
          return jsonError("Unable to verify the music order.", 500);
        }

        if (!order) {
          return jsonError("Music order not found.", 404);
        }

        if (order.payment_status !== "paid") {
          return jsonError(
            "The order must be paid before delivery."
          );
        }

        const folder = filePath.slice(0, filePath.lastIndexOf("/"));
        const objectName = filePath.slice(filePath.lastIndexOf("/") + 1);

        const { data: files, error: listError } = await supabase.storage
          .from(BUCKET)
          .list(folder, {
            search: objectName,
          });

        if (listError) {
          console.error("Audio storage lookup error:", listError);
          return jsonError(
            "Unable to verify the uploaded audio.",
            500
          );
        }

        const uploadedFile = files?.find(
          (item) => item.name === objectName
        );

        if (!uploadedFile) {
          return jsonError("Uploaded audio file was not found.", 404);
        }

        const actualSize = Number(uploadedFile.metadata?.size);

        if (
          !Number.isFinite(actualSize) ||
          actualSize !== fileSize
        ) {
          await removeUploadedAudio(supabase, filePath);

          return jsonError(
            "Uploaded audio file size does not match."
          );
        }

        // VERIFY AUDIO SIGNATURE USING A LIMITED RANGE REQUEST
        let audioBuffer: Buffer;

        try {
          const { data: signedData, error: signedError } =
            await supabase.storage
              .from(BUCKET)
              .createSignedUrl(filePath, 60);

          if (signedError || !signedData?.signedUrl) {
            console.error("Audio verification URL error:", signedError);

            await removeUploadedAudio(supabase, filePath);

            return jsonError(
              "Unable to verify the audio content.",
              500
            );
          }

          const audioResponse = await fetch(signedData.signedUrl, {
            headers: {
              Range: "bytes=0-1048575",
            },
            cache: "no-store",
          });

          if (audioResponse.status !== 206) {
            console.error(
              "Audio range verification failed:",
              audioResponse.status
            );

            await removeUploadedAudio(supabase, filePath);

            return jsonError(
              "Unable to safely verify the uploaded audio.",
              500
            );
          }

          audioBuffer = Buffer.from(
            await audioResponse.arrayBuffer()
          );

          if (
            audioBuffer.length === 0 ||
            audioBuffer.length > 1024 * 1024 + 1
          ) {
            await removeUploadedAudio(supabase, filePath);

            return jsonError(
              "The uploaded audio verification data is invalid."
            );
          }
        } catch (verificationError) {
          console.error(
            "Audio verification request error:",
            verificationError
          );

          await removeUploadedAudio(supabase, filePath);

          return jsonError(
            "Unable to safely verify the uploaded audio.",
            500
          );
        }

        if (!hasValidAudioSignature(audioBuffer, extension)) {
          await removeUploadedAudio(supabase, filePath);

          return jsonError(
            "The uploaded file does not match the selected audio format."
          );
        }

        // SAVE VERIFIED AUDIO DETAILS
        const updateData: Record<string, string> = {
          audio_file_path: filePath,
          audio_file_name: originalName.slice(0, 255),
          delivery_status: "ready",
        };

        if (driveUrl) {
          updateData.google_drive_url = driveUrl;
        }

        const {
          data: updatedOrder,
          error: updateError,
        } = await supabase
          .from("music_orders")
          .update(updateData)
          .eq("id", orderId)
          .eq("payment_status", "paid")
          .select("*")
          .maybeSingle();

        if (updateError || !updatedOrder) {
          console.error(
            "Music delivery database update error:",
            updateError
          );

          await removeUploadedAudio(supabase, filePath);

          return jsonError(
            "Could not save delivery details. Please try again.",
            500
          );
        }

        return NextResponse.json(
          {
            success: true,
            message: "Final audio uploaded and verified successfully.",
            order: updatedOrder,
          },
          {
            headers: { "Cache-Control": "no-store" },
          }
        );
      }
    }

    // LEGACY MULTIPART UPLOAD
    if (contentType.toLowerCase().includes("multipart/form-data")) {
      const contentLength = Number(
        request.headers.get("content-length") || 0
      );

      if (
        contentLength > 0 &&
        contentLength > MAX_REQUEST_SIZE
      ) {
        return jsonError(
          "The upload request is too large. Maximum audio file size is 49 MB.",
          413
        );
      }

      const formData = await request.formData();

      const orderId = String(
        formData.get("order_id") || ""
      ).trim();

      const file = formData.get("file");

      const driveUrl = String(
        formData.get("google_drive_url") || ""
      ).trim();

      if (!isValidUuid(orderId)) {
        return jsonError("Invalid music order ID.");
      }

      if (driveUrl.length > 2048) {
        return jsonError("Google Drive URL is too long.");
      }

      if (
        !file ||
        typeof file === "string" ||
        !("arrayBuffer" in file)
      ) {
        return jsonError("Please select an audio file.");
      }

      const audioFile = file as File;

      if (
        audioFile.size <= 0 ||
        audioFile.size > MAX_FILE_SIZE
      ) {
        return jsonError(
          "Audio file must be larger than 0 and no more than 49 MB."
        );
      }

      const originalName = audioFile.name || "audio";
      const extension =
        originalName.split(".").pop()?.toLowerCase() || "";

      if (!ALLOWED_EXTENSIONS.includes(extension)) {
        return jsonError(
          "Allowed audio formats: MP3, WAV, M4A, AAC, and FLAC."
        );
      }

      const allowedTypes = [
        "audio/mpeg",
        "audio/mp3",
        "audio/wav",
        "audio/x-wav",
        "audio/mp4",
        "audio/x-m4a",
        "audio/aac",
        "audio/flac",
        "application/octet-stream",
      ];

      if (
        audioFile.type &&
        !allowedTypes.includes(audioFile.type)
      ) {
        return jsonError(
          "The selected file does not appear to be a supported audio file."
        );
      }

      if (driveUrl && !isValidDriveUrl(driveUrl)) {
        return jsonError(
          "Please enter a valid Google Drive or Google Docs HTTPS link."
        );
      }

      const { data: order, error: orderError } = await supabase
        .from("music_orders")
        .select("id, payment_status")
        .eq("id", orderId)
        .maybeSingle();

      if (orderError) {
        console.error("Music order lookup error:", orderError);
        return jsonError("Unable to verify the music order.", 500);
      }

      if (!order) {
        return jsonError("Music order not found.", 404);
      }

      if (order.payment_status !== "paid") {
        return jsonError(
          "Approve the customer's payment before uploading the final audio."
        );
      }

      const buffer = Buffer.from(
        await audioFile.arrayBuffer()
      );

      if (!hasValidAudioSignature(buffer, extension)) {
        return jsonError(
          "The uploaded file does not match the selected audio format."
        );
      }

      const safeName = originalName
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(-100);

      const filePath =
        `music-orders/${orderId}/${randomUUID()}-${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(filePath, buffer, {
          contentType: getContentType(extension),
          upsert: false,
        });

      if (uploadError) {
        console.error("Music audio upload error:", uploadError);

        return jsonError(
          "Audio upload failed. Please try again.",
          500
        );
      }

      const updateData: Record<string, string> = {
        audio_file_path: filePath,
        audio_file_name: originalName.slice(0, 255),
        delivery_status: "ready",
      };

      if (driveUrl) {
        updateData.google_drive_url = driveUrl;
      }

      const {
        data: updatedOrder,
        error: updateError,
      } = await supabase
        .from("music_orders")
        .update(updateData)
        .eq("id", orderId)
        .eq("payment_status", "paid")
        .select("*")
        .maybeSingle();

      if (updateError || !updatedOrder) {
        console.error(
          "Music delivery database update error:",
          updateError
        );

        await removeUploadedAudio(supabase, filePath);

        return jsonError(
          "Could not save delivery details. Please verify the order and try again.",
          500
        );
      }

      return NextResponse.json(
        {
          success: true,
          message: "Audio uploaded successfully.",
          order: updatedOrder,
        },
        {
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    // SAVE GOOGLE DRIVE LINK OR SEND DELIVERY EMAIL
    let body: Record<string, unknown>;

    try {
      const parsedBody: unknown = await request.json();

      if (
        !parsedBody ||
        typeof parsedBody !== "object" ||
        Array.isArray(parsedBody)
      ) {
        return jsonError("Invalid request body.");
      }

      body = parsedBody as Record<string, unknown>;
    } catch {
      return jsonError("Invalid JSON request.", 400);
    }

    const action =
      typeof body.action === "string" ? body.action : "";

    const orderId =
      typeof body.order_id === "string"
        ? body.order_id.trim()
        : "";

    if (!isValidUuid(orderId)) {
      return jsonError("Invalid music order ID.");
    }

    const { data: order, error: orderError } = await supabase
      .from("music_orders")
      .select("*")
      .eq("id", orderId)
      .maybeSingle();

    if (orderError) {
      console.error("Music order lookup error:", orderError);
      return jsonError("Unable to verify the music order.", 500);
    }

    if (!order) {
      return jsonError("Music order not found.", 404);
    }

    if (order.payment_status !== "paid") {
      return jsonError("Approve the customer's payment first.");
    }

    // SAVE GOOGLE DRIVE LINK
    if (action === "save_drive") {
      const driveUrl =
        typeof body.google_drive_url === "string"
          ? body.google_drive_url.trim()
          : "";

      if (
        driveUrl.length > 2048 ||
        !isValidDriveUrl(driveUrl)
      ) {
        return jsonError(
          "Please enter a valid Google Drive or Google Docs HTTPS link."
        );
      }

      const {
        data: updatedOrder,
        error: updateError,
      } = await supabase
        .from("music_orders")
        .update({
          google_drive_url: driveUrl,
          delivery_status: order.audio_file_path
            ? "ready"
            : "not_sent",
        })
        .eq("id", orderId)
        .eq("payment_status", "paid")
        .select("*")
        .maybeSingle();

      if (updateError || !updatedOrder) {
        console.error("Google Drive update error:", updateError);

        return jsonError(
          "Could not save the Google Drive link.",
          500
        );
      }

      return NextResponse.json(
        {
          success: true,
          message: "Google Drive link saved.",
          order: updatedOrder,
        },
        {
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    // SEND OR RESEND DELIVERY EMAIL
    if (action === "send") {
      if (!order.audio_file_path) {
        return jsonError("Upload the final audio file first.");
      }

      const expectedAudioPrefix = `music-orders/${orderId}/`;

      if (
        typeof order.audio_file_path !== "string" ||
        !order.audio_file_path.startsWith(expectedAudioPrefix) ||
        order.audio_file_path.includes("..") ||
        order.audio_file_path.includes("\\")
      ) {
        return jsonError("Invalid audio file path.", 400);
      }

      const emailUser = process.env.GMAIL_USER;
      const emailPassword = process.env.GMAIL_APP_PASSWORD;

      if (!emailUser || !emailPassword) {
        console.error("Gmail environment variables are missing.");

        return jsonError(
          "Email settings are missing from the server environment.",
          500
        );
      }

      const customerName = String(
        order.customer_name || "Customer"
      );

      const customerEmail = String(
        order.customer_email || ""
      ).trim();

      const songTitle = String(
        order.song_title || "Your AI Music Order"
      );

      const packageName = String(
        order.package_name || "AI Music Service"
      );

      if (!isValidEmail(customerEmail)) {
        return jsonError(
          "The order does not have a valid customer email address."
        );
      }

      const {
        data: signedData,
        error: signedError,
      } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(
          order.audio_file_path,
          SIGNED_URL_EXPIRY
        );

      if (signedError || !signedData?.signedUrl) {
        console.error("Music signed URL error:", signedError);

        return jsonError(
          "Could not create the secure audio download link.",
          500
        );
      }

      // GOOGLE DRIVE IS OPTIONAL
      const driveUrl =
        typeof order.google_drive_url === "string" &&
        isValidDriveUrl(order.google_drive_url)
          ? order.google_drive_url
          : "";

      const safeCustomerName = escapeHtml(customerName);
      const safeSongTitle = escapeHtml(songTitle);
      const safePackageName = escapeHtml(packageName);
      const safeAudioUrl = escapeHtml(signedData.signedUrl);

      const safeDriveUrl = driveUrl
        ? escapeHtml(driveUrl)
        : "";

      const driveHtml = driveUrl
        ? `
          <div style="padding:18px;background:#fdf2f8;border-radius:12px;margin:20px 0">
            <h3>Option 2: Google Drive</h3>
            <p>
              <a href="${safeDriveUrl}">
                Open your audio in Google Drive
              </a>
            </p>
          </div>
        `
        : "";

      const driveText = driveUrl
        ? [
            "",
            "OPTION 2 - Google Drive:",
            driveUrl,
          ]
        : [];

      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: emailUser,
          pass: emailPassword,
        },
      });

      await transporter.sendMail({
        from: `"ADCreativePH" <${emailUser}>`,
        to: customerEmail,
        subject: "Your AI Music Delivery - ADCreativePH",
        text: [
          `Hi ${customerName},`,
          "",
          "Your AI Music order is ready!",
          `Song: ${songTitle}`,
          `Package: ${packageName}`,
          "",
          "OPTION 1 - Download from ADCreativePH (link expires in 7 days):",
          signedData.signedUrl,
          ...driveText,
          "",
          "Thank you for choosing ADCreativePH!",
        ].join("\n"),
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#18352c;line-height:1.6">
            <h2 style="color:#047857">Your AI Music is Ready!</h2>

            <p>Hi ${safeCustomerName},</p>

            <p>
              Your AI Music order has been completed.
              You can access your audio using the download option below.
            </p>

            <p>
              <strong>Song:</strong> ${safeSongTitle}<br/>
              <strong>Package:</strong> ${safePackageName}
            </p>

            <div style="padding:18px;background:#ecfdf5;border-radius:12px;margin:20px 0">
              <h3>Option 1: ADCreativePH Secure Download</h3>

              <p>This download link is valid for 7 days.</p>

              <p>
                <a
                  href="${safeAudioUrl}"
                  style="display:inline-block;background:#047857;color:white;padding:12px 20px;border-radius:8px;text-decoration:none"
                >
                  Download Your Audio
                </a>
              </p>
            </div>

            ${driveHtml}

            <p>
              Thank you for choosing <strong>ADCreativePH</strong>!
            </p>
          </div>
        `,
      });

      const {
        data: updatedOrder,
        error: updateError,
      } = await supabase
        .from("music_orders")
        .update({
          delivery_status: "sent",
          delivered_at: new Date().toISOString(),
        })
        .eq("id", orderId)
        .eq("payment_status", "paid")
        .select("*")
        .maybeSingle();

      if (updateError || !updatedOrder) {
        console.error(
          "Delivery status update error after email:",
          updateError
        );

        return jsonError(
          "The email was sent, but the delivery status could not be updated. Check the order before sending again.",
          500
        );
      }

      return NextResponse.json(
        {
          success: true,
          message: "Delivery email sent successfully.",
          order: updatedOrder,
        },
        {
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    return jsonError("Invalid delivery action.");
  } catch (error) {
    console.error("AI Music delivery API error:", error);

    return jsonError(
      "An unexpected server error occurred. Please try again.",
      500
    );
  }
}

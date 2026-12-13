
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/Lib/supabase/server";

const BUCKET = "music-release-audio";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_REQUEST_SIZE = 20 * 1024;

const ALLOWED_EXTENSIONS = ["mp3", "wav", "m4a", "aac", "flac"];

const MIME_TYPES: Record<string, string[]> = {
  mp3: ["audio/mpeg"],
  wav: ["audio/wav", "audio/x-wav"],
  m4a: ["audio/mp4"],
  aac: ["audio/aac"],
  flac: ["audio/flac"],
};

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

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Missing Supabase server configuration.");
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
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

        const offset = 10 + size;

        return (
          offset + 1 < buffer.length &&
          buffer[offset] === 0xff &&
          (buffer[offset + 1] & 0xe0) === 0xe0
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

export async function POST(request: NextRequest) {
  try {
    const contentLength = Number(
      request.headers.get("content-length") || 0
    );

    if (contentLength > MAX_REQUEST_SIZE) {
      return jsonError("Request is too large.", 413);
    }

    const contentType = request.headers.get("content-type") || "";

    if (!contentType.toLowerCase().includes("application/json")) {
      return jsonError("Invalid request content type.", 415);
    }

    const rawBody = await request.text();

    if (
      new TextEncoder().encode(rawBody).byteLength >
      MAX_REQUEST_SIZE
    ) {
      return jsonError("Request is too large.", 413);
    }

    let body: any;

    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonError("Invalid JSON request.");
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return jsonError("Invalid request.");
    }

    // AUTHENTICATE CUSTOMER
    const authClient = await createServerClient();

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return jsonError("Please log in first.", 401);
    }

    if (!user.email_confirmed_at) {
      return jsonError(
        "Please verify your email before uploading audio.",
        403
      );
    }

    const action =
      typeof body.action === "string" ? body.action : "";

    const orderId =
      typeof body.order_id === "string"
        ? body.order_id.trim()
        : "";

    const trackNumber = body.track_number;

    if (!isValidUuid(orderId)) {
      return jsonError("Invalid Music Release order ID.");
    }

    if (
      !Number.isInteger(trackNumber) ||
      trackNumber < 1 ||
      trackNumber > 12
    ) {
      return jsonError("Invalid track number.");
    }

    const supabase = getAdminClient();

    // VERIFY ORDER OWNERSHIP
    const { data: order, error: orderError } = await supabase
      .from("music_release_orders")
      .select("id, user_id, song_count, payment_status, status")
      .eq("id", orderId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (orderError) {
      console.error("Music Release order lookup error:", orderError);
      return jsonError("Unable to verify your order.", 500);
    }

  if (!order) {
  return jsonError("Music Release order not found.", 404);
}

if (order.song_count !== 1) {
  return jsonError(
    "Orders with multiple songs must use a Google Drive folder link.",
    403
  );
}

    if (
      order.status === "rejected" ||
      order.payment_status === "rejected"
    ) {
      return jsonError("This order is no longer available.", 403);
    }

    // VERIFY TRACK OWNERSHIP
    const { data: track, error: trackError } = await supabase
      .from("music_release_tracks")
      .select(
        "id, order_id, track_number, audio_file_path, audio_file_name"
      )
      .eq("order_id", orderId)
      .eq("track_number", trackNumber)
      .maybeSingle();

    if (trackError) {
      console.error("Music Release track lookup error:", trackError);
      return jsonError("Unable to verify track information.", 500);
    }

    if (!track) {
      return jsonError("Track not found in this order.", 404);
    }

    if (!track.audio_file_name || !track.audio_file_path) {
  return jsonError(
    "Direct audio upload is only available for single-song orders.",
    403
  );
}

const extension =
  track.audio_file_name.split(".").pop()?.toLowerCase() || "";

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      return jsonError("Unsupported audio file extension.");
    }

    const expectedPrefix =
      `music-release-orders/${orderId}/tracks/${trackNumber}/`;

    if (
      !track.audio_file_path.startsWith(expectedPrefix) ||
      !track.audio_file_path.endsWith(`.${extension}`)
    ) {
      return jsonError("Invalid server audio path.", 403);
    }

    // PREPARE SIGNED TUS UPLOAD
    if (action === "prepare_upload") {
      const fileSize = body.file_size;

      const requestedName =
        typeof body.file_name === "string"
          ? body.file_name.trim()
          : "";

      const requestedType =
        typeof body.content_type === "string"
          ? body.content_type.trim().toLowerCase()
          : "";

      if (
        !Number.isInteger(fileSize) ||
        fileSize <= 0 ||
        fileSize > MAX_FILE_SIZE
      ) {
        return jsonError(
          "Audio file must be larger than 0 and no more than 50 MB."
        );
      }

      if (
        !requestedName ||
        requestedName !== track.audio_file_name
      ) {
        return jsonError(
          "The selected audio file does not match the saved track."
        );
      }

      if (!MIME_TYPES[extension].includes(requestedType)) {
        return jsonError("Unsupported audio content type.");
      }

      const { data: signedUpload, error: signedError } =
        await supabase.storage
          .from(BUCKET)
          .createSignedUploadUrl(track.audio_file_path, {
  upsert: false,
});

      if (signedError || !signedUpload) {
        console.error("Music Release signed upload error:", signedError);
        return jsonError(
          "Unable to prepare secure audio upload.",
          500
        );
      }

      const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;

const storageHost = new URL(projectUrl).hostname.replace(
  ".supabase.co",
  ".storage.supabase.co"
);

const endpoint =
  `https://${storageHost}/storage/v1/upload/resumable`;
      return NextResponse.json(
        {
          success: true,
          action: "prepare_upload",
          token: signedUpload.token,
          endpoint,
          bucket: BUCKET,
          path: track.audio_file_path,
          content_type: requestedType,
          file_size: fileSize,
          file_name: track.audio_file_name,
          track_number: track.track_number,
        },
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    // VERIFY COMPLETED UPLOAD
    if (action === "complete_upload") {
      const fileSize = body.file_size;

      if (
        !Number.isInteger(fileSize) ||
        fileSize <= 0 ||
        fileSize > MAX_FILE_SIZE
      ) {
        return jsonError("Invalid audio file size.");
      }

      const folder =
        `music-release-orders/${orderId}/tracks/${trackNumber}`;

      const { data: files, error: listError } =
        await supabase.storage
          .from(BUCKET)
          .list(folder, {
            limit: 100,
            search: track.audio_file_path.split("/").pop(),
          });

      if (listError) {
        console.error("Music Release storage lookup error:", listError);
        return jsonError(
          "Unable to verify uploaded audio.",
          500
        );
      }

      const objectName = track.audio_file_path.split("/").pop();

      const uploadedFile = files?.find(
        (file: any) => file.name === objectName
      );

      if (!uploadedFile) {
        return jsonError(
          "Audio upload was not found. Please upload the track again.",
          404
        );
      }

      const actualSize = Number(uploadedFile.metadata?.size);

      if (
        !Number.isFinite(actualSize) ||
        actualSize <= 0 ||
        actualSize > MAX_FILE_SIZE ||
        actualSize !== fileSize
      ) {
        await supabase.storage
          .from(BUCKET)
          .remove([track.audio_file_path]);

        return jsonError(
          "Uploaded audio size does not match the selected file."
        );
      }

      // DOWNLOAD ONLY THE FIRST 1 MB FOR SIGNATURE VALIDATION
      const { data: signedFile, error: signedFileError } =
        await supabase.storage
          .from(BUCKET)
          .createSignedUrl(track.audio_file_path, 60);

      if (signedFileError || !signedFile?.signedUrl) {
        return jsonError(
          "Unable to inspect uploaded audio.",
          500
        );
      }

      const audioResponse = await fetch(signedFile.signedUrl, {
        headers: {
          Range: "bytes=0-1048575",
        },
        cache: "no-store",
      });

      if (
        !audioResponse.ok ||
        (audioResponse.status !== 206 &&
          !(audioResponse.status === 200 && actualSize <= 1048576))
      ) {
        return jsonError(
          "Unable to validate uploaded audio file.",
          422
        );
      }

      const audioBuffer = Buffer.from(
        await audioResponse.arrayBuffer()
      );

      if (
        audioBuffer.length > 1048577 ||
        !hasValidAudioSignature(audioBuffer, extension)
      ) {
        await supabase.storage
          .from(BUCKET)
          .remove([track.audio_file_path]);

        return jsonError(
          "The uploaded file does not appear to be a valid audio file.",
          422
        );
      }

      return NextResponse.json(
        {
          success: true,
          action: "complete_upload",
          message: "Audio upload verified successfully.",
          order_id: orderId,
          track_id: track.id,
          track_number: trackNumber,
          file_name: track.audio_file_name,
          file_size: actualSize,
        },
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    return jsonError("Unsupported upload action.");
  } catch (error) {
    console.error("Music Release upload error:", error);

    return jsonError(
      "An unexpected error occurred during audio upload.",
      500
    );
  }
}


import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";
import { createClient as createServerClient } from "@/Lib/supabase/server";

const BUCKET = "music-release-audio";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_REQUEST_SIZE = 1024 * 1024;

const PACKAGES: Record<string, { songs: number; price: number }> = {
  "1 Song": { songs: 1, price: 250 },
  "3 Songs": { songs: 3, price: 699 },
  "5 Songs": { songs: 5, price: 999 },
  "8 Songs": { songs: 8, price: 1499 },
  "10 Songs": { songs: 10, price: 1799 },
  "12 Songs": { songs: 12, price: 1999 },
};

const EXTENSIONS = ["mp3", "wav", "m4a", "aac", "flac"];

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

function cleanText(value: unknown, maxLength = 500): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function validDate(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;

  const date = value.trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }

  const parsed = new Date(`${date}T00:00:00.000Z`);

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    return null;
  }

  return date;
}

function getExtension(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase() || "";
}

function sanitizeFileName(fileName: string): string {
  return fileName
    .replace(/[\\/]/g, "")
    .replace(/[^\w.\-() ]/g, "_")
    .trim()
    .slice(0, 180);
}

function isValidGoogleDriveFolderUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      url.hostname === "drive.google.com" &&
      /^\/drive\/folders\/[A-Za-z0-9_-]+\/?$/.test(url.pathname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase server configuration.");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function POST(request: NextRequest) {
  let createdOrderId: string | null = null;

  try {
    const contentLength = Number(
      request.headers.get("content-length") || 0
    );

    if (contentLength > MAX_REQUEST_SIZE) {
      return jsonError("Order request is too large.", 413);
    }

    const rawBody = await request.text();

    if (
      new TextEncoder().encode(rawBody).byteLength >
      MAX_REQUEST_SIZE
    ) {
      return jsonError("Order request is too large.", 413);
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
      return jsonError("Invalid order information.");
    }

    // VERIFIED CUSTOMER AUTHENTICATION
    const authClient = await createServerClient();

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return jsonError("Please log in before placing an order.", 401);
    }

    if (!user.email || !user.email_confirmed_at) {
      return jsonError(
        "Please verify your email address before ordering.",
        403
      );
    }

    // PACKAGE VALIDATION
    const packageName = cleanText(body.package_name, 30);
    const selectedPackage = PACKAGES[packageName];

    if (!selectedPackage) {
      return jsonError("Invalid music release package.");
    }

    const isSingleSong = selectedPackage.songs === 1;

    // GOOGLE DRIVE FOLDER VALIDATION FOR MULTI-SONG ORDERS
    const googleDriveUrl = cleanText(body.google_drive_url, 2048);

    if (!isSingleSong) {
      if (!googleDriveUrl || !isValidGoogleDriveFolderUrl(googleDriveUrl)) {
        return jsonError(
          "Please provide a valid Google Drive folder link."
        );
      }
    } else if (googleDriveUrl) {
      return jsonError(
        "Single-song orders must upload their audio directly."
      );
    }

    
    // ROYALTY OPTION
    const royaltyOption = cleanText(body.royalty_option, 50);

    if (royaltyOption !== "client_95_adcreative_5") {
      return jsonError("Invalid royalty-sharing option.");
    }

    // REQUIRED ROYALTY AGREEMENT
    if (body.terms_accepted !== true) {
      return jsonError(
        "You must accept the 95% Client / 5% ADCreativePH royalty agreement."
      );
    }


    // CUSTOMER DETAILS
    const customerName = cleanText(body.customer_name, 150);
    const customerPhone = cleanText(body.customer_phone, 40);

    if (customerName.length < 2) {
      return jsonError("Please enter your complete customer name.");
    }

    const customerEmail = user.email.trim().toLowerCase();
const releaseEmail = cleanText(body.release_email, 254).toLowerCase();

if (
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(releaseEmail)
) {
  return jsonError("Please enter a valid release contact email.");
}

    // ARTWORK REFERENCE VALIDATION
    const artworkReferenceUrls = body.artwork_reference_urls ?? [];

    if (
      !Array.isArray(artworkReferenceUrls) ||
      artworkReferenceUrls.length > 5 ||
      artworkReferenceUrls.some(
        (url: unknown) =>
          typeof url !== "string" ||
          url.length > 2048 ||
          !/^https?:\/\//i.test(url)
      )
    ) {
      return jsonError("Invalid artwork reference URLs.");
    }

    // TRACK VALIDATION
    if (
      !Array.isArray(body.tracks) ||
      body.tracks.length !== selectedPackage.songs
    ) {
      return jsonError(
        `This package requires exactly ${selectedPackage.songs} track(s).`
      );
    }

    const trackRows: any[] = [];

    for (let index = 0; index < body.tracks.length; index++) {
      const track = body.tracks[index];

      if (
        !track ||
        typeof track !== "object" ||
        Array.isArray(track)
      ) {
        return jsonError(`Invalid information for track ${index + 1}.`);
      }

      const songTitle = cleanText(track.song_title, 200);
      const genre = cleanText(track.genre, 100);
      const language = cleanText(track.language, 100);
      const songwriterNames = cleanText(track.songwriter_names, 500);

      if (!songTitle) {
        return jsonError(`Track ${index + 1}: Song title is required.`);
      }

      if (!genre) {
        return jsonError(`Track ${index + 1}: Genre is required.`);
      }

      if (!language) {
        return jsonError(`Track ${index + 1}: Language is required.`);
      }

      if (!songwriterNames) {
        return jsonError(
          `Track ${index + 1}: Songwriter name is required.`
        );
      }

      let safeFileName: string | null = null;
      let extension: string | null = null;

      // DIRECT AUDIO UPLOAD ONLY FOR ONE SONG
      if (isSingleSong) {
        const fileName = cleanText(track.file_name, 255);
        const fileSize = track.file_size;
        const contentType = cleanText(track.content_type, 100).toLowerCase();

        if (
          !fileName ||
          fileName.length > 255 ||
          /[\\/]/.test(fileName)
        ) {
          return jsonError(
            `Track ${index + 1}: Invalid audio file name.`
          );
        }

        if (
          !Number.isInteger(fileSize) ||
          fileSize <= 0 ||
          fileSize > MAX_FILE_SIZE
        ) {
          return jsonError(
            "Audio file must be larger than 0 and no more than 50 MB."
          );
        }

        extension = getExtension(fileName);

        if (!EXTENSIONS.includes(extension)) {
          return jsonError(
            "Only MP3, WAV, M4A, AAC, and FLAC files are accepted."
          );
        }

        if (!MIME_TYPES[extension].includes(contentType)) {
          return jsonError("Invalid audio content type.");
        }

        safeFileName = sanitizeFileName(fileName);

        if (!safeFileName) {
          return jsonError("Invalid audio file name.");
        }
      }

      const targetReleaseDate =
        track.target_release_date == null ||
        track.target_release_date === ""
          ? null
          : validDate(track.target_release_date);

      if (
        track.target_release_date &&
        !targetReleaseDate
      ) {
        return jsonError(
          `Track ${index + 1}: Invalid target release date.`
        );
      }

      trackRows.push({
        track_number: index + 1,
        song_title: songTitle,
        version: cleanText(track.version, 100) || null,
        genre,
        language,
        is_explicit: track.is_explicit === true,
        target_release_date: targetReleaseDate,
        previous_release_info:
          cleanText(track.previous_release_info, 1000) || null,
        songwriter_names: songwriterNames,
        composer_names:
          cleanText(track.composer_names, 500) || null,
        lyricist_names:
          cleanText(track.lyricist_names, 500) || null,
        producer_credits:
          cleanText(track.producer_credits, 500) || null,
        other_credits:
          cleanText(track.other_credits, 1000) || null,
        featured_artist:
          cleanText(track.featured_artist, 200) || null,
        audio_file_name: safeFileName,
        lyrics: cleanText(track.lyrics, 20000) || null,
        artwork_brief:
          cleanText(track.artwork_brief, 2000) || null,
        _extension: extension,
      });
    }

    // TERMS ACCEPTANCE
    if (body.terms_accepted !== true) {
      return jsonError(
        "You must accept the Music Release Only terms before ordering."
      );
    }

    const artworkBrief = cleanText(body.artwork_brief, 3000);

    // SERVER-SIDE ORDER CREATION
    const supabase = getAdminClient();

    const { data: order, error: orderError } = await supabase
      .from("music_release_orders")
.insert({
  user_id: user.id,
  customer_name: customerName,
  customer_email: customerEmail,
  release_email: releaseEmail,
  customer_phone: customerPhone || null,
  artist_identity: "Pending Assignment",
  package_name: packageName,
  song_count: selectedPackage.songs,
  package_price: selectedPackage.price,
  royalty_option: royaltyOption,
  artwork_brief: artworkBrief || null,
  artwork_reference_urls: artworkReferenceUrls,
  google_drive_url: isSingleSong ? null : googleDriveUrl,
  payment_status: "unpaid",
  status: "pending",
  delivery_status: "pending",
  terms_accepted: true,
})
.select("id")
.single();

    if (orderError || !order) {
      console.error("Music Release order creation error:", orderError);
      return jsonError("Unable to create your music release order.", 500);
    }

    createdOrderId = order.id;

    // SERVER-GENERATED AUDIO PATHS FOR SINGLE SONG ONLY
    const databaseTracks = trackRows.map((track) => {
      const extension = track._extension;

      const audioFilePath = isSingleSong
        ? `music-release-orders/${order.id}/tracks/${track.track_number}/${randomUUID()}.${extension}`
        : null;

      const { _extension, ...trackData } = track;

      return {
        order_id: order.id,
        ...trackData,
        audio_file_path: audioFilePath,
      };
    });

    const { data: insertedTracks, error: tracksError } =
      await supabase
        .from("music_release_tracks")
        .insert(databaseTracks)
        .select(
          "id, track_number, audio_file_name, audio_file_path"
        );

    if (tracksError || !insertedTracks) {
      console.error("Music Release track creation error:", tracksError);

      await supabase
        .from("music_release_orders")
        .delete()
        .eq("id", order.id)
        .eq("user_id", user.id);

      createdOrderId = null;

      return jsonError(
        "Unable to save your track information. Please try again.",
        500
      );
    }

    // ADMIN NOTIFICATION
    const { error: notificationError } = await supabase
      .from("admin_notifications")
      .insert({
        title: "New Music Release Only Order",
        message:
          `${customerName} placed a ${packageName} order ` +
          `for ${selectedPackage.songs} song(s).`,
        type: "new_music_release_order",
        order_id: null,
        is_read: false,
      });

    if (notificationError) {
      console.error(
        "Music Release notification error:",
        notificationError
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Music Release Only order created successfully.",
        order_id: order.id,
        package_name: packageName,
        package_price: selectedPackage.price,
        song_count: selectedPackage.songs,
        google_drive_url: isSingleSong ? null : googleDriveUrl,
        tracks: insertedTracks,
        next_step: isSingleSong ? "upload_audio" : "payment",
      },
      {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    console.error("Create Music Release order error:", error);

    return jsonError(
      "An unexpected error occurred while creating your order.",
      500
    );
  }
}

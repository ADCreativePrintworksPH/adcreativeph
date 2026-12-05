
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";
import { Upload } from "tus-js-client";

type MusicOrder = {
  id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  package_name: string;
  package_price: number;
  song_title: string | null;
  song_concept: string;
  lyrics_option: string | null;
  client_lyrics: string | null;
  release_assistance: boolean;
  release_method: string | null;
  royalty_option: string | null;
  status: string;
  payment_status: string;
  payment_method: string | null;
  payment_reference: string | null;
  proof_path: string | null;
  proof_url: string | null;
  created_at: string;
  paid_at: string | null;
  audio_file_path: string | null;
  audio_file_name: string | null;
  google_drive_url: string | null;
  delivery_status: string;
  delivered_at: string | null;
};

type ApiResponse = {
  success?: boolean;
  error?: string;
  message?: string;
  orders?: MusicOrder[];
  token?: string;
  path?: string;
  endpoint?: string;
  bucket?: string;
  content_type?: string;
  [key: string]: unknown;
};

async function readApiResponse(
  response: Response
): Promise<ApiResponse> {
  const responseText = await response.text();

  try {
    return JSON.parse(responseText) as ApiResponse;
  } catch {
    throw new Error(
      `API returned HTML or non-JSON response. HTTP ${response.status}. ` +
        responseText.slice(0, 200)
    );
  }
}

export default function AdminMusicOrdersPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [orders, setOrders] = useState<MusicOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [highlightedOrderId, setHighlightedOrderId] =
    useState<string | null>(null);

  const [selectedFiles, setSelectedFiles] = useState<
    Record<string, File | null>
  >({});

  const [driveUrls, setDriveUrls] = useState<Record<string, string>>({});

  const [uploadProgress, setUploadProgress] = useState<
    Record<string, number>
  >({});

  const loadOrders = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch("/api/admin/music-orders", {
        cache: "no-store",
      });

      const result = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(result.error || "Hindi ma-load ang orders.");
      }

      const loadedOrders = result.orders ?? [];

      setOrders(loadedOrders);

      setDriveUrls((previous) => {
        const updated = { ...previous };

        for (const order of loadedOrders) {
          if (updated[order.id] === undefined) {
            updated[order.id] = order.google_drive_url || "";
          }
        }

        return updated;
      });
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Hindi ma-load ang AI Music orders."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    async function checkAdmin() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!mounted) return;

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: isAdmin, error } =
        await supabase.rpc("is_admin");

      if (!mounted) return;

      if (error || !isAdmin) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      setChecking(false);
      await loadOrders();
    }

    checkAdmin();

    return () => {
      mounted = false;
    };
  }, [router, loadOrders]);

  // READ ORDER ID FROM NOTIFICATION URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("orderId");

    if (orderId) {
      setHighlightedOrderId(orderId);
      setFilter("all");
    }
  }, []);

  // AUTOMATICALLY SCROLL TO THE SELECTED ORDER
  useEffect(() => {
    if (!highlightedOrderId || orders.length === 0) return;

    const target = document.getElementById(
      `music-order-${highlightedOrderId}`
    );

    if (target) {
      target.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [orders, highlightedOrderId]);

  async function updatePayment(
    orderId: string,
    action: "approve" | "reject"
  ) {
    const message =
      action === "approve"
        ? "Sigurado ka bang aprubahan ang payment na ito?"
        : "Sigurado ka bang i-reject ang payment na ito?";

    if (!window.confirm(message)) return;

    setProcessing(orderId);

    try {
      const response = await fetch("/api/admin/music-orders", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          order_id: orderId,
          action,
        }),
      });

      const result = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(result.error || "Hindi na-update ang payment.");
      }

      alert(
        action === "approve"
          ? "Payment approved!"
          : "Payment rejected."
      );

      await loadOrders();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "May error sa pag-update."
      );
    } finally {
      setProcessing(null);
    }
  }

  // SUPABASE TUS RESUMABLE AUDIO UPLOAD

  async function uploadAudio(orderId: string) {
    const file = selectedFiles[orderId];

    if (!file) {
      alert("Pumili muna ng audio file.");
      return;
    }

    if (file.size <= 0 || file.size > 49 * 1024 * 1024) {
      alert("Audio file must be greater than 0 and maximum 49 MB.");
      return;
    }

    const extension = file.name.split(".").pop()?.toLowerCase();

    const mimeTypes: Record<string, string> = {
      mp3: "audio/mpeg",
      wav: "audio/wav",
      m4a: "audio/mp4",
      aac: "audio/aac",
      flac: "audio/flac",
    };

    if (!extension || !mimeTypes[extension]) {
      alert("Unsupported audio file format.");
      return;
    }

    if (!window.confirm("I-upload ang audio file na ito sa ADCreativePH?")) {
      return;
    }

    setProcessing(orderId);
    setUploadProgress((previous) => ({
      ...previous,
      [orderId]: 0,
    }));

    try {
      const supabase = createClient();

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        throw new Error("Admin session expired. Mag-login ulit.");
      }

      const publishableKey =
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

      if (!publishableKey) {
        throw new Error("Missing Supabase publishable key.");
      }

      const driveUrl = (driveUrls[orderId] || "").trim();

      const prepareResponse = await fetch(
        "/api/admin/music-orders/delivery",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            action: "prepare_upload",
            order_id: orderId,
            file_name: file.name,
            file_size: file.size,
            content_type: file.type || mimeTypes[extension],
            google_drive_url: driveUrl,
          }),
        }
      );

      const prepared = await readApiResponse(prepareResponse);

      if (
        !prepareResponse.ok ||
        !prepared.success ||
        typeof prepared.path !== "string" ||
        typeof prepared.endpoint !== "string" ||
        typeof prepared.bucket !== "string" ||
        typeof prepared.content_type !== "string"
      ) {
        throw new Error(prepared.error || "Unable to prepare audio upload.");
      }

      await new Promise<void>((resolve, reject) => {
        const upload = new Upload(file, {
          endpoint: prepared.endpoint as string,

          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: publishableKey,
          },

          chunkSize: 6 * 1024 * 1024,
          retryDelays: [0, 3000, 5000, 10000, 20000],
          uploadDataDuringCreation: true,
          removeFingerprintOnSuccess: true,

          metadata: {
            bucketName: prepared.bucket as string,
            objectName: prepared.path as string,
            contentType: prepared.content_type as string,
            cacheControl: "3600",
          },

          onError(error) {
            reject(error);
          },

          onProgress(bytesUploaded, bytesTotal) {
            const progress = Math.min(
              99,
              Math.round((bytesUploaded / bytesTotal) * 100)
            );

            setUploadProgress((previous) => ({
              ...previous,
              [orderId]: progress,
            }));
          },

          onSuccess() {
            resolve();
          },
        });

        upload.start();
      });

      const completeResponse = await fetch(
        "/api/admin/music-orders/delivery",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            action: "complete_upload",
            order_id: orderId,
            path: prepared.path,
            file_name: file.name,
            file_size: file.size,
            content_type: prepared.content_type,
            google_drive_url: driveUrl,
          }),
        }
      );

      const completed = await readApiResponse(completeResponse);

      if (!completeResponse.ok || !completed.success) {
        throw new Error(
          completed.error || "Unable to verify uploaded audio."
        );
      }

      setUploadProgress((previous) => ({
        ...previous,
        [orderId]: 100,
      }));

      setSelectedFiles((previous) => ({
        ...previous,
        [orderId]: null,
      }));

      alert(
        completed.message ||
          "Matagumpay na na-upload at na-verify ang audio!"
      );

      await loadOrders();
    } catch (error) {
      console.error("Audio upload error:", error);

      alert(
        error instanceof Error
          ? error.message
          : "May error sa audio upload."
      );
    } finally {
      setProcessing(null);
    }
  }

  async function saveDriveLink(orderId: string) {
    const driveUrl = (driveUrls[orderId] || "").trim();

    if (!driveUrl) {
      alert("Ilagay muna ang Google Drive link.");
      return;
    }

    if (
      !window.confirm(
        "I-save ang Google Drive link para sa order na ito?"
      )
    ) {
      return;
    }

    setProcessing(orderId);

    try {
      const response = await fetch(
        "/api/admin/music-orders/delivery",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "save_drive",
            order_id: orderId,
            google_drive_url: driveUrl,
          }),
        }
      );

      const result = await readApiResponse(response);

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Hindi na-save ang Drive link."
        );
      }

      alert("Google Drive link saved!");

      await loadOrders();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "May error sa pag-save ng Drive link."
      );
    } finally {
      setProcessing(null);
    }
  }

  async function sendDelivery(order: MusicOrder) {
    if (!order.audio_file_path) {
      alert("I-upload muna ang final audio file.");
      return;
    }

    if (!order.google_drive_url) {
      alert("I-save muna ang Google Drive link.");
      return;
    }

    const isResend = order.delivery_status === "sent";

    const message = isResend
      ? `I-resend ang delivery email sa ${order.customer_email}?`
      : `Ipadala ang final audio sa ${order.customer_email}?`;

    if (!window.confirm(message)) return;

    setProcessing(order.id);

    try {
      const response = await fetch(
        "/api/admin/music-orders/delivery",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "send",
            order_id: order.id,
          }),
        }
      );

      const result = await readApiResponse(response);

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Hindi naipadala ang delivery email."
        );
      }

      alert(
        isResend
          ? "Delivery email resent successfully!"
          : "Delivery email sent successfully!"
      );

      await loadOrders();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "May error sa pagpapadala ng email."
      );
    } finally {
      setProcessing(null);
    }
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString("en-PH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function paymentLabel(status: string) {
    switch (status) {
      case "paid":
        return "Paid";
      case "pending_verification":
        return "For Verification";
      case "rejected":
        return "Rejected";
      default:
        return "Unpaid";
    }
  }

  function deliveryLabel(status: string) {
    switch (status) {
      case "sent":
        return "Email Sent";
      case "ready":
        return "Ready to Send";
      default:
        return "Not Sent";
    }
  }

  const filteredOrders = orders.filter((order) => {
    if (filter === "all") return true;
    return order.payment_status === filter;
  });

  const pendingCount = orders.filter(
    (order) => order.payment_status === "pending_verification"
  ).length;

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-emerald-950 text-white">
        Checking admin access...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 p-4 text-slate-800 sm:p-6">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-pink-200 pb-6">
          <div>
            <h1 className="text-2xl font-black text-emerald-950 sm:text-3xl">
              AI Music Orders
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage music orders, payments and customer delivery.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => router.push("/admin")}
              className="rounded-xl border border-emerald-200 bg-white px-4 py-2 font-bold text-emerald-950 hover:bg-emerald-50"
            >
              ← Dashboard
            </button>

            <button
              onClick={loadOrders}
              disabled={loading}
              className="rounded-xl bg-emerald-950 px-4 py-2 font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </header>

        <section className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-pink-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-500">
              Total Orders
            </p>
            <p className="mt-2 text-3xl font-black text-emerald-950">
              {orders.length}
            </p>
          </div>

          <div className="rounded-2xl border border-pink-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-500">
              For Verification
            </p>
            <p className="mt-2 text-3xl font-black text-amber-600">
              {pendingCount}
            </p>
          </div>

          <div className="rounded-2xl border border-pink-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-500">
              Paid Orders
            </p>
            <p className="mt-2 text-3xl font-black text-emerald-700">
              {
                orders.filter(
                  (order) => order.payment_status === "paid"
                ).length
              }
            </p>
          </div>
        </section>

        <section className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-black text-emerald-950">
              Customer Orders
            </h2>

            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="rounded-xl border border-emerald-200 bg-white px-4 py-2 text-sm font-semibold"
            >
              <option value="all">All Orders</option>
              <option value="unpaid">Unpaid</option>
              <option value="pending_verification">For Verification</option>
              <option value="paid">Paid</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {loading && orders.length === 0 ? (
            <div className="mt-6 rounded-2xl bg-white p-10 text-center text-slate-500">
              Loading music orders...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-pink-100 bg-white p-10 text-center">
              <p className="text-4xl">🎵</p>
              <p className="mt-3 font-bold text-emerald-950">
                No music orders found
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              {filteredOrders.map((order) => {
                const busy = processing === order.id;

                const canSend =
                  order.payment_status === "paid" &&
                  Boolean(order.audio_file_path) &&
                  Boolean(order.google_drive_url);

                return (
                  <article
                    key={order.id}
                    id={`music-order-${order.id}`}
                    className={`rounded-2xl border p-5 shadow-sm transition-all duration-500 sm:p-6 ${
                      highlightedOrderId === order.id
                        ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-300"
                        : "border-pink-100 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-black text-emerald-950">
                          {order.customer_name}
                        </h3>
                        <p className="text-sm text-slate-500">
                          {order.customer_email}
                        </p>

                        {order.customer_phone && (
                          <p className="text-sm text-slate-500">
                            {order.customer_phone}
                          </p>
                        )}
                      </div>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-black ${
                          order.payment_status === "paid"
                            ? "bg-emerald-100 text-emerald-800"
                            : order.payment_status === "pending_verification"
                              ? "bg-amber-100 text-amber-800"
                              : order.payment_status === "rejected"
                                ? "bg-red-100 text-red-700"
                                : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {paymentLabel(order.payment_status)}
                      </span>
                    </div>

                    <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-bold uppercase text-slate-400">
                          Package
                        </p>
                        <p className="mt-1 font-bold text-slate-800">
                          {order.package_name}
                        </p>
                        <p className="font-black text-emerald-800">
                          ₱
                          {Number(order.package_price).toLocaleString(
                            "en-PH"
                          )}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase text-slate-400">
                          Song Title
                        </p>
                        <p className="mt-1 font-semibold">
                          {order.song_title || "Not provided"}
                        </p>
                      </div>

                      <div className="sm:col-span-2">
                        <p className="text-xs font-bold uppercase text-slate-400">
                          Song Concept
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                          {order.song_concept}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase text-slate-400">
                          Lyrics Option
                        </p>
                        <p className="mt-1 text-sm">
                          {order.lyrics_option || "Not specified"}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase text-slate-400">
                          Release Assistance
                        </p>
                        <p className="mt-1 text-sm">
                          {order.release_assistance ? "Yes" : "No"}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase text-slate-400">
                          Release Method
                        </p>
                        <p className="mt-1 text-sm">
                          {order.release_method || "Not specified"}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase text-slate-400">
                          Royalty Option
                        </p>
                        <p className="mt-1 text-sm">
                          {order.royalty_option || "Not specified"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 rounded-xl bg-pink-50 p-4">
                      <p className="font-bold text-emerald-950">
                        Payment Information
                      </p>

                      <p className="mt-2 text-sm">
                        Method:{" "}
                        {order.payment_method?.toUpperCase() ||
                          "Not submitted"}
                      </p>

                      <p className="mt-1 text-sm">
                        Reference:{" "}
                        {order.payment_reference || "Not submitted"}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        Order date: {formatDate(order.created_at)}
                      </p>

                      {order.paid_at && (
                        <p className="mt-1 text-xs text-emerald-700">
                          Paid: {formatDate(order.paid_at)}
                        </p>
                      )}

                      {order.proof_url && (
                        <a
                          href={order.proof_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex rounded-lg border border-emerald-700 px-4 py-2 text-sm font-bold text-emerald-900 hover:bg-emerald-100"
                        >
                          View Payment Screenshot ↗
                        </a>
                      )}
                    </div>

                    {order.client_lyrics && (
                      <div className="mt-4 rounded-xl border border-slate-100 p-4">
                        <p className="font-bold text-emerald-950">
                          Customer Lyrics
                        </p>
                        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                          {order.client_lyrics}
                        </p>
                      </div>
                    )}

                    {order.payment_status === "pending_verification" && (
                      <div className="mt-5 flex flex-wrap gap-3">
                        <button
                          onClick={() =>
                            updatePayment(order.id, "approve")
                          }
                          disabled={busy}
                          className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          {busy ? "Processing..." : "Approve Payment"}
                        </button>

                        <button
                          onClick={() =>
                            updatePayment(order.id, "reject")
                          }
                          disabled={busy}
                          className="rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Reject Payment
                        </button>
                      </div>
                    )}

                    {order.payment_status === "paid" && (
                      <section className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h4 className="text-lg font-black text-emerald-950">
                              🎵 Music Delivery
                            </h4>
                            <p className="mt-1 text-sm text-slate-600">
                              Upload the finished audio and provide its Google Drive link.
                            </p>
                          </div>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-black ${
                              order.delivery_status === "sent"
                                ? "bg-emerald-200 text-emerald-900"
                                : order.delivery_status === "ready"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {deliveryLabel(order.delivery_status)}
                          </span>
                        </div>

                        <div className="mt-5 rounded-xl bg-white p-4">
                          <p className="font-bold text-emerald-950">
                            1. Upload Final Audio
                          </p>

                          {order.audio_file_name && (
                            <p className="mt-2 text-sm text-emerald-700">
                              <span className="font-semibold">
                                Uploaded:
                              </span>{" "}
                              {order.audio_file_name}
                            </p>
                          )}

                          <input
                            type="file"
                            accept=".mp3,.wav,.m4a,.aac,.flac,audio/*"
                            onChange={(event) => {
                              const file =
                                event.target.files?.[0] || null;

                              setSelectedFiles((previous) => ({
                                ...previous,
                                [order.id]: file,
                              }));
                            }}
                            className="mt-3 block w-full rounded-lg border border-emerald-200 bg-white p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-100 file:px-3 file:py-2 file:font-bold file:text-emerald-900"
                          />

                          <p className="mt-2 text-xs text-slate-500">
                            MP3, WAV, M4A, AAC or FLAC. Maximum 49 MB.
                          </p>

                          {selectedFiles[order.id] && (
                            <p className="mt-2 text-sm text-slate-600">
                              Selected:{" "}
                              {selectedFiles[order.id]?.name}
                            </p>
                          )}

                          {processing === order.id &&
                            uploadProgress[order.id] !== undefined && (
                              <div className="mt-4">
                                <div className="mb-2 flex justify-between text-xs font-bold text-emerald-900">
                                  <span>Uploading audio...</span>
                                  <span>
                                    {uploadProgress[order.id]}%
                                  </span>
                                </div>

                                <div
                                  className="h-3 w-full overflow-hidden rounded-full bg-emerald-100"
                                  role="progressbar"
                                  aria-valuemin={0}
                                  aria-valuemax={100}
                                  aria-valuenow={
                                    uploadProgress[order.id]
                                  }
                                >
                                  <div
                                    className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                                    style={{
                                      width: `${uploadProgress[order.id]}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            )}

                          <button
                            type="button"
                            onClick={() => uploadAudio(order.id)}
                            disabled={
                              busy || !selectedFiles[order.id]
                            }
                            className="mt-3 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {busy
                              ? "Uploading..."
                              : "Upload Audio to ADCreativePH"}
                          </button>
                        </div>

                        <div className="mt-4 rounded-xl bg-white p-4">
                          <p className="font-bold text-emerald-950">
                            2. Google Drive Link
                          </p>

                          <input
                            type="url"
                            value={driveUrls[order.id] ?? ""}
                            onChange={(event) =>
                              setDriveUrls((previous) => ({
                                ...previous,
                                [order.id]: event.target.value,
                              }))
                            }
                            placeholder="https://drive.google.com/..."
                            className="mt-3 w-full rounded-xl border border-emerald-200 px-4 py-3 text-sm outline-none focus:border-emerald-600"
                          />

                          <button
                            type="button"
                            onClick={() => saveDriveLink(order.id)}
                            disabled={
                              busy ||
                              !(driveUrls[order.id] || "").trim()
                            }
                            className="mt-3 rounded-xl border border-emerald-700 px-5 py-3 text-sm font-bold text-emerald-900 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {busy ? "Saving..." : "Save Google Drive Link"}
                          </button>

                          {order.google_drive_url && (
                            <a
                              href={order.google_drive_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-3 block break-all text-sm font-semibold text-emerald-700 underline"
                            >
                              Open Saved Google Drive Link ↗
                            </a>
                          )}
                        </div>

                        <div className="mt-4 rounded-xl border border-emerald-200 bg-white p-4">
                          <p className="font-bold text-emerald-950">
                            3. Send Customer Delivery Email
                          </p>

                          <p className="mt-2 text-sm text-slate-600">
                            Customer: {order.customer_email}
                          </p>

                          <p className="mt-1 text-xs text-slate-500">
                            The email includes both ADCreativePH secure download and Google Drive links.
                          </p>

                          {order.delivered_at && (
                            <p className="mt-2 text-xs text-emerald-700">
                              Last sent: {formatDate(order.delivered_at)}
                            </p>
                          )}

                          <button
                            type="button"
                            onClick={() => sendDelivery(order)}
                            disabled={busy || !canSend}
                            className="mt-4 w-full rounded-xl bg-emerald-950 px-5 py-3 font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
                          >
                            {busy
                              ? "Processing..."
                              : order.delivery_status === "sent"
                                ? "Resend Delivery Email"
                                : "Send Delivery Email"}
                          </button>

                          {!canSend && (
                            <p className="mt-2 text-xs text-amber-700">
                              Upload the audio and save the Google Drive link before sending.
                            </p>
                          )}
                        </div>
                      </section>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="mt-12 border-t border-pink-200 py-6 text-center text-xs text-slate-400">
          © 2026 ADCreativePH — AI Music Orders
        </footer>
      </div>
    </main>
  );
}

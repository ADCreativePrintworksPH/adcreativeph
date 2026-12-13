
"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/Lib/supabase/Client";

type ReleaseOrder = {
  id: string;
  customer_name: string;
  customer_email: string;
  release_email: string | null;
  customer_phone: string | null;
  artist_identity: string;
  package_name: string;
  song_count: number;
  package_price: number;
  royalty_option: string;
  google_drive_url: string | null;
  payment_method: string | null;
  payment_reference: string | null;
  proof_path: string | null;
  payment_status: string;
  status: string;
  delivery_status: string;
  hyperfollow_url: string | null;
  delivered_at: string | null;
  admin_notes: string | null;
  created_at: string;
  paid_at: string | null;
};

type ReleaseTrack = {
  id: string;
  order_id: string;
  track_number: number;
  song_title: string;
  version: string | null;
  genre: string;
  language: string;
  is_explicit: boolean;
  target_release_date: string | null;
  songwriter_names: string;
  composer_names: string | null;
  lyricist_names: string | null;
  producer_credits: string | null;
  other_credits: string | null;
  featured_artist: string | null;
  lyrics: string | null;
  audio_file_name: string | null;
};

type ArtistIdentity =
  | "Pending Assignment"
  | "Donum Music"
  | "Lyra Verse";

export default function AdminMusicReleaseOrdersPage() {
  const supabase = createClient();

  const [orders, setOrders] = useState<ReleaseOrder[]>([]);
  const [tracks, setTracks] = useState<ReleaseTrack[]>([]);
  const [proofUrls, setProofUrls] = useState<Record<string, string>>({});
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [hyperfollowLinks, setHyperfollowLinks] = useState<
    Record<string, string>
  >({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data: adminData, error: adminError } =
        await supabase.rpc("is_admin");

      if (adminError || adminData !== true) {
        throw new Error("Admin access required.");
      }

      const { data: orderData, error: orderError } = await supabase
        .from("music_release_orders")
        .select("*")
        .order("created_at", { ascending: false });

      if (orderError) throw orderError;

      const orderRows = (orderData || []) as ReleaseOrder[];
      setOrders(orderRows);

      const { data: trackData, error: trackError } = await supabase
        .from("music_release_tracks")
        .select("*")
        .order("track_number", { ascending: true });

      if (trackError) throw trackError;

      setTracks((trackData || []) as ReleaseTrack[]);

      const urls: Record<string, string> = {};

      for (const order of orderRows) {
        if (!order.proof_path) continue;

        const { data } = await supabase.storage
          .from("payment-proofs")
          .createSignedUrl(order.proof_path, 60);

        if (data?.signedUrl) {
          urls[order.id] = data.signedUrl;
        }
      }

      setProofUrls(urls);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load orders."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function reviewPayment(
    order: ReleaseOrder,
    decision: "paid" | "rejected"
  ) {
    const confirmation =
      decision === "paid"
        ? "Approve this payment?"
        : "Reject this payment proof?";

    if (!window.confirm(confirmation)) return;

    setBusyId(order.id);
    setError("");
    setMessage("");

    try {
      const updateData: Record<string, unknown> = {
        payment_status: decision,
        updated_at: new Date().toISOString(),
      };

      if (decision === "paid") {
        updateData.paid_at = new Date().toISOString();
      }

      const { error: updateError } = await supabase
        .from("music_release_orders")
        .update(updateData)
        .eq("id", order.id)
        .eq("payment_status", order.payment_status);

      if (updateError) throw updateError;

      setMessage(
        decision === "paid"
          ? "Payment approved."
          : "Payment proof rejected."
      );

      await loadOrders();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to review payment."
      );
    } finally {
      setBusyId("");
    }
  }

  async function saveAdminNotes(orderId: string) {
    setBusyId(orderId);
    setError("");
    setMessage("");

    try {
      const { error: updateError } = await supabase
        .from("music_release_orders")
        .update({
          admin_notes: adminNotes[orderId] || "",
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId);

      if (updateError) throw updateError;

      setMessage("Admin notes saved.");
      await loadOrders();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save notes."
      );
    } finally {
      setBusyId("");
    }
  }

  async function saveArtistIdentity(
    orderId: string,
    artistIdentity: ArtistIdentity
  ) {
    setBusyId(orderId);
    setError("");
    setMessage("");

    try {
      const { error: updateError } = await supabase
        .from("music_release_orders")
        .update({
          artist_identity: artistIdentity,
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId);

      if (updateError) throw updateError;

      setMessage("Artist assignment saved.");
      await loadOrders();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save artist assignment."
      );
    } finally {
      setBusyId("");
    }
  }

  async function sendReleaseEmail(order: ReleaseOrder) {
    const hyperfollowUrl = (
      hyperfollowLinks[order.id] ??
      order.hyperfollow_url ??
      ""
    ).trim();

    if (!hyperfollowUrl) {
      setError("Please enter the HyperFollow URL.");
      return;
    }

    if (!window.confirm(`Send the release email to ${order.release_email}?`)) {
      return;
    }

    setBusyId(order.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        "/api/admin/music-release-delivery",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            order_id: order.id,
            hyperfollow_url: hyperfollowUrl,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to send release email.");
      }

      setMessage(result.message || "Release email sent successfully.");
      await loadOrders();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to send release email."
      );
    } finally {
      setBusyId("");
    }
  }

  async function updateOrderStatus(
    orderId: string,
    status: "pending" | "in_progress" | "completed" | "rejected"
  ) {
    if (!window.confirm(`Change order status to ${status}?`)) return;

    setBusyId(orderId);
    setError("");
    setMessage("");

    try {
      const { error: updateError } = await supabase
        .from("music_release_orders")
        .update({
          status,
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId);

      if (updateError) throw updateError;

      setMessage("Order status updated.");
      await loadOrders();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update order."
      );
    } finally {
      setBusyId("");
    }
  }

  const paymentColor = (status: string) => {
    if (status === "paid") return "bg-emerald-100 text-emerald-800";
    if (status === "pending_verification") return "bg-amber-100 text-amber-800";
    if (status === "rejected") return "bg-red-100 text-red-800";
    return "bg-slate-100 text-slate-700";
  };

  return (
    <main className="min-h-screen bg-pink-50 px-5 py-10">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-emerald-800">
              ADCreativePH Admin
            </p>
            <h1 className="mt-2 text-3xl font-black text-slate-900">
              Music Release Only Orders
            </h1>
            <p className="mt-2 text-slate-500">
              Manage customer orders, payment proofs, and release information.
            </p>
          </div>

          <button
            type="button"
            onClick={loadOrders}
            disabled={loading}
            className="rounded-xl bg-emerald-800 px-5 py-3 font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
          >
            Refresh Orders
          </button>
        </div>

        {error && (
          <p className="mt-6 rounded-xl bg-red-50 p-4 text-red-700">
            {error}
          </p>
        )}

        {message && (
          <p className="mt-6 rounded-xl bg-emerald-50 p-4 text-emerald-800">
            {message}
          </p>
        )}

        {loading ? (
          <p className="mt-10 text-center text-slate-500">
            Loading Music Release orders...
          </p>
        ) : orders.length === 0 ? (
          <div className="mt-10 rounded-2xl bg-white p-10 text-center shadow-sm">
            <p className="font-bold text-slate-700">
              No Music Release Only orders yet.
            </p>
          </div>
        ) : (
          <div className="mt-8 space-y-7">
            {orders.map((order) => {
              const orderTracks = tracks.filter(
                (track) => track.order_id === order.id
              );

              return (
                <section
                  key={order.id}
                  className="rounded-2xl border border-pink-100 bg-white p-5 shadow-sm md:p-7"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Order ID
                      </p>
                      <p className="mt-1 break-all font-mono text-sm font-bold">
                        {order.id}
                      </p>
                      <p className="mt-3 text-xl font-black text-emerald-900">
                        {order.package_name} — ₱
                        {Number(order.package_price).toLocaleString("en-PH")}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {new Date(order.created_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${paymentColor(
                          order.payment_status
                        )}`}
                      >
                        Payment: {order.payment_status}
                      </span>
                      <span className="rounded-full bg-pink-100 px-3 py-1 text-xs font-bold text-pink-800">
                        Order: {order.status}
                      </span>
                    </div>
                  </div>

                  <div className="mt-6 grid gap-4 border-t border-pink-100 pt-5 md:grid-cols-2">
                    <div>
                      <h3 className="font-bold">Customer</h3>
                      <p className="mt-2">{order.customer_name}</p>
                      <p className="text-sm text-slate-500">
                        Account Email: {order.customer_email}
                      </p>
                      <p className="text-sm font-semibold text-emerald-700">
                        Release Email: {order.release_email || "Not provided"}
                      </p>
                      <p className="text-sm text-slate-500">
                        {order.customer_phone || "No phone number"}
                      </p>
                    </div>

                    <div>
                      <h3 className="font-bold">Release Details</h3>

                      <label className="mt-3 block text-sm font-semibold">
                        Assign Artist
                        <select
                          value={order.artist_identity}
                          onChange={(e) =>
                            saveArtistIdentity(
                              order.id,
                              e.target.value as ArtistIdentity
                            )
                          }
                          disabled={busyId === order.id}
                          className="mt-2 w-full rounded-xl border border-pink-200 bg-white p-3"
                        >
                          <option value="Pending Assignment">
                            Pending Assignment
                          </option>
                          <option value="Donum Music">Donum Music</option>
                          <option value="Lyra Verse">Lyra Verse</option>
                        </select>
                      </label>

                      <p className="mt-3 text-sm text-slate-600">
                        {order.song_count} songs
                      </p>
                      <p className="text-sm text-slate-600">
                        Royalty: {order.royalty_option}
                      </p>
                    </div>
                  </div>

                  {order.google_drive_url && (
                    <div className="mt-5 rounded-xl bg-amber-50 p-4">
                      <p className="font-bold text-amber-900">
                        Customer Audio Folder
                      </p>
                      <a
                        href={order.google_drive_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 block break-all text-sm text-blue-700 underline"
                      >
                        Open Google Drive Folder
                      </a>
                      <p className="mt-2 text-xs text-amber-800">
                        Manually verify that the folder opens and its sharing
                        permission allows access.
                      </p>
                    </div>
                  )}

                  <div className="mt-6">
                    <h3 className="font-bold">Payment Information</h3>
                    <p className="mt-2 text-sm text-slate-600">
                      Method: {order.payment_method || "Not submitted"}
                    </p>
                    <p className="text-sm text-slate-600">
                      Reference: {order.payment_reference || "Not submitted"}
                    </p>

                    {proofUrls[order.id] && (
                      <a
                        href={proofUrls[order.id]}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-block font-bold text-emerald-800 underline"
                      >
                        View Payment Proof
                      </a>
                    )}

                    {order.proof_path && !proofUrls[order.id] && (
                      <p className="mt-2 text-sm text-amber-700">
                        Payment proof is saved, but the preview link could not
                        be generated.
                      </p>
                    )}

                    {order.payment_status === "pending_verification" && (
                      <div className="mt-4 flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => reviewPayment(order, "paid")}
                          className="rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white disabled:opacity-50"
                        >
                          Approve Payment
                        </button>
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => reviewPayment(order, "rejected")}
                          className="rounded-xl bg-red-600 px-5 py-3 font-bold text-white disabled:opacity-50"
                        >
                          Reject Payment
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 border-t border-pink-100 pt-5">
                    <h3 className="font-bold">
                      Track Metadata ({orderTracks.length})
                    </h3>

                    <div className="mt-4 space-y-4">
                      {orderTracks.map((track) => (
                        <div
                          key={track.id}
                          className="rounded-xl border border-pink-100 bg-pink-50/40 p-4"
                        >
                          <p className="font-bold text-emerald-900">
                            Track {track.track_number}: {track.song_title}
                          </p>

                          <div className="mt-2 grid gap-2 text-sm text-slate-600 md:grid-cols-2">
                            <p>Version: {track.version || "—"}</p>
                            <p>Genre: {track.genre}</p>
                            <p>Language: {track.language}</p>
                            <p>Explicit: {track.is_explicit ? "Yes" : "No"}</p>
                            <p>Songwriter: {track.songwriter_names}</p>
                            <p>Composer: {track.composer_names || "—"}</p>
                            <p>Lyricist: {track.lyricist_names || "—"}</p>
                            <p>Producer: {track.producer_credits || "—"}</p>
                            <p>Featured artist: {track.featured_artist || "—"}</p>
                            <p>Target date: {track.target_release_date || "—"}</p>
                            <p>Audio file: {track.audio_file_name || "Google Drive"}</p>
                          </div>

                          {track.other_credits && (
                            <p className="mt-2 text-sm text-slate-600">
                              Other credits: {track.other_credits}
                            </p>
                          )}

                          {track.lyrics && (
                            <details className="mt-3">
                              <summary className="cursor-pointer text-sm font-bold text-emerald-800">
                                View Lyrics
                              </summary>
                              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                                {track.lyrics}
                              </p>
                            </details>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* MUSIC RELEASE DELIVERY */}
                  <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
                    <h3 className="font-bold text-emerald-900">
                      Music Release Delivery
                    </h3>

                    <p className="mt-2 text-sm text-slate-600">
                      Delivery Status:{" "}
                      <span className="font-bold">
                        {order.delivery_status || "pending"}
                      </span>
                    </p>

                    {order.delivered_at && (
                      <p className="mt-1 text-xs text-slate-500">
                        Delivered:{" "}
                        {new Date(order.delivered_at).toLocaleString()}
                      </p>
                    )}

                    <label className="mt-4 block text-sm font-semibold">
                      HyperFollow URL
                      <input
                        type="url"
                        value={
                          hyperfollowLinks[order.id] ??
                          order.hyperfollow_url ??
                          ""
                        }
                        onChange={(e) =>
                          setHyperfollowLinks((previous) => ({
                            ...previous,
                            [order.id]: e.target.value,
                          }))
                        }
                        placeholder="https://hyperfollow.com/..."
                        className="mt-2 w-full rounded-xl border border-emerald-200 bg-white p-3"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={
                        busyId === order.id ||
                        order.payment_status !== "paid" ||
                        !order.release_email ||
                        !["Donum Music", "Lyra Verse"].includes(
                          order.artist_identity
                        )
                      }
                      onClick={() => sendReleaseEmail(order)}
                      className="mt-4 rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busyId === order.id
                        ? "Sending..."
                        : order.delivery_status === "delivered"
                          ? "Resend Release Email"
                          : "Send Release Email"}
                    </button>

                    {(order.payment_status !== "paid" ||
                      !order.release_email ||
                      !["Donum Music", "Lyra Verse"].includes(
                        order.artist_identity
                      )) && (
                      <p className="mt-2 text-xs text-amber-700">
                        Payment approval, release email, and artist assignment
                        are required.
                      </p>
                    )}
                  </div>

                  {/* ORDER MANAGEMENT */}
                  <div className="mt-6 border-t border-pink-100 pt-5">
                    <h3 className="font-bold">Order Management</h3>

                    <label className="mt-3 block text-sm font-semibold">
                      Order Status
                      <select
                        value={order.status}
                        onChange={(e) =>
                          updateOrderStatus(
                            order.id,
                            e.target.value as
                              | "pending"
                              | "in_progress"
                              | "completed"
                              | "rejected"
                          )
                        }
                        disabled={busyId === order.id}
                        className="mt-2 w-full rounded-xl border border-pink-200 bg-white p-3 md:max-w-sm"
                      >
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </label>

                    <label className="mt-4 block text-sm font-semibold">
                      Admin Notes
                      <textarea
                        value={
                          adminNotes[order.id] ?? order.admin_notes ?? ""
                        }
                        onChange={(e) =>
                          setAdminNotes((previous) => ({
                            ...previous,
                            [order.id]: e.target.value,
                          }))
                        }
                        rows={3}
                        className="mt-2 w-full rounded-xl border border-pink-200 p-3"
                        placeholder="Internal notes..."
                      />
                    </label>

                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => saveAdminNotes(order.id)}
                      className="mt-3 rounded-xl border border-emerald-700 px-5 py-3 font-bold text-emerald-800 disabled:opacity-50"
                    >
                      Save Admin Notes
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

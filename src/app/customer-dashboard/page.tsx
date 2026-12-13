
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/Lib/supabase/Client";

type CustomerOrder = {
  id: string;
  product_name: string;
  selected_plan: string;
  amount: number;
  status: string;
  tracking_code: string | null;
  created_at: string;
  paid_at: string | null;
};

type MusicOrder = {
  id: string;
  package_name: string;
  package_price: number;
  song_title: string;
  status: string;
  payment_status: string;
  payment_method: string | null;
  delivery_status: string;
  audio_file_name: string | null;
  google_drive_url: string | null;
  created_at: string;
  paid_at: string | null;
};

type MusicReleaseOrder = {
  id: string;
  package_name: string;
  song_count: number;
  package_price: number;
  artist_identity: string;
  payment_status: string;
  payment_method: string | null;
  status: string;
  delivery_status: string;
  hyperfollow_url: string | null;
  delivered_at: string | null;
  created_at: string;
};

function formatDate(date: string) {
  return new Date(date).toLocaleString("en-PH");
}

function formatPrice(amount: number) {
  return Number(amount).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
  });
}

function statusStyle(status: string) {
  switch (status?.toLowerCase()) {
    case "paid":
    case "sent":
    case "ready":
    case "delivered":
    case "completed":
      return "bg-emerald-100 text-emerald-800";

    case "rejected":
    case "cancelled":
      return "bg-red-100 text-red-700";

    case "pending_verification":
      return "bg-blue-100 text-blue-800";

    case "unpaid":
    case "pending":
    default:
      return "bg-yellow-100 text-yellow-800";
  }
}

function readableStatus(status: string) {
  return (status || "pending")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function CustomerDashboard() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");

  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [musicOrders, setMusicOrders] = useState<MusicOrder[]>([]);
  const [musicReleaseOrders, setMusicReleaseOrders] = useState<
    MusicReleaseOrder[]
  >([]);

  const [message, setMessage] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadOrders = useCallback(async (userId: string) => {
    const supabase = createClient();

    // DIGITAL PRODUCT ORDERS
    const { data: digitalData, error: digitalError } =
      await supabase
        .from("orders")
        .select(
          "id, product_name, selected_plan, amount, status, tracking_code, created_at, paid_at"
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

    // AI MUSIC ORDERS
    const { data: musicData, error: musicError } =
      await supabase
        .from("music_orders")
        .select(
          "id, package_name, package_price, song_title, status, payment_status, payment_method, delivery_status, audio_file_name, google_drive_url, created_at, paid_at"
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

    // MUSIC RELEASE ONLY ORDERS
    const { data: releaseData, error: releaseError } =
      await supabase
        .from("music_release_orders")
        .select(
          "id, package_name, song_count, package_price, artist_identity, payment_status, payment_method, status, delivery_status, hyperfollow_url, delivered_at, created_at"
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

    setOrders(
      digitalError ? [] : ((digitalData || []) as CustomerOrder[])
    );

    setMusicOrders(
      musicError ? [] : ((musicData || []) as MusicOrder[])
    );

    setMusicReleaseOrders(
      releaseError
        ? []
        : ((releaseData || []) as MusicReleaseOrder[])
    );

    const errors = [];

    if (digitalError) {
      errors.push("Digital Products: " + digitalError.message);
    }

    if (musicError) {
      errors.push("AI Music: " + musicError.message);
    }

    if (releaseError) {
      errors.push("Music Release Only: " + releaseError.message);
    }

    setMessage(
      errors.length > 0
        ? "Some orders could not be loaded. " + errors.join(" | ")
        : ""
    );

    setLastUpdated(new Date());
  }, []);

  // MANUAL REFRESH
  const refreshOrders = useCallback(async () => {
    setRefreshing(true);

    try {
      const supabase = createClient();

      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (error || !user) {
        router.replace("/customer-login");
        return;
      }

      await loadOrders(user.id);
    } catch (error) {
      console.error("Refresh orders failed:", error);
      setMessage("Unable to refresh your orders. Please try again.");
    } finally {
      setRefreshing(false);
    }
  }, [loadOrders, router]);

  // INITIAL DASHBOARD LOAD + AUTOMATIC REFRESH
  useEffect(() => {
    let mounted = true;
    let interval: ReturnType<typeof setInterval> | undefined;

    async function loadDashboard() {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (!mounted) return;

      if (authError || !user) {
        router.replace("/customer-login");
        return;
      }

      setCustomerEmail(user.email || "");
      setCustomerName(user.user_metadata?.full_name || "Customer");

      // LINK VERIFIED GUEST ORDERS TO THIS ACCOUNT
      if (user.email && user.email_confirmed_at) {
        try {
          const response = await fetch("/api/link-customer-orders", {
            method: "POST",
          });

          if (!response.ok) {
            console.error(
              "Guest order linking failed:",
              response.status
            );
          }
        } catch (error) {
          console.error(
            "Guest order linking request failed:",
            error
          );
        }
      }

      if (!mounted) return;

      await loadOrders(user.id);

      if (!mounted) return;

      setLoading(false);

      // AUTOMATIC REFRESH EVERY 15 SECONDS
      interval = setInterval(async () => {
        if (!mounted) return;

        const {
          data: { user: currentUser },
          error,
        } = await supabase.auth.getUser();

        if (error || !currentUser) {
          router.replace("/customer-login");
          return;
        }

        if (mounted) {
          await loadOrders(currentUser.id);
        }
      }, 15000);
    }

    loadDashboard();

    return () => {
      mounted = false;

      if (interval) {
        clearInterval(interval);
      }
    };
  }, [router, loadOrders]);

  async function handleLogout() {
    const confirmed = window.confirm(
      "Are you sure you want to log out?"
    );

    if (!confirmed) return;

    setLoggingOut(true);

    const supabase = createClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage("Logout failed: " + error.message);
      setLoggingOut(false);
      return;
    }

    router.replace("/customer-login");
    router.refresh();
  }

  // SUMMARY COUNTS
  const totalOrders =
    orders.length + musicOrders.length + musicReleaseOrders.length;

  const pendingCount =
    orders.filter((order) => order.status === "pending").length +
    musicOrders.filter((order) =>
      ["unpaid", "pending", "pending_verification"].includes(
        order.payment_status
      )
    ).length +
    musicReleaseOrders.filter((order) =>
      ["unpaid", "pending", "pending_verification"].includes(
        order.payment_status
      )
    ).length;

  const paidCount =
    orders.filter((order) => order.status === "paid").length +
    musicOrders.filter(
      (order) => order.payment_status === "paid"
    ).length +
    musicReleaseOrders.filter(
      (order) => order.payment_status === "paid"
    ).length;

  const deliveredMusicCount =
    musicOrders.filter(
      (order) => order.delivery_status === "sent"
    ).length +
    musicReleaseOrders.filter(
      (order) => order.delivery_status === "delivered"
    ).length;

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-pink-50 text-emerald-900">
        Loading your dashboard...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-pink-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl">

        {/* HEADER */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-emerald-900 sm:text-3xl">
              ADCreativePH
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              My Customer Dashboard
            </p>
          </div>

          <nav className="flex flex-wrap items-center gap-2">
            <Link
              href="/customer-dashboard"
              className="rounded-xl bg-emerald-800 px-4 py-2 text-sm font-semibold text-white"
            >
              My Dashboard
            </Link>

            <Link
              href="/customer-profile"
              className="rounded-xl border border-emerald-200 bg-white px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
            >
              My Profile
            </Link>

            <button
              onClick={handleLogout}
              disabled={loggingOut}
              className="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              {loggingOut ? "Logging out..." : "Logout"}
            </button>
          </nav>
        </header>

        {/* CUSTOMER PROFILE */}
        <section className="mb-6 rounded-2xl border border-pink-100 bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-slate-500">
            Welcome back!
          </p>

          <h2 className="mt-1 text-2xl font-bold text-emerald-900">
            {customerName}
          </h2>

          <p className="mt-2 break-all text-sm text-slate-600">
            {customerEmail}
          </p>
        </section>

        {/* DASHBOARD SUMMARY */}
        <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-pink-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-pink-700">Total Orders</p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-900">
              {totalOrders}
            </p>
          </div>

          <div className="rounded-2xl border border-yellow-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-yellow-700">Pending Payments</p>
            <p className="mt-2 text-3xl font-extrabold text-yellow-700">
              {pendingCount}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-emerald-700">Paid Orders</p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-800">
              {paidCount}
            </p>
          </div>

          <div className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-blue-700">Music Delivered</p>
            <p className="mt-2 text-3xl font-extrabold text-blue-800">
              {deliveredMusicCount}
            </p>
          </div>
        </section>

        {/* ORDER ACTIONS */}
        <section className="mb-8 flex flex-wrap gap-3">
          <button
            onClick={() => router.push("/")}
            className="rounded-xl bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            🛍️ Browse Digital Products
          </button>

          <button
            onClick={() => router.push("/")}
            className="rounded-xl border border-pink-200 bg-white px-5 py-3 text-sm font-semibold text-pink-700 hover:bg-pink-50"
          >
            🎵 Explore AI Music Services
          </button>

          <button
            onClick={refreshOrders}
            disabled={refreshing}
            className="rounded-xl border border-emerald-200 bg-white px-5 py-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
          >
            {refreshing ? "Refreshing..." : "↻ Refresh Orders"}
          </button>
        </section>

        {/* ERROR MESSAGE */}
        {message && (
          <div className="mb-6 break-words rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {message}
          </div>
        )}

        {/* DIGITAL PRODUCT ORDERS */}
        <section className="mb-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-emerald-900">
                🛍️ Digital Product Orders
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Your purchased digital products and downloads.
              </p>
            </div>

            <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-800">
              {orders.length} Orders
            </span>
          </div>

          {orders.length === 0 ? (
            <div className="rounded-2xl border border-pink-100 bg-white p-8 text-center shadow-sm">
              <div className="mb-3 text-4xl">🛍️</div>
              <h3 className="font-bold text-slate-800">
                No digital product orders yet
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Your digital product purchases will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <article
                  key={order.id}
                  className="rounded-2xl border border-pink-100 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-emerald-900">
                        {order.product_name}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {order.selected_plan}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${statusStyle(order.status)}`}
                    >
                      {readableStatus(order.status)}
                    </span>
                  </div>

                  <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-slate-500">Amount</p>
                      <p className="mt-1 font-bold text-emerald-800">
                        ₱{formatPrice(order.amount)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">Order Date</p>
                      <p className="mt-1 text-sm text-slate-700">
                        {formatDate(order.created_at)}
                      </p>
                    </div>

                    {order.tracking_code && (
                      <div className="sm:col-span-2">
                        <p className="text-xs text-slate-500">
                          Tracking Code
                        </p>
                        <p className="mt-1 break-all font-mono font-bold text-slate-800">
                          {order.tracking_code}
                        </p>
                      </div>
                    )}

                    {order.paid_at && (
                      <div className="sm:col-span-2">
                        <p className="text-xs text-slate-500">
                          Payment Confirmed
                        </p>
                        <p className="mt-1 text-sm text-emerald-700">
                          {formatDate(order.paid_at)}
                        </p>
                      </div>
                    )}
                  </div>

                  {order.status === "paid" && (
                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <button
                        onClick={() =>
                          router.push(
                            `/download?order_id=${encodeURIComponent(order.id)}`
                          )
                        }
                        className="rounded-xl bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                      >
                        Access My Download
                      </button>
                      <p className="mt-2 text-xs text-slate-500">
                        Access your purchased digital product.
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        {/* AI MUSIC ORDERS */}
        <section className="mb-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-emerald-900">
                🎵 AI Music Service Orders
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Track your song production, payment, and delivery.
              </p>
            </div>

            <span className="rounded-full bg-pink-100 px-3 py-1 text-sm font-bold text-pink-800">
              {musicOrders.length} Orders
            </span>
          </div>

          {musicOrders.length === 0 ? (
            <div className="rounded-2xl border border-pink-100 bg-white p-8 text-center shadow-sm">
              <div className="mb-3 text-4xl">🎵</div>
              <h3 className="font-bold text-slate-800">
                No AI Music orders yet
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Your AI Music orders will appear here after you place an order while logged in.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {musicOrders.map((order) => (
                <article
                  key={order.id}
                  className="rounded-2xl border border-pink-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-emerald-900">
                        {order.song_title}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {order.package_name}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${statusStyle(order.payment_status)}`}
                    >
                      {readableStatus(order.payment_status)}
                    </span>
                  </div>

                  <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-slate-500">
                        Package Price
                      </p>
                      <p className="mt-1 font-bold text-emerald-800">
                        ₱{formatPrice(order.package_price)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">Order Date</p>
                      <p className="mt-1 text-sm text-slate-700">
                        {formatDate(order.created_at)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Payment Method
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">
                        {order.payment_method || "Not yet selected"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Music Delivery Status
                      </p>
                      <p className="mt-1">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${statusStyle(order.delivery_status)}`}
                        >
                          {readableStatus(order.delivery_status)}
                        </span>
                      </p>
                    </div>

                    {order.paid_at && (
                      <div className="sm:col-span-2">
                        <p className="text-xs text-slate-500">
                          Payment Confirmed
                        </p>
                        <p className="mt-1 text-sm text-emerald-700">
                          {formatDate(order.paid_at)}
                        </p>
                      </div>
                    )}
                  </div>

                  {order.delivery_status === "sent" &&
                    order.google_drive_url && (
                      <div className="mt-5 border-t border-slate-100 pt-4">
                        <a
                          href={order.google_drive_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex rounded-xl bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                        >
                          Access My Music
                        </a>
                        <p className="mt-2 text-xs text-slate-500">
                          Your music delivery link is available.
                        </p>
                      </div>
                    )}

                  {order.delivery_status === "sent" &&
                    !order.google_drive_url && (
                      <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                        <p className="text-sm font-semibold text-emerald-800">
                          Your music has been delivered!
                        </p>
                        <p className="mt-1 text-xs text-emerald-700">
                          Please check your email for your secure audio download link.
                        </p>
                      </div>
                    )}

                  {order.delivery_status !== "sent" && (
                    <div className="mt-5 rounded-xl border border-pink-100 bg-pink-50 p-4">
                      <p className="text-sm font-semibold text-emerald-900">
                        {order.delivery_status === "ready"
                          ? "Your audio is ready for delivery."
                          : "Your music order is being processed."}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        We will update your order when your music is ready.
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        {/* MUSIC RELEASE ONLY ORDERS */}
        <section className="mb-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-emerald-900">
                🎧 Music Release Only Orders
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Track your DistroKid release and access your HyperFollow link.
              </p>
            </div>

            <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-800">
              {musicReleaseOrders.length} Orders
            </span>
          </div>

          {musicReleaseOrders.length === 0 ? (
            <div className="rounded-2xl border border-pink-100 bg-white p-8 text-center shadow-sm">
              <div className="mb-3 text-4xl">🎧</div>
              <h3 className="font-bold text-slate-800">
                No Music Release Only orders yet
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Your Music Release Only orders will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {musicReleaseOrders.map((order) => (
                <article
                  key={order.id}
                  className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-emerald-900">
                        {order.package_name}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {order.song_count} Song Release
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${statusStyle(order.payment_status)}`}
                    >
                      Payment: {readableStatus(order.payment_status)}
                    </span>
                  </div>

                  <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-slate-500">Package Price</p>
                      <p className="mt-1 font-bold text-emerald-800">
                        ₱{formatPrice(order.package_price)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">Order Date</p>
                      <p className="mt-1 text-sm text-slate-700">
                        {formatDate(order.created_at)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">Artist Identity</p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">
                        {order.artist_identity || "Pending Assignment"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">Payment Method</p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">
                        {order.payment_method || "Not yet selected"}
                      </p>
                    </div>

                    <div className="sm:col-span-2">
                      <p className="text-xs text-slate-500">
                        Release Delivery Status
                      </p>
                      <p className="mt-1">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${statusStyle(order.delivery_status)}`}
                        >
                          {readableStatus(order.delivery_status)}
                        </span>
                      </p>
                    </div>
                  </div>

                  {order.hyperfollow_url ? (
                    <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
                      <p className="font-bold text-emerald-900">
                        Your HyperFollow Link is Ready!
                      </p>
                      <p className="mt-1 text-sm text-emerald-800">
                        Your release link is available. Open it to view your music release.
                      </p>

                      <a
                        href={order.hyperfollow_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 inline-flex break-all rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700"
                      >
                        Open My HyperFollow Link
                      </a>

                      <p className="mt-3 break-all text-xs text-emerald-700">
                        {order.hyperfollow_url}
                      </p>

                      {order.delivered_at && (
                        <p className="mt-3 text-xs text-emerald-700">
                          Release email sent: {formatDate(order.delivered_at)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="mt-5 rounded-xl border border-pink-100 bg-pink-50 p-4">
                      <p className="text-sm font-semibold text-emerald-900">
                        {order.payment_status !== "paid"
                          ? "Waiting for payment verification."
                          : "Your release is being processed."}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        Your HyperFollow link will appear here once ADCreativePH has completed the release delivery.
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        {/* LAST UPDATED */}
        {lastUpdated && (
          <p className="mb-5 text-center text-xs text-slate-400">
            Last updated: {lastUpdated.toLocaleTimeString()}
          </p>
        )}

        {/* FOOTER */}
        <footer className="mt-10 border-t border-pink-200 pt-5 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} ADCreativePH. All rights reserved.
        </footer>
      </div>
    </main>
  );
}

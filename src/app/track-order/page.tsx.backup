
"use client";

import { useState } from "react";
import { createClient } from "@/Lib/supabase/Client";

type Order = {
  product_name: string;
  selected_plan: string;
  amount: number;
  order_status: string;
  created_at: string;
  paid_at: string | null;
};

export default function TrackOrderPage() {
  const supabase = createClient();

  const [trackingCode, setTrackingCode] = useState("");
  const [email, setEmail] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  async function trackOrder(e: React.FormEvent) {
    e.preventDefault();

    setLoading(true);
    setError("");
    setOrder(null);
    setSearched(false);

    const { data, error } = await supabase.rpc(
      "track_customer_order",
      {
        p_tracking_code: trackingCode.trim(),
        p_customer_email: email.trim(),
      }
    );

    if (error) {
      setError("Hindi ma-check ang order. Pakisubukan ulit.");
    } else if (!data || data.length === 0) {
      setError("Walang nahanap na order. Suriin ang tracking code at email.");
    } else {
      setOrder(data[0]);
    }

    setSearched(true);
    setLoading(false);
  }

  const statusColor =
    order?.order_status === "paid"
      ? "bg-green-100 text-green-800"
      : order?.order_status === "rejected"
      ? "bg-red-100 text-red-700"
      : "bg-yellow-100 text-yellow-800";

  return (
    <main className="min-h-screen bg-pink-50 px-5 py-12">
      <div className="mx-auto max-w-xl">
        <a
          href="/"
          className="font-semibold text-emerald-950 hover:underline"
        >
          ← Back to Home
        </a>

        <div className="mt-8 rounded-3xl bg-white p-7 shadow-lg sm:p-10">
          <div className="text-center">
            <div className="text-4xl">📦</div>
            <h1 className="mt-3 text-3xl font-black text-emerald-950">
              Track Your Order
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              Enter your tracking code and email to check your order status.
            </p>
          </div>

          <form onSubmit={trackOrder} className="mt-8 space-y-5">
            <div>
              <label className="mb-2 block text-sm font-bold text-gray-700">
                Tracking Code
              </label>
              <input
                type="text"
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value)}
                placeholder="Enter your tracking code"
                required
                className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-emerald-800"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold text-gray-700">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your checkout email"
                required
                className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-emerald-800"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-emerald-950 py-3 font-bold text-white transition hover:bg-emerald-900 disabled:opacity-50"
            >
              {loading ? "Checking..." : "Track Order"}
            </button>
          </form>

          {error && (
            <div className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {order && (
            <div className="mt-7 rounded-2xl border border-gray-200 p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-black text-emerald-950">
                  Order Details
                </h2>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${statusColor}`}
                >
                  {order.order_status}
                </span>
              </div>

              <div className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">Product</span>
                  <strong className="text-right text-gray-900">
                    {order.product_name}
                  </strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">Plan</span>
                  <strong className="text-gray-900">
                    {order.selected_plan}
                  </strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">Amount</span>
                  <strong className="text-gray-900">
                    ₱{Number(order.amount).toLocaleString("en-PH", {
                      minimumFractionDigits: 2,
                    })}
                  </strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">Date Ordered</span>
                  <strong className="text-right text-gray-900">
                    {new Date(order.created_at).toLocaleString("en-PH")}
                  </strong>
                </div>

                {order.paid_at && (
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500">Date Paid</span>
                    <strong className="text-right text-gray-900">
                      {new Date(order.paid_at).toLocaleString("en-PH")}
                    </strong>
                  </div>
                )}
              </div>

              <div className="mt-5 rounded-xl bg-gray-50 p-4 text-sm text-gray-600">
                {order.order_status === "pending" &&
                  "Your payment is waiting for admin verification."}
                {order.order_status === "paid" &&
                  "Your payment has been approved. Thank you for your purchase!"}
                {order.order_status === "rejected" &&
                  "Your payment was rejected. Please contact our support team."}
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

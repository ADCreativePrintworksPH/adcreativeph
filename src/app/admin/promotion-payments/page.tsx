
"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/Lib/supabase/Client";

type PromotionPayment = {
  id: string;
  promotion_id: string;
  payment_plan: string;
  amount: number;
  payment_method: string | null;
  payment_reference: string | null;
  status: string;
  submitted_at: string;
  reviewed_at: string | null;
  period_start: string | null;
  period_end: string | null;
  proof_url: string | null;
  promotion:
    | {
        business_name: string;
        title: string;
      }
    | {
        business_name: string;
        title: string;
      }[]
    | null;
};

const supabase = createClient();

export default function PromotionPaymentsAdminPage() {
  const [payments, setPayments] = useState<PromotionPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [filter, setFilter] = useState("pending");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/admin/review-promotion-payment",
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load payments.");
      }

      setPayments(result.payments || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load promotion payments."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  async function reviewPayment(
    paymentId: string,
    decision: "approved" | "rejected"
  ) {
    const confirmed = window.confirm(
      decision === "approved"
        ? "Approve this payment? The business promotion will be activated."
        : "Reject this payment?"
    );

    if (!confirmed) return;

    setReviewingId(paymentId);
    setMessage("");
    setError("");

    try {
      const response = await fetch(
        "/api/admin/review-promotion-payment",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            payment_id: paymentId,
            decision,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Payment review failed.");
      }

      setMessage(result.message || "Payment reviewed successfully.");
      await loadPayments();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Payment review failed."
      );
    } finally {
      setReviewingId(null);
    }
  }

  const filteredPayments = payments.filter((payment) =>
    filter === "all" ? true : payment.status === filter
  );

  const pendingCount = payments.filter(
    (payment) => payment.status === "pending"
  ).length;

  function getPromotionName(payment: PromotionPayment) {
    if (Array.isArray(payment.promotion)) {
      return payment.promotion[0]?.business_name || "Business";
    }

    return payment.promotion?.business_name || "Business";
  }

  function formatDate(value: string | null) {
    if (!value) return "—";

    return new Date(value).toLocaleString("en-PH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 px-4 py-8 text-slate-800 sm:px-6">
      <div className="mx-auto max-w-7xl">

        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-emerald-700">
              ADCreativePH Admin
            </p>

            <h1 className="mt-2 text-3xl font-black text-emerald-950">
              Promotion Payments
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Review GCash and Maya payment submissions.
            </p>
          </div>

          <button
            type="button"
            onClick={loadPayments}
            disabled={loading}
            className="rounded-xl border border-emerald-700 px-5 py-3 text-sm font-bold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh Payments"}
          </button>
        </div>

        {message && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-pink-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-500">
              Total Payments
            </p>
            <p className="mt-2 text-3xl font-black text-emerald-950">
              {payments.length}
            </p>
          </div>

          <div className="rounded-2xl border border-pink-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-500">
              Pending Review
            </p>
            <p className="mt-2 text-3xl font-black text-amber-600">
              {pendingCount}
            </p>
          </div>

          <div className="rounded-2xl border border-pink-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-500">
              Approved Payments
            </p>
            <p className="mt-2 text-3xl font-black text-emerald-800">
              {payments.filter((p) => p.status === "approved").length}
            </p>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap gap-2">
          {[
            { value: "pending", label: "Pending" },
            { value: "approved", label: "Approved" },
            { value: "rejected", label: "Rejected" },
            { value: "all", label: "All Payments" },
          ].map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setFilter(item.value)}
              className={`rounded-full px-4 py-2 text-sm font-bold ${
                filter === item.value
                  ? "bg-emerald-900 text-white"
                  : "border border-pink-200 bg-white text-slate-600 hover:bg-pink-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rounded-2xl border border-pink-100 bg-white p-10 text-center text-slate-500">
            Loading promotion payments...
          </div>
        ) : filteredPayments.length === 0 ? (
          <div className="rounded-2xl border border-pink-100 bg-white p-10 text-center">
            <h2 className="text-lg font-bold text-emerald-950">
              No payments found
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              There are no payments under this filter.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredPayments.map((payment) => (
              <article
                key={payment.id}
                className="overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-sm"
              >
                <div className="flex flex-col justify-between gap-3 border-b border-pink-100 p-5 sm:flex-row sm:items-start">
                  <div>
                    <h2 className="text-xl font-black text-emerald-950">
                      {getPromotionName(payment)}
                    </h2>

                    <p className="mt-1 text-xs text-slate-400">
                      Payment ID: {payment.id}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      Promotion ID: {payment.promotion_id}
                    </p>
                  </div>

                  <span
                    className={`w-fit rounded-full px-3 py-1 text-xs font-bold uppercase ${
                      payment.status === "approved"
                        ? "bg-emerald-100 text-emerald-800"
                        : payment.status === "rejected"
                        ? "bg-red-100 text-red-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {payment.status}
                  </span>
                </div>

                <div className="grid gap-6 p-5 lg:grid-cols-2">

                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">Plan</span>
                      <strong className="capitalize text-emerald-950">
                        {payment.payment_plan}
                      </strong>
                    </div>

                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">Amount</span>
                      <strong className="text-lg text-emerald-900">
                        ₱{Number(payment.amount).toLocaleString("en-PH")}
                      </strong>
                    </div>

                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">Payment Method</span>
                      <strong className="uppercase">
                        {payment.payment_method || "—"}
                      </strong>
                    </div>

                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">Reference Number</span>
                      <strong className="break-all text-right">
                        {payment.payment_reference || "—"}
                      </strong>
                    </div>

                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">Submitted</span>
                      <strong className="text-right">
                        {formatDate(payment.submitted_at)}
                      </strong>
                    </div>

                    {payment.reviewed_at && (
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-500">Reviewed</span>
                        <strong className="text-right">
                          {formatDate(payment.reviewed_at)}
                        </strong>
                      </div>
                    )}

                    {payment.period_start && (
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-500">Period Start</span>
                        <strong className="text-right">
                          {formatDate(payment.period_start)}
                        </strong>
                      </div>
                    )}

                    {payment.period_end && (
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-500">Period End</span>
                        <strong className="text-right">
                          {formatDate(payment.period_end)}
                        </strong>
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="mb-3 text-sm font-bold text-emerald-950">
                      Payment Proof
                    </p>

                    {payment.proof_url ? (
                      <a
                        href={payment.proof_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block"
                      >
                        <img
                          src={payment.proof_url}
                          alt="Payment proof"
                          className="max-h-80 w-full rounded-xl border border-pink-100 bg-slate-50 object-contain"
                        />
                        <span className="mt-2 inline-block text-sm font-bold text-emerald-800 underline">
                          Open Full Screenshot
                        </span>
                      </a>
                    ) : (
                      <div className="rounded-xl border border-dashed border-pink-200 bg-pink-50 p-8 text-center text-sm text-slate-500">
                        Payment proof unavailable.
                      </div>
                    )}
                  </div>
                </div>

                {payment.status === "pending" && (
                  <div className="flex flex-col gap-3 border-t border-pink-100 bg-pink-50/50 p-5 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      disabled={reviewingId === payment.id}
                      onClick={() =>
                        reviewPayment(payment.id, "rejected")
                      }
                      className="rounded-xl border border-red-300 bg-white px-6 py-3 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      {reviewingId === payment.id
                        ? "Processing..."
                        : "Reject Payment"}
                    </button>

                    <button
                      type="button"
                      disabled={reviewingId === payment.id}
                      onClick={() =>
                        reviewPayment(payment.id, "approved")
                      }
                      className="rounded-xl bg-emerald-800 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
                    >
                      {reviewingId === payment.id
                        ? "Processing..."
                        : "Approve Payment"}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

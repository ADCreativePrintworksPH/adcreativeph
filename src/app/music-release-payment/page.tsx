
"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type PaymentSetting = {
  provider: string;
  qr_url: string | null;
  account_name: string | null;
  account_number: string | null;
  is_active: boolean;
};

type PaymentOrder = {
  id: string;
  package_name: string;
  package_price: number;
  payment_status: string;
};

function MusicReleasePaymentContent() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const router = useRouter();

  const orderId = searchParams.get("order_id");

  const [settings, setSettings] = useState<PaymentSetting[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("GCash");
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState<PaymentOrder | null>(null);

  useEffect(() => {
    async function loadPaymentDetails() {
      try {
        if (!orderId) {
          throw new Error("Missing order reference.");
        }

        const { data: userData, error: authError } =
          await supabase.auth.getUser();

        if (authError || !userData.user?.email_confirmed_at) {
          router.replace("/customer-login");
          return;
        }

        const { data: orderData, error: orderError } = await supabase
          .from("music_release_orders")
          .select("id, package_name, package_price, payment_status")
          .eq("id", orderId)
          .eq("user_id", userData.user.id)
          .maybeSingle();

        if (orderError || !orderData) {
          throw new Error("Order not found or access denied.");
        }

        setOrder(orderData);

        const { data: paymentData, error: paymentError } =
          await supabase
            .from("payment_settings")
            .select(
              "payment_method, account_name, account_number, instructions, qr_code_url, is_active"
            )
            .eq("is_active", true)
            .in("payment_method", ["gcash", "maya"]);

        if (paymentError) {
          console.error("Payment settings error:", paymentError);
          throw new Error("Unable to load payment methods.");
        }

        setSettings(
          (paymentData || []).map((item) => ({
            provider:
              item.payment_method.toLowerCase() === "gcash"
                ? "GCash"
                : "Maya",
            qr_url: item.qr_code_url,
            account_name: item.account_name,
            account_number: item.account_number,
            is_active: item.is_active,
          }))
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load payment details."
        );
      } finally {
        setLoading(false);
      }
    }

    loadPaymentDetails();
  }, [orderId, router, supabase]);

  async function submitProof(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submitting) return;

    setError("");

    try {
      if (!orderId || !order) {
        throw new Error("Order information is missing.");
      }

      if (
        order.payment_status === "pending_verification" ||
        order.payment_status === "paid"
      ) {
        throw new Error("Payment proof has already been submitted.");
      }

      if (!proof) {
        throw new Error("Please select your payment screenshot.");
      }

      if (proof.size <= 0 || proof.size > 5 * 1024 * 1024) {
        throw new Error("Payment proof must not exceed 5MB.");
      }

      const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

      if (!allowedTypes.includes(proof.type)) {
        throw new Error(
          "Only JPG, PNG, and WEBP payment proofs are allowed."
        );
      }

      if (!reference.trim()) {
        throw new Error("Please enter your payment reference number.");
      }

      setSubmitting(true);

      const { data: userData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !userData.user?.email_confirmed_at) {
        throw new Error("Please log in using your verified account.");
      }

      const extension = proof.name.split(".").pop()?.toLowerCase();

      if (!extension || !["jpg", "jpeg", "png", "webp"].includes(extension)) {
        throw new Error("Invalid payment proof file extension.");
      }

      const filePath =
        `music-release-orders/${orderId}/${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("payment-proofs")
        .upload(filePath, proof, {
          contentType: proof.type,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(
          "Unable to upload payment proof. " + uploadError.message
        );
      }

      const response = await fetch("/api/create-music-release-payment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          order_id: orderId,
          payment_method: paymentMethod,
          payment_reference: reference.trim(),
          proof_path: filePath,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to submit payment proof.");
      }

      setOrder((current) =>
        current
          ? { ...current, payment_status: "pending_verification" }
          : current
      );

      setProof(null);
      setReference("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Payment submission failed."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <main className="p-10 text-center">Loading payment details...</main>;
  }

  return (
    <main className="min-h-screen bg-pink-50 px-5 py-12">
      <div className="mx-auto max-w-3xl rounded-3xl bg-white p-6 shadow-lg md:p-10">
        <h1 className="text-3xl font-black text-emerald-900">
          Music Release Only Payment
        </h1>

        {error && (
          <p className="mt-5 rounded-xl bg-red-50 p-4 text-red-700">
            {error}
          </p>
        )}

        {order && (
          <div className="mt-6 rounded-2xl border border-pink-100 p-5">
            <p className="text-sm text-slate-500">Order ID</p>
            <p className="break-all font-bold">{order.id}</p>
            <p className="mt-3 text-slate-500">{order.package_name}</p>
            <p className="text-3xl font-black text-emerald-800">
              ₱{Number(order.package_price).toLocaleString("en-PH")}
            </p>
          </div>
        )}

        {order?.payment_status === "pending_verification" ? (
          <div className="mt-6 rounded-xl bg-emerald-50 p-6 text-emerald-800">
            <p className="text-lg font-bold">
              Payment Proof Submitted
            </p>
            <p className="mt-2">
              Your payment proof has been submitted successfully. Please wait
              for admin verification. You do not need to submit it again.
            </p>
          </div>
        ) : order?.payment_status === "paid" ? (
          <div className="mt-6 rounded-xl bg-emerald-50 p-6 text-emerald-800">
            <p className="text-lg font-bold">Payment Verified</p>
            <p className="mt-2">
              Your payment has been verified by the admin.
            </p>
          </div>
        ) : (
          <>
            <h2 className="mt-8 text-xl font-bold">Payment Methods</h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {settings.map((item) => (
                <button
                  key={item.provider}
                  type="button"
                  onClick={() => setPaymentMethod(item.provider)}
                  className={`rounded-xl border p-4 text-left ${
                    paymentMethod === item.provider
                      ? "border-emerald-700 bg-emerald-50"
                      : "border-pink-200"
                  }`}
                >
                  <p className="font-bold">{item.provider}</p>

                  {item.account_name && (
                    <p className="mt-2 text-sm">{item.account_name}</p>
                  )}

                  {item.account_number && (
                    <p className="text-sm">{item.account_number}</p>
                  )}

                  {item.qr_url && (
                    <img
                      src={item.qr_url}
                      alt={`${item.provider} QR code`}
                      className="mt-3 max-h-64 w-full rounded-lg object-contain"
                    />
                  )}
                </button>
              ))}
            </div>

            {settings.length === 0 && (
              <p className="mt-4 text-sm text-red-600">
                No active payment methods are available. Please contact
                support.
              </p>
            )}

            <form onSubmit={submitProof} className="mt-8 space-y-5">
              <div>
                <label className="font-semibold">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-pink-200 p-3"
                >
                  {settings.map((item) => (
                    <option key={item.provider} value={item.provider}>
                      {item.provider}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold">
                  Payment Reference Number
                </label>
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  required
                  maxLength={100}
                  className="mt-2 w-full rounded-xl border border-pink-200 p-3"
                />
              </div>

              <div>
                <label className="font-semibold">Payment Screenshot</label>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  required
                  onChange={(e) => setProof(e.target.files?.[0] || null)}
                  className="mt-2 w-full rounded-xl border border-pink-200 p-3"
                />
                <p className="mt-1 text-xs text-slate-500">
                  JPG, PNG, WEBP. Maximum 5MB.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting || settings.length === 0}
                className="w-full rounded-xl bg-emerald-800 p-4 font-bold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Submitting..." : "Submit Payment Proof"}
              </button>
            </form>
          </>
        )}

        <button
          type="button"
          onClick={() => router.push("/customer-dashboard")}
          className="mt-6 w-full rounded-xl border border-pink-200 p-3 font-semibold text-slate-700"
        >
          Back to Customer Dashboard
        </button>
      </div>
    </main>
  );
}

export default function MusicReleasePaymentPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center">Loading payment page...</div>
      }
    >
      <MusicReleasePaymentContent />
    </Suspense>
  );
}

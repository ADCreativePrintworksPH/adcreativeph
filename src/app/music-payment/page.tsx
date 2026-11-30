
"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type MusicOrder = {
  id: string;
  customer_name: string;
  customer_email: string;
  package_name: string;
  package_price: number;
  payment_status: string;
};

type PaymentSetting = {
  payment_method: "gcash" | "maya";
  account_name: string | null;
  account_number: string | null;
  instructions: string | null;
  qr_code_url: string | null;
  is_active: boolean;
};

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

function MusicPaymentContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("order_id") || "";

  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [order, setOrder] = useState<MusicOrder | null>(null);
  const [payments, setPayments] = useState<PaymentSetting[]>([]);
  const [paymentMethod, setPaymentMethod] =
    useState<"gcash" | "maya">("gcash");

  const [reference, setReference] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);

  const [loadingOrder, setLoadingOrder] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const [orderLoaded, setOrderLoaded] = useState(false);

  const selectedPayment = payments.find(
    (payment) => payment.payment_method === paymentMethod
  );

  async function loadOrder(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");

    if (!orderId) {
      setMessage("Missing order ID. Please return to your music order.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMessage("Please enter a valid email address.");
      return;
    }

    setLoadingOrder(true);

    try {
      const response = await fetch(
        `/api/music-payment?order_id=${encodeURIComponent(orderId)}&email=${encodeURIComponent(email.trim())}`,
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load music order.");
      }

      setOrder(result.order as MusicOrder);
      setPayments((result.payments || []) as PaymentSetting[]);

      const activePayments = (result.payments || []) as PaymentSetting[];

      if (
        !activePayments.some(
          (payment) => payment.payment_method === paymentMethod
        )
      ) {
        setPaymentMethod(
          activePayments.some(
            (payment) => payment.payment_method === "gcash"
          )
            ? "gcash"
            : "maya"
        );
      }

      setOrderLoaded(true);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to load your order."
      );
    } finally {
      setLoadingOrder(false);
    }
  }

  async function submitPayment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");

    if (!order) {
      setMessage("Please load your order first.");
      return;
    }

    if (!selectedPayment) {
      setMessage("No active payment method is available.");
      return;
    }

    if (!reference.trim()) {
      setMessage("Please enter your payment reference number.");
      return;
    }

    if (!proofFile) {
      setMessage("Please upload your payment screenshot.");
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.includes(proofFile.type)) {
      setMessage("JPG, PNG, or WEBP images only.");
      return;
    }

    if (proofFile.size > MAX_FILE_SIZE) {
      setMessage("Maximum file size is 5MB.");
      return;
    }

    setSubmitting(true);

    try {
      const safeFileName = proofFile.name.replace(
        /[^a-zA-Z0-9._-]/g,
        "_"
      );

      const filePath =
        `music-orders/${order.id}/${crypto.randomUUID()}-${safeFileName}`;

      // Upload the payment screenshot to the existing private bucket.
      const { error: uploadError } = await supabase.storage
        .from("payment-proofs")
        .upload(filePath, proofFile, {
          contentType: proofFile.type,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(
          "Payment screenshot upload failed: " + uploadError.message
        );
      }

      // Submit payment details for server-side verification.
      const response = await fetch("/api/music-payment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          order_id: order.id,
          email: email.trim(),
          payment_method: paymentMethod,
          payment_reference: reference.trim(),
          proof_path: filePath,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to submit payment proof."
        );
      }

      setSuccess(true);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "An error occurred while submitting payment."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!orderId) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-pink-50 p-5">
        <div className="max-w-lg w-full bg-white rounded-3xl p-8 text-center shadow-sm">
          <h1 className="text-2xl font-black text-emerald-950">
            Missing Music Order
          </h1>
          <p className="text-gray-600 mt-3">
            Walang order ID. Bumalik sa AI Music Order form at mag-submit muna ng order.
          </p>
          <a href="/" className="inline-block mt-5 font-bold text-emerald-800">
            Back to Home
          </a>
        </div>
      </main>
    );
  }

  if (success) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 p-5 flex items-center justify-center">
        <div className="max-w-lg w-full bg-white rounded-3xl border border-emerald-100 shadow-sm p-8 text-center">
          <div className="text-6xl mb-4">✅</div>

          <h1 className="text-3xl font-black text-emerald-950">
            Payment Proof Submitted!
          </h1>

          <p className="text-gray-600 mt-4 leading-7">
            Natanggap na namin ang iyong payment reference at screenshot.
            Iva-verify muna ng ADCreativePH administrator ang iyong payment.
          </p>

          <div className="mt-6 rounded-xl bg-yellow-50 p-4">
            <p className="font-bold text-yellow-800">
              Payment Status: Pending Verification
            </p>
          </div>

          <p className="text-sm text-gray-500 mt-5">
            Order ID: {orderId}
          </p>

          <a
            href="/"
            className="mt-7 block w-full rounded-xl bg-emerald-950 px-5 py-3 font-bold text-white hover:bg-emerald-800"
          >
            Back to Home
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 p-5 md:p-8">
      <div className="max-w-3xl mx-auto">
        <a href="/" className="font-bold text-emerald-800 hover:underline">
          ← Back to Home
        </a>

        <div className="mt-6 mb-8">
          <p className="text-sm font-bold tracking-wider text-emerald-700">
            ADCREATIVEPH MUSIC
          </p>
          <h1 className="text-3xl md:text-4xl font-black text-emerald-950 mt-2">
            Music Payment
          </h1>
          <p className="text-gray-600 mt-2">
            Complete your payment and upload your receipt for verification.
          </p>
        </div>

        {!orderLoaded && (
          <section className="bg-white rounded-3xl border border-pink-100 shadow-sm p-6">
            <h2 className="text-xl font-black text-emerald-950">
              Verify Your Order
            </h2>

            <p className="text-sm text-gray-500 mt-2">
              Enter the email address you used when submitting your AI Music Order.
            </p>

            <form onSubmit={loadOrder} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">
                  Order ID
                </label>
                <input
                  readOnly
                  value={orderId}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">
                  Email Address
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your order email"
                  className="w-full rounded-xl border border-gray-200 p-3 outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {message && (
                <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={loadingOrder}
                className="w-full rounded-xl bg-emerald-950 px-5 py-3 font-bold text-white disabled:opacity-50"
              >
                {loadingOrder ? "Loading Order..." : "Continue to Payment"}
              </button>
            </form>
          </section>
        )}

        {orderLoaded && order && (
          <form onSubmit={submitPayment} className="space-y-6">
            <section className="bg-white rounded-3xl border border-pink-100 shadow-sm p-6">
              <h2 className="text-xl font-black text-emerald-950 mb-4">
                Your Music Order
              </h2>

              <div className="space-y-2 text-sm">
                <p>
                  <span className="text-gray-500">Customer:</span>{" "}
                  <strong>{order.customer_name}</strong>
                </p>
                <p>
                  <span className="text-gray-500">Email:</span>{" "}
                  <strong>{order.customer_email}</strong>
                </p>
                <p>
                  <span className="text-gray-500">Package:</span>{" "}
                  <strong>{order.package_name}</strong>
                </p>
              </div>

              <div className="mt-5 rounded-xl bg-emerald-50 p-5 flex items-center justify-between gap-3">
                <span className="font-bold text-emerald-950">
                  Total Amount
                </span>
                <span className="text-2xl font-black text-emerald-900">
                  ₱{Number(order.package_price).toLocaleString("en-PH")}
                </span>
              </div>

              {order.payment_status !== "unpaid" && (
                <p className="mt-4 rounded-xl bg-yellow-50 p-4 text-sm font-bold text-yellow-800">
                  This order already has a payment submission or has been processed.
                  Current status: {order.payment_status}
                </p>
              )}
            </section>

            {order.payment_status === "unpaid" && (
              <>
                <section className="bg-white rounded-3xl border border-pink-100 shadow-sm p-6">
                  <h2 className="text-xl font-black text-emerald-950 mb-4">
                    Payment Method
                  </h2>

                  {payments.length === 0 ? (
                    <p className="rounded-xl bg-yellow-50 p-4 text-sm text-yellow-800">
                      Walang active GCash o Maya payment account. Please contact the administrator.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        {payments.map((payment) => (
                          <button
                            key={payment.payment_method}
                            type="button"
                            onClick={() => setPaymentMethod(payment.payment_method)}
                            className={`rounded-xl border-2 p-4 font-black ${
                              paymentMethod === payment.payment_method
                                ? "border-emerald-800 bg-emerald-50 text-emerald-900"
                                : "border-gray-200 text-gray-600"
                            }`}
                          >
                            {payment.payment_method.toUpperCase()}
                          </button>
                        ))}
                      </div>

                      {selectedPayment && (
                        <div className="mt-5 rounded-2xl bg-emerald-50 p-5">
                          <p className="font-black text-emerald-950">
                            Send payment to:
                          </p>

                          {selectedPayment.qr_code_url ? (
                            <div className="mt-4 rounded-xl bg-white p-4 text-center">
                              <p className="text-sm font-bold text-emerald-900 mb-3">
                                Scan this {selectedPayment.payment_method.toUpperCase()} QR Code
                              </p>

                              <img
                                src={selectedPayment.qr_code_url}
                                alt="Payment QR Code"
                                className="mx-auto w-full max-w-xs rounded-lg object-contain"
                              />
                            </div>
                          ) : (
                            <p className="mt-3 rounded-xl bg-yellow-50 p-3 text-sm text-yellow-800">
                              No QR code has been uploaded for this payment method.
                            </p>
                          )}

                          <p className="mt-4 text-sm text-gray-600">
                            Account Name
                          </p>
                          <p className="font-bold text-gray-900">
                            {selectedPayment.account_name || "Not provided"}
                          </p>

                          <p className="mt-3 text-sm text-gray-600">
                            Account Number
                          </p>
                          <p className="text-xl font-black text-emerald-900">
                            {selectedPayment.account_number || "Not provided"}
                          </p>

                          {selectedPayment.instructions && (
                            <p className="mt-4 text-sm text-gray-700 whitespace-pre-wrap">
                              {selectedPayment.instructions}
                            </p>
                          )}

                          <p className="mt-4 rounded-xl bg-white p-3 text-sm font-bold text-emerald-900">
                            Please pay exactly ₱{Number(order.package_price).toLocaleString("en-PH")}.
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </section>

                <section className="bg-white rounded-3xl border border-pink-100 shadow-sm p-6">
                  <h2 className="text-xl font-black text-emerald-950 mb-4">
                    Payment Confirmation
                  </h2>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">
                        Payment Reference Number
                      </label>
                      <input
                        required
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                        placeholder="Enter GCash transaction reference"
                        className="w-full rounded-xl border border-gray-200 p-3 outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">
                        Upload Payment Screenshot (Max 5MB)
                      </label>
                      <input
                        required
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={(e) =>
                          setProofFile(e.target.files?.[0] || null)
                        }
                        className="w-full rounded-xl border border-gray-200 p-3 text-sm"
                      />

                      {proofFile && (
                        <p className="mt-2 text-sm text-emerald-800">
                          Selected: {proofFile.name}
                        </p>
                      )}
                    </div>
                  </div>
                </section>

                {message && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
                    {message}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || payments.length === 0}
                  className="w-full rounded-xl bg-emerald-950 hover:bg-emerald-800 disabled:opacity-50 text-white font-black py-4 text-lg"
                >
                  {submitting ? "Submitting Payment Proof..." : "Submit Payment Proof"}
                </button>

                <p className="text-center text-xs text-gray-500">
                  Your payment will remain pending until an administrator verifies your receipt.
                </p>
              </>
            )}
          </form>
        )}
      </div>
    </main>
  );
}

export default function MusicPaymentPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-pink-50">
          <p className="font-bold text-emerald-900">
            Loading Music Payment...
          </p>
        </main>
      }
    >
      <MusicPaymentContent />
    </Suspense>
  );
}

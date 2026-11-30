
"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type Product = {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  price: number | null;
  lifetime: number | null;
  monthly: number | null;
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

function CheckoutContent() {
  const searchParams = useSearchParams();
  const productId = searchParams.get("id") || searchParams.get("product");

  const [product, setProduct] = useState<Product | null>(null);
  const [payments, setPayments] = useState<PaymentSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [trackingCode, setTrackingCode] = useState("");

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [plan, setPlan] = useState<"lifetime" | "monthly">("lifetime");
  const [paymentMethod, setPaymentMethod] =
    useState<"gcash" | "maya">("gcash");
  const [reference, setReference] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);

  const supabase = createClient();

  useEffect(() => {
    async function loadCheckout() {
      if (!productId) {
        setMessage(
          "Walang product ID. Bumalik sa products page at pumili ng product."
        );
        setLoading(false);
        return;
      }

      const [productResult, paymentResult] = await Promise.all([
        supabase
          .from("apps")
          .select("id, name, description, image_url, price, lifetime, monthly")
          .eq("id", productId)
          .single(),
        supabase
          .from("payment_settings")
          .select("*")
          .eq("is_active", true),
      ]);

      if (productResult.error || !productResult.data) {
        setMessage("Hindi makita ang product. Pakisubukang muli.");
        setLoading(false);
        return;
      }

      setProduct(productResult.data as Product);
      setPayments((paymentResult.data || []) as PaymentSetting[]);

      const item = productResult.data as Product;
      const lifetimePrice = Number(item.lifetime || item.price || 0);
      const monthlyPrice = Number(item.monthly || 0);

      if (lifetimePrice <= 0 && monthlyPrice > 0) {
        setPlan("monthly");
      }

      setLoading(false);
    }

    loadCheckout();
  }, [productId]);

  const lifetimePrice = Number(product?.lifetime || product?.price || 0);
  const monthlyPrice = Number(product?.monthly || 0);

  const selectedAmount =
    plan === "lifetime" ? lifetimePrice : monthlyPrice;

  const availablePayments = payments.filter(
    (payment) => payment.is_active
  );

  const selectedPayment = availablePayments.find(
    (payment) => payment.payment_method === paymentMethod
  );

  async function submitOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");

    if (!product) {
      setMessage("Product information is missing.");
      return;
    }

    if (!customerName.trim() || !customerEmail.trim()) {
      setMessage("Please enter your name and email.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setMessage("Please enter a valid email address.");
      return;
    }

    if (selectedAmount <= 0) {
      setMessage("Walang valid price para sa napiling plan.");
      return;
    }

    if (!selectedPayment) {
      setMessage(
        "Walang active payment method. Please contact the website administrator."
      );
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
      setMessage("JPG, PNG, o WEBP images lamang ang puwedeng i-upload.");
      return;
    }

    if (proofFile.size > MAX_FILE_SIZE) {
      setMessage("Maximum file size ay 5MB.");
      return;
    }

    setSubmitting(true);

    try {
      const safeFileName = proofFile.name.replace(
        /[^a-zA-Z0-9._-]/g,
        "_"
      );

      const filePath = `${crypto.randomUUID()}-${safeFileName}`;

      // Upload payment screenshot.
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

      // Create order through secure server API.
      // Admin Gmail notification is handled inside this API.
      const orderResponse = await fetch("/api/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          customer_name: customerName.trim(),
          customer_email: customerEmail.trim(),
          product_id: product.id,
          product_name: product.name,
          selected_plan: plan,
          amount: selectedAmount,
          payment_method: paymentMethod,
          payment_reference: reference.trim(),
          proof_url: filePath,
        }),
      });

      const orderResult = await orderResponse.json();

      if (!orderResponse.ok || !orderResult.success) {
        throw new Error(
          orderResult.error || "Unable to submit your order."
        );
      }

      const newTrackingCode = orderResult.tracking_code;

      setTrackingCode(newTrackingCode);
      setSuccess(true);
      setCustomerName("");
      setCustomerEmail("");
      setReference("");
      setProofFile(null);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "May error sa pag-submit ng order."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-pink-50">
        <p className="font-bold text-emerald-900">
          Loading checkout...
        </p>
      </main>
    );
  }

  if (success) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 p-5 flex items-center justify-center">
        <div className="max-w-lg w-full bg-white rounded-3xl border border-emerald-100 shadow-sm p-8 text-center">
          <div className="text-6xl mb-4">✅</div>

          <h1 className="text-3xl font-black text-emerald-950">
            Order Submitted!
          </h1>

          <p className="text-gray-600 mt-4 leading-7">
            Natanggap na namin ang iyong order at payment screenshot.
            Pending pa ang verification ng payment mo.
          </p>

          <div className="mt-6 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50 p-5">
            <p className="text-sm font-bold text-emerald-800">
              YOUR TRACKING CODE
            </p>

            <p className="mt-3 break-all text-lg font-black text-emerald-950">
              {trackingCode}
            </p>

            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(trackingCode)}
              className="mt-4 rounded-lg bg-white border border-emerald-300 px-4 py-2 text-sm font-bold text-emerald-900 hover:bg-emerald-100"
            >
              Copy Tracking Code
            </button>
          </div>

          <p className="mt-5 text-sm font-semibold text-yellow-700 bg-yellow-50 rounded-xl p-3">
            Order Status: PENDING
          </p>

          <p className="text-sm text-gray-500 mt-4">
            Itago ang tracking code. Kakailanganin mo ito kasama ng iyong email
            para ma-check ang order status.
          </p>

          <a
            href="/track-order"
            className="mt-7 block w-full rounded-xl bg-emerald-950 px-5 py-3 font-bold text-white hover:bg-emerald-800"
          >
            Track My Order →
          </a>

          <button
            onClick={() => (window.location.href = "/")}
            className="mt-3 w-full rounded-xl border border-emerald-900 px-5 py-3 font-bold text-emerald-950 hover:bg-emerald-50"
          >
            Back to Home
          </button>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="min-h-screen bg-pink-50 p-6 flex items-center justify-center">
        <div className="bg-white rounded-2xl p-8 max-w-lg w-full text-center">
          <h1 className="text-2xl font-black text-emerald-950">
            Checkout Unavailable
          </h1>
          <p className="text-gray-600 mt-3">{message}</p>
          <a
            href="/"
            className="inline-block mt-5 text-emerald-800 font-bold"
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
        <a href="/" className="text-emerald-800 font-bold hover:underline">
          ← Back to Home
        </a>

        <div className="mt-6 mb-8">
          <p className="text-sm font-bold text-emerald-700">
            ADCREATIVEPH
          </p>
          <h1 className="text-3xl md:text-4xl font-black text-emerald-950 mt-2">
            Secure Checkout
          </h1>
          <p className="text-gray-500 mt-2">
            Complete your details and submit your payment proof.
          </p>
        </div>

        <form onSubmit={submitOrder} className="space-y-6">
          <section className="bg-white rounded-3xl border border-pink-100 shadow-sm p-6">
            <h2 className="text-xl font-black text-emerald-950 mb-4">
              Your Product
            </h2>

            {product.image_url && (
              <img
                src={product.image_url}
                alt={product.name}
                className="w-full max-h-64 object-contain rounded-xl bg-gray-50 mb-4"
              />
            )}

            <h3 className="text-2xl font-black text-emerald-950">
              {product.name}
            </h3>

            {product.description && (
              <p className="text-gray-500 mt-2">
                {product.description}
              </p>
            )}

            <div className="mt-5 space-y-3">
              {lifetimePrice > 0 && (
                <label className="flex items-center justify-between gap-3 border rounded-xl p-4 cursor-pointer">
                  <span>
                    <span className="block font-bold text-gray-800">
                      Lifetime Access
                    </span>
                    <span className="text-sm text-gray-500">
                      One-time payment
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-black text-emerald-800">
                      ₱{lifetimePrice.toLocaleString("en-PH")}
                    </span>
                    <input
                      type="radio"
                      name="plan"
                      checked={plan === "lifetime"}
                      onChange={() => setPlan("lifetime")}
                      className="accent-emerald-800 mt-2"
                    />
                  </span>
                </label>
              )}

              {monthlyPrice > 0 && (
                <label className="flex items-center justify-between gap-3 border rounded-xl p-4 cursor-pointer">
                  <span>
                    <span className="block font-bold text-gray-800">
                      Monthly Access
                    </span>
                    <span className="text-sm text-gray-500">
                      Monthly payment
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-black text-emerald-800">
                      ₱{monthlyPrice.toLocaleString("en-PH")}
                    </span>
                    <input
                      type="radio"
                      name="plan"
                      checked={plan === "monthly"}
                      onChange={() => setPlan("monthly")}
                      className="accent-emerald-800 mt-2"
                    />
                  </span>
                </label>
              )}
            </div>

            <div className="mt-5 p-4 bg-emerald-50 rounded-xl flex justify-between items-center">
              <span className="font-bold text-emerald-950">
                Total Amount
              </span>
              <span className="text-2xl font-black text-emerald-900">
                ₱{selectedAmount.toLocaleString("en-PH")}
              </span>
            </div>
          </section>

          <section className="bg-white rounded-3xl border border-pink-100 shadow-sm p-6">
            <h2 className="text-xl font-black text-emerald-950 mb-4">
              Customer Information
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">
                  Full Name
                </label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-gray-200 p-3 outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">
                  Email Address
                </label>
                <input
                  required
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="Enter your email"
                  className="w-full rounded-xl border border-gray-200 p-3 outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          </section>

          <section className="bg-white rounded-3xl border border-pink-100 shadow-sm p-6">
            <h2 className="text-xl font-black text-emerald-950 mb-4">
              Payment Method
            </h2>

            {availablePayments.length === 0 ? (
              <p className="bg-yellow-50 text-yellow-800 rounded-xl p-4 text-sm">
                Wala pang active GCash o Maya payment account. Pakibalikan mamaya.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {availablePayments.map((payment) => (
                    <button
                      type="button"
                      key={payment.payment_method}
                      onClick={() =>
                        setPaymentMethod(payment.payment_method)
                      }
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
                          Scan this{" "}
                          {selectedPayment.payment_method.toUpperCase()} QR Code
                        </p>
                        <img
                          src={selectedPayment.qr_code_url}
                          alt={`${selectedPayment.payment_method.toUpperCase()} Payment QR Code`}
                          className="mx-auto w-full max-w-xs rounded-lg object-contain"
                        />
                        <p className="mt-3 text-xs text-gray-500">
                          I-scan ang QR code gamit ang iyong payment app.
                        </p>
                      </div>
                    ) : (
                      <p className="mt-3 rounded-xl bg-yellow-50 p-3 text-sm text-yellow-800">
                        Wala pang uploaded QR code para sa payment method na ito.
                      </p>
                    )}

                    <p className="mt-4 text-sm text-gray-600">
                      Account Name
                    </p>
                    <p className="font-bold text-gray-900">
                      {selectedPayment.account_name || "Not yet provided"}
                    </p>

                    <p className="mt-3 text-sm text-gray-600">
                      Account Number
                    </p>
                    <p className="font-black text-xl text-emerald-900">
                      {selectedPayment.account_number || "Not yet provided"}
                    </p>

                    {selectedPayment.instructions && (
                      <p className="mt-4 text-sm text-gray-700 whitespace-pre-wrap">
                        {selectedPayment.instructions}
                      </p>
                    )}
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
                  placeholder="Enter transaction reference number"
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
                  <p className="text-sm text-emerald-800 mt-2">
                    Selected: {proofFile.name}
                  </p>
                )}
              </div>
            </div>
          </section>

          {message && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm font-semibold">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || availablePayments.length === 0}
            className="w-full rounded-xl bg-emerald-950 hover:bg-emerald-800 disabled:opacity-50 text-white font-black py-4 text-lg"
          >
            {submitting ? "Submitting Order..." : "Submit Order"}
          </button>

          <p className="text-center text-xs text-gray-500">
            Your order will remain pending until the administrator verifies
            your payment. Do not submit false payment information.
          </p>
        </form>
      </div>
    </main>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-pink-50">
          Loading checkout...
        </main>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}

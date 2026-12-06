
"use client";

import { useState, type FormEvent } from "react";

type PaymentSetting = {
  payment_method: string;
  account_name: string | null;
  account_number: string | null;
  instructions: string | null;
  is_active: boolean;
  qr_code_url: string | null;
};

type PromotionDetails = {
  promotion: {
    id: string;
    business_name: string;
    title: string;
    package_name: string | null;
    payment_plan: string | null;
    payment_status: string;
  };
  payment_settings: PaymentSetting[];
  prices: {
    monthly: number;
    lifetime: number;
  };
};

export default function PromotionPaymentPage() {
  const [promotionId, setPromotionId] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [details, setDetails] = useState<PromotionDetails | null>(null);

  const [paymentPlan, setPaymentPlan] = useState("monthly");
  const [paymentMethod, setPaymentMethod] = useState("gcash");
  const [paymentReference, setPaymentReference] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);

  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function resetVerification() {
    setOtp("");
    setVerificationToken("");
    setDetails(null);
    setSubmitted(false);
    setPaymentReference("");
    setProofFile(null);
    setMessage("");
    setError("");
  }

  async function sendOtp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setMessage("");
    resetVerification();

    const id = promotionId.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!id || !normalizedEmail) {
      setError("Ilagay ang Promotion ID at registered application email.");
      return;
    }

    setSendingOtp(true);

    try {
      const response = await fetch("/api/send-promotion-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          promotion_id: id,
          email: normalizedEmail,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Hindi naipadala ang OTP.");
      }

      setMessage(
        "Naipadala na ang 6-digit OTP sa iyong registered email. Tingnan ang inbox o spam folder."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "May error sa pagpapadala ng OTP."
      );
    } finally {
      setSendingOtp(false);
    }
  }

  async function verifyOtp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setMessage("");
    setDetails(null);
    setVerificationToken("");

    const id = promotionId.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Maglagay ng valid na 6-digit OTP.");
      return;
    }

    setVerifyingOtp(true);

    try {
      const response = await fetch("/api/verify-promotion-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          promotion_id: id,
          email: normalizedEmail,
          otp: otp.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Hindi ma-verify ang OTP.");
      }

      if (!result.verification_token) {
        throw new Error("Hindi nakatanggap ng verification token.");
      }

      const token = result.verification_token;
      setVerificationToken(token);

      const params = new URLSearchParams({
        promotion_id: id,
        email: normalizedEmail,
        verification_token: token,
      });

      const detailsResponse = await fetch(
        `/api/promotion-payment-details?${params.toString()}`
      );

      const detailsResult = await detailsResponse.json();

      if (!detailsResponse.ok) {
        throw new Error(
          detailsResult.error || "Hindi makuha ang payment details."
        );
      }

      setDetails(detailsResult);

      const firstMethod =
        detailsResult.payment_settings?.[0]?.payment_method;

      if (firstMethod) {
        setPaymentMethod(firstMethod);
      }

      setMessage(
        "Matagumpay na na-verify ang iyong email. Maaari ka nang magpatuloy sa payment."
      );
    } catch (err) {
      setVerificationToken("");
      setDetails(null);

      setError(
        err instanceof Error
          ? err.message
          : "May error sa OTP verification."
      );
    } finally {
      setVerifyingOtp(false);
    }
  }

  async function submitPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setMessage("");

    if (!details || !verificationToken) {
      setError("I-verify muna ang iyong email gamit ang OTP.");
      return;
    }

    if (!paymentReference.trim()) {
      setError("Ilagay ang payment reference number.");
      return;
    }

    if (!proofFile) {
      setError("Mag-upload muna ng payment proof.");
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();

      formData.append("promotion_id", details.promotion.id);
      formData.append("customer_email", email.trim().toLowerCase());
      formData.append("payment_plan", paymentPlan);
      formData.append("payment_method", paymentMethod);
      formData.append("payment_reference", paymentReference.trim());
      formData.append("proof_file", proofFile);
      formData.append("verification_token", verificationToken);

      const response = await fetch("/api/create-promotion-payment", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Hindi naisumite ang payment.");
      }

      setSubmitted(true);
      setMessage(
        "Matagumpay na naisumite ang payment proof. Hintayin ang review at approval ng ADCreativePH admin."
      );

      setPaymentReference("");
      setProofFile(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "May error sa payment submission."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const selectedSetting = details?.payment_settings.find(
    (item) => item.payment_method === paymentMethod
  );

  const selectedPrice =
    paymentPlan === "monthly"
      ? details?.prices.monthly ?? 100
      : details?.prices.lifetime ?? 1500;

  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 px-4 py-10 text-slate-800">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 text-center">
          <p className="text-sm font-bold uppercase tracking-widest text-emerald-700">
            ADCreativePH
          </p>

          <h1 className="mt-2 text-3xl font-bold text-emerald-950">
            Business Promotion Payment
          </h1>

          <p className="mt-2 text-sm text-slate-600">
            Complete your payment submission to activate your business promotion.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {message && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            {message}
          </div>
        )}

        <section className="rounded-2xl border border-pink-100 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="mb-5 text-xl font-bold text-emerald-950">
            Verify Your Application
          </h2>

          <form onSubmit={sendOtp} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-semibold">
                Promotion ID
              </label>

              <input
                type="text"
                value={promotionId}
                onChange={(e) => {
                  setPromotionId(e.target.value);
                  resetVerification();
                }}
                placeholder="Enter your promotion ID"
                required
                disabled={sendingOtp || verifyingOtp}
                className="w-full rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold">
                Application Email
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  resetVerification();
                }}
                placeholder="Enter the email used in your application"
                required
                disabled={sendingOtp || verifyingOtp}
                className="w-full rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-700"
              />
            </div>

            <button
              type="submit"
              disabled={sendingOtp || verifyingOtp}
              className="w-full rounded-xl bg-emerald-800 px-5 py-3 font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              {sendingOtp ? "Sending OTP..." : "Send OTP to My Email"}
            </button>
          </form>

          <div className="mt-6 border-t border-pink-100 pt-5">
            <form onSubmit={verifyOtp} className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-semibold">
                  6-Digit Verification Code
                </label>

                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(e) =>
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="Enter your 6-digit OTP"
                  required
                  className="w-full rounded-xl border border-pink-200 px-4 py-3 text-center text-xl font-bold tracking-[0.4em] outline-none focus:border-emerald-700"
                />

                <p className="mt-2 text-xs text-slate-500">
                  Check your registered email inbox or spam folder. The OTP is valid for 5 minutes.
                </p>
              </div>

              <button
                type="submit"
                disabled={
                  verifyingOtp ||
                  sendingOtp ||
                  otp.length !== 6
                }
                className="w-full rounded-xl border border-emerald-800 bg-white px-5 py-3 font-bold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50"
              >
                {verifyingOtp ? "Verifying OTP..." : "Verify OTP"}
              </button>
            </form>
          </div>
        </section>

        {details && verificationToken && (
          <section className="mt-6 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-7">
            <div className="mb-6 border-b border-emerald-100 pb-5">
              <p className="text-sm text-slate-500">
                Approved Business
              </p>

              <h2 className="mt-1 text-2xl font-bold text-emerald-950">
                {details.promotion.business_name}
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {details.promotion.package_name || "Business Promotion"}
              </p>

              <span className="mt-3 inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase text-emerald-800">
                Email Verified
              </span>
            </div>

            {submitted ? (
              <div className="rounded-xl bg-emerald-50 p-5 text-center">
                <h3 className="text-lg font-bold text-emerald-900">
                  Payment Submitted!
                </h3>

                <p className="mt-2 text-sm text-emerald-800">
                  {message}
                </p>

                <p className="mt-3 text-xs text-slate-500">
                  Your promotion will only become active after admin approval.
                </p>
              </div>
            ) : (
              <form onSubmit={submitPayment} className="space-y-6">
                <div>
                  <h3 className="mb-3 font-bold text-emerald-950">
                    Choose Your Promotion Plan
                  </h3>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setPaymentPlan("monthly")}
                      className={`rounded-xl border p-4 text-left ${
                        paymentPlan === "monthly"
                          ? "border-emerald-700 bg-emerald-50"
                          : "border-pink-200"
                      }`}
                    >
                      <p className="font-bold text-emerald-950">
                        Monthly
                      </p>

                      <p className="mt-1 text-2xl font-bold text-emerald-800">
                        ₱100
                      </p>

                      <p className="text-xs text-slate-500">
                        Valid for one month
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentPlan("lifetime")}
                      className={`rounded-xl border p-4 text-left ${
                        paymentPlan === "lifetime"
                          ? "border-emerald-700 bg-emerald-50"
                          : "border-pink-200"
                      }`}
                    >
                      <p className="font-bold text-emerald-950">
                        Lifetime
                      </p>

                      <p className="mt-1 text-2xl font-bold text-emerald-800">
                        ₱1,500
                      </p>

                      <p className="text-xs text-slate-500">
                        One-time payment
                      </p>
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="mb-3 font-bold text-emerald-950">
                    Select Payment Method
                  </h3>

                  <div className="flex flex-wrap gap-3">
                    {details.payment_settings.map((setting) => (
                      <button
                        key={setting.payment_method}
                        type="button"
                        onClick={() => setPaymentMethod(setting.payment_method)}
                        className={`rounded-xl border px-5 py-3 font-bold uppercase ${
                          paymentMethod === setting.payment_method
                            ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                            : "border-pink-200 text-slate-600"
                        }`}
                      >
                        {setting.payment_method}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedSetting && (
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
                    <h3 className="font-bold uppercase text-emerald-900">
                      {selectedSetting.payment_method} Payment
                    </h3>

                    {selectedSetting.qr_code_url && (
                      <img
                        src={selectedSetting.qr_code_url}
                        alt={`${selectedSetting.payment_method} QR code`}
                        className="mx-auto my-4 max-h-72 w-auto rounded-xl border border-white bg-white p-2"
                      />
                    )}

                    <div className="space-y-2 text-sm">
                      <p>
                        <span className="font-semibold">Account Name:</span>{" "}
                        {selectedSetting.account_name || "Not provided"}
                      </p>

                      <p>
                        <span className="font-semibold">Account Number:</span>{" "}
                        {selectedSetting.account_number || "Not provided"}
                      </p>

                      {selectedSetting.instructions && (
                        <div>
                          <p className="font-semibold">Instructions:</p>
                          <p className="whitespace-pre-wrap text-slate-600">
                            {selectedSetting.instructions}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="rounded-xl bg-pink-50 p-4">
                  <p className="text-sm font-semibold text-slate-600">
                    Amount to Pay
                  </p>

                  <p className="mt-1 text-3xl font-bold text-emerald-900">
                    ₱{selectedPrice.toLocaleString("en-PH")}
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold">
                    Payment Reference Number
                  </label>

                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="Enter your transaction reference"
                    required
                    maxLength={100}
                    className="w-full rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold">
                    Upload Payment Screenshot
                  </label>

                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      setProofFile(e.target.files?.[0] || null)
                    }
                    required
                    className="w-full rounded-xl border border-pink-200 p-3 text-sm"
                  />

                  <p className="mt-2 text-xs text-slate-500">
                    JPG, PNG, or WEBP. Maximum file size: 5MB.
                  </p>

                  {proofFile && (
                    <p className="mt-2 text-sm text-emerald-800">
                      Selected: {proofFile.name}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || !selectedSetting}
                  className="w-full rounded-xl bg-emerald-800 px-5 py-4 font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {submitting
                    ? "Submitting Payment..."
                    : "Submit Payment Proof"}
                </button>

                <p className="text-center text-xs text-slate-500">
                  Your promotion will remain inactive until your payment is reviewed and approved by ADCreativePH.
                </p>
              </form>
            )}
          </section>
        )}

        <p className="mt-8 text-center text-xs text-slate-400">
          © 2026 ADCreativePH
        </p>
      </div>
    </main>
  );
}

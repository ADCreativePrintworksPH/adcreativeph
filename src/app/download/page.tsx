
"use client";

import { useEffect, useState } from "react";

type DownloadResult = {
  success?: boolean;
  download_url?: string | null;
  drive_url?: string | null;
  file_name?: string;
  expires_in?: number | null;
  error?: string;
};

export default function DownloadPage() {
  const [trackingCode, setTrackingCode] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DownloadResult | null>(null);
  const [error, setError] = useState("");

  const [orderId, setOrderId] = useState<string | null>(null);
  const [checkingOrder, setCheckingOrder] = useState(true);

  async function getDownload(body: {
    order_id?: string;
    tracking_code?: string;
    customer_email?: string;
  }) {
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data: DownloadResult = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Hindi ma-access ang product."
        );
      }

      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "May error sa pag-access."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const id = new URLSearchParams(
      window.location.search
    ).get("order_id");

    setOrderId(id);

    if (id) {
      getDownload({ order_id: id });
    }

    setCheckingOrder(false);
  }, []);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    getDownload({
      tracking_code: trackingCode,
      customer_email: email,
    });
  }

  return (
    <main className="min-h-screen bg-gray-100 px-4 py-12">
      <div className="mx-auto max-w-lg rounded-xl bg-white p-6 shadow">

        <h1 className="mb-2 text-2xl font-bold text-gray-900">
          Access My Download
        </h1>

        <p className="mb-6 text-sm text-gray-600">
          I-access ang iyong biniling digital product.
        </p>

        {(checkingOrder || loading) && (
          <p className="py-6 text-center text-blue-600">
            Kinukuha ang iyong download link...
          </p>
        )}

        {error && (
          <div className="mb-4 rounded-lg bg-red-100 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {result && (
          <div className="rounded-lg bg-green-50 p-4">
            <h2 className="mb-2 font-semibold text-green-800">
              Matagumpay na na-access ang iyong product!
            </h2>

            <p className="mb-4 text-sm text-gray-700">
              {result.file_name}
            </p>

            {result.download_url && (
              <a
                href={result.download_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-3 block rounded-lg bg-blue-600 px-4 py-3 text-center font-semibold text-white"
              >
                Download File
              </a>
            )}

            {result.drive_url && (
              <a
                href={result.drive_url}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-lg bg-green-600 px-4 py-3 text-center font-semibold text-white"
              >
                Open Google Drive
              </a>
            )}

            {result.expires_in && (
              <p className="mt-3 text-xs text-gray-500">
                Ang download link ay valid nang 5 minutes lamang.
              </p>
            )}
          </div>
        )}

        {/* GUEST CHECKOUT ONLY */}
        {!checkingOrder && !loading && !result && !orderId && (
          <form onSubmit={handleSubmit} className="space-y-4">

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Tracking Code
              </label>

              <input
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 p-3 text-gray-900"
                placeholder="Enter tracking code"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Customer Email
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 p-3 text-gray-900"
                placeholder="Enter your email"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50"
            >
              Access My Product
            </button>
          </form>
        )}

        {!loading && orderId && !result && error && (
          <p className="mt-4 text-center text-sm text-gray-600">
            Hindi na kailangang maglagay ng tracking code. Bumalik sa dashboard para subukan muli.
          </p>
        )}

      </div>
    </main>
  );
}

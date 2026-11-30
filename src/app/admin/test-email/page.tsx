
"use client";

import { useState } from "react";

export default function TestEmailPage() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function sendTestEmail() {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch("/api/test-email", {
        method: "POST",
      });

      const result = await response.json();

      setMessage(
        result.success
          ? "SUCCESS! Test email sent. Check your Gmail inbox."
          : result.error || "Unable to send test email."
      );
    } catch {
      setMessage("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-pink-50 p-6">
      <div className="mx-auto max-w-lg rounded-2xl border border-pink-100 bg-white p-8 shadow">
        <h1 className="mb-3 text-2xl font-bold text-emerald-800">
          Gmail Test
        </h1>

        <p className="mb-6 text-gray-600">
          Click the button below to send a test email to your admin Gmail.
        </p>

        <button
          onClick={sendTestEmail}
          disabled={loading}
          className="w-full rounded-xl bg-emerald-800 px-5 py-3 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {loading ? "Sending..." : "Send Test Email"}
        </button>

        {message && (
          <p className="mt-5 rounded-lg bg-gray-100 p-4 text-sm text-gray-800">
            {message}
          </p>
        )}
      </div>
    </main>
  );
}

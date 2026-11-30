
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

export default function CustomerLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const supabase = createClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setLoading(false);
      setMessage(error.message);
      return;
    }

    if (!data.user.email_confirmed_at) {
      await supabase.auth.signOut();
      setLoading(false);
      setMessage("Please confirm your email before logging in.");
      return;
    }

    setLoading(false);
    router.push("/customer-dashboard");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-pink-50 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-pink-100 bg-white p-7 shadow-lg sm:p-9">
        <div className="mb-7 text-center">
          <h1 className="text-3xl font-extrabold text-emerald-900">
            ADCreativePH
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Welcome back! Login to your account.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">
              Email Address
            </label>

            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">
              Password
            </label>

            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-emerald-700"
            />
          </div>

          {message && (
            <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-800 px-4 py-3 font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>

        <div className="mt-6 text-center text-sm text-slate-600">
          Don't have an account?{" "}
          <Link
            href="/register"
            className="font-bold text-emerald-800 hover:underline"
          >
            Register
          </Link>
        </div>

        <div className="mt-5 text-center">
          <Link
            href="/"
            className="text-sm text-slate-500 hover:text-emerald-800"
          >
            ← Back to Homepage
          </Link>
        </div>
      </div>
    </main>
  );
}

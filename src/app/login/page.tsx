
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const supabase = createClient();

    const { error: loginError } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      });

    if (loginError) {
      setError("Mali ang email o password. Pakisubukan ulit.");
      setLoading(false);
      return;
    }

    const { data: isAdmin, error: adminError } =
      await supabase.rpc("is_admin");

    if (adminError || !isAdmin) {
      await supabase.auth.signOut();
      setError("Wala kang admin access.");
      setLoading(false);
      return;
    }

    router.push("/admin");
    router.refresh();
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-b from-pink-50 via-white to-emerald-50 px-4 py-10">

      <div className="pointer-events-none absolute -left-32 top-10 h-96 w-96 rounded-full bg-pink-200/60 blur-[100px]" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-emerald-200/60 blur-[100px]" />

      <div className="relative w-full max-w-md rounded-3xl border border-pink-100 bg-white/95 p-8 shadow-2xl shadow-emerald-900/10 sm:p-10">

        <div className="mb-9 text-center">
          <a href="/" className="text-3xl font-black tracking-tight text-slate-800">
            AD<span className="text-emerald-900">Creative</span>
            <span className="ml-1 text-sm font-bold text-slate-400">PH</span>
          </a>

          <div className="mx-auto mt-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-950 text-3xl shadow-lg shadow-emerald-900/20">
            🔐
          </div>

          <h1 className="mt-6 text-2xl font-black text-slate-800">
            Admin Login
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Welcome to ADCreativePH Administration
          </p>

          <p className="mt-1 text-xs font-medium text-emerald-900">
            Secure Administrator Access
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">

          <div>
            <label className="mb-2 block text-sm font-bold text-slate-700">
              Email Address
            </label>

            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your admin email"
              className="w-full rounded-xl border border-pink-200 bg-white px-4 py-3.5 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-800 focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-bold text-slate-700">
              Password
            </label>

            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-pink-200 bg-white px-4 py-3.5 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-800 focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-950 py-4 font-bold text-white shadow-lg shadow-emerald-900/20 transition hover:bg-emerald-900 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Logging in..." : "Login to Dashboard →"}
          </button>
        </form>

        <div className="mt-8 border-t border-pink-100 pt-6 text-center">
          <a
            href="/"
            className="text-sm font-semibold text-emerald-900 transition hover:text-emerald-700"
          >
            ← Back to Website
          </a>

          <p className="mt-5 text-xs text-slate-400">
            © 2026 ADCreativePH. All rights reserved.
          </p>
        </div>
      </div>
    </main>
  );
}

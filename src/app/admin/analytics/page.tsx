
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type ClickEvent = {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  created_at: string;
};

const categories = [
  { key: "digital_product", label: "Digital Product", icon: "📦" },
  { key: "affiliate", label: "Affiliate Product", icon: "🛍️" },
  { key: "business_promotion", label: "Business Promotion", icon: "📢" },
  { key: "insurance_advisor", label: "Insurance Advisor", icon: "🛡️" },
  { key: "insurance_product", label: "Insurance Product", icon: "📋" },
  { key: "ai_music_service", label: "AI Music Services", icon: "🎵" },
];

export default function AnalyticsPage() {
  const router = useRouter();

  const [events, setEvents] = useState<ClickEvent[]>([]);
  const [itemNames, setItemNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [period, setPeriod] = useState("all");

  const loadAnalytics = useCallback(async () => {
    const supabase = createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace("/login");
      return;
    }

    const { data: isAdmin, error: adminError } =
      await supabase.rpc("is_admin");

    if (adminError || !isAdmin) {
      router.replace("/login");
      return;
    }

    let query = supabase
      .from("click_events")
      .select("*")
      .order("created_at", { ascending: false });

    if (period !== "all") {
      const days = Number(period);
      const date = new Date();
      date.setDate(date.getDate() - days);

      query = query.gte("created_at", date.toISOString());
    }

    const { data, error } = await query.limit(5000);

    if (error) {
      setErrorMessage(error.message);
      setEvents([]);
      setItemNames({});
      setLoading(false);
      return;
    }

    setErrorMessage("");

    const loadedEvents = (data ?? []) as ClickEvent[];
    setEvents(loadedEvents);

    const getIds = (type: string) =>
      [...new Set(
        loadedEvents
          .filter((event) => event.entity_type === type)
          .map((event) => event.entity_id)
      )];

    const names: Record<string, string> = {};

    // Digital Products
    const digitalIds = getIds("digital_product");

    if (digitalIds.length > 0) {
      const { data: digital } = await supabase
        .from("apps")
        .select("id, name")
        .in("id", digitalIds);

      digital?.forEach((item) => {
        names[`digital_product:${item.id}`] = item.name;
      });
    }

    // Affiliate Products
    const affiliateIds = getIds("affiliate");

    if (affiliateIds.length > 0) {
      const { data: affiliate } = await supabase
        .from("affiliate_products")
        .select("id, name")
        .in("id", affiliateIds);

      affiliate?.forEach((item) => {
        names[`affiliate:${item.id}`] = item.name;
      });
    }

    // Insurance Advisors
    const advisorIds = getIds("insurance_advisor");

    if (advisorIds.length > 0) {
      const { data: advisors } = await supabase
        .from("insurance_advisors")
        .select("id, advisor_name")
        .in("id", advisorIds);

      advisors?.forEach((item) => {
        names[`insurance_advisor:${item.id}`] = item.advisor_name;
      });
    }

    // Insurance Products
    const insuranceIds = getIds("insurance_product");

    if (insuranceIds.length > 0) {
      const { data: insurance } = await supabase
        .from("insurance_products")
        .select("id, name")
        .in("id", insuranceIds);

      insurance?.forEach((item) => {
        names[`insurance_product:${item.id}`] = item.name;
      });
    }

    // Business Promotions
    const promotionIds = getIds("business_promotion");

    if (promotionIds.length > 0) {
      const { data: promotions } = await supabase
        .from("promoted_businesses")
        .select("id, business_name")
        .in("id", promotionIds);

      promotions?.forEach((item) => {
        names[`business_promotion:${item.id}`] = item.business_name;
      });
    }

    // AI Music Services
    // The package name is already stored in entity_id.
    loadedEvents
      .filter((event) => event.entity_type === "ai_music_service")
      .forEach((event) => {
        names[`ai_music_service:${event.entity_id}`] = event.entity_id;
      });

    setItemNames(names);
    setLoading(false);
  }, [period, router]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const totalClicks = events.length;

  const categoryCounts = categories.map((category) => ({
    ...category,
    count: events.filter(
      (event) => event.entity_type === category.key
    ).length,
  }));

  const itemCounts = Object.values(
    events.reduce<
      Record<string, { type: string; id: string; count: number }>
    >((result, event) => {
      const key = `${event.entity_type}:${event.entity_id}`;

      if (!result[key]) {
        result[key] = {
          type: event.entity_type,
          id: event.entity_id,
          count: 0,
        };
      }

      result[key].count += 1;
      return result;
    }, {})
  ).sort((a, b) => b.count - a.count);

  function getItemName(type: string, id: string) {
    return itemNames[`${type}:${id}`] ?? id;
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString("en-PH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-pink-50">
        Loading click analytics...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 p-4 text-slate-800 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-pink-200 pb-6">
          <div>
            <h1 className="text-3xl font-black text-emerald-950">
              Click Analytics
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Monitor clicks across all ADCreativePH services.
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => router.push("/admin")}
              className="rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-bold text-emerald-950"
            >
              ← Dashboard
            </button>

            <button
              onClick={() => {
                setLoading(true);
                void loadAnalytics();
              }}
              className="rounded-xl bg-emerald-950 px-4 py-3 text-sm font-bold text-white"
            >
              ↻ Refresh
            </button>
          </div>
        </header>

        <section className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-emerald-950">
              Overview
            </h2>
            <p className="text-sm text-slate-500">
              Based on recorded click events.
            </p>
          </div>

          <select
            value={period}
            onChange={(event) => {
              setLoading(true);
              setPeriod(event.target.value);
            }}
            className="rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-semibold"
          >
            <option value="all">All Time</option>
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
          </select>
        </section>

        {errorMessage && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Unable to load analytics: {errorMessage}
          </div>
        )}

        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-pink-100 bg-white p-6 shadow-sm">
            <p className="text-sm font-semibold text-slate-500">
              Total Clicks
            </p>
            <p className="mt-2 text-4xl font-black text-emerald-950">
              {totalClicks.toLocaleString()}
            </p>
          </div>

          {categoryCounts.map((category) => (
            <div
              key={category.key}
              className="rounded-2xl border border-pink-100 bg-white p-6 shadow-sm"
            >
              <p className="text-sm font-semibold text-slate-500">
                {category.icon} {category.label}
              </p>
              <p className="mt-2 text-3xl font-black text-emerald-950">
                {category.count.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Recorded clicks
              </p>
            </div>
          ))}
        </section>

        <section className="mt-8 rounded-2xl border border-pink-100 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-black text-emerald-950">
            Top Clicked Items
          </h2>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[500px] text-left text-sm">
              <thead>
                <tr className="border-b border-pink-100 text-slate-500">
                  <th className="p-3">Item Name</th>
                  <th className="p-3">Category</th>
                  <th className="p-3 text-right">Clicks</th>
                </tr>
              </thead>
              <tbody>
                {itemCounts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="p-6 text-center text-slate-400">
                      No click records yet.
                    </td>
                  </tr>
                ) : (
                  itemCounts.slice(0, 50).map((item) => (
                    <tr
                      key={`${item.type}:${item.id}`}
                      className="border-b border-slate-100"
                    >
                      <td className="p-3 font-bold text-emerald-950">
                        {getItemName(item.type, item.id)}
                      </td>
                      <td className="p-3 text-slate-600">
                        {categories.find(
                          (category) => category.key === item.type
                        )?.label ?? item.type}
                      </td>
                      <td className="p-3 text-right font-black">
                        {item.count.toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-pink-100 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-black text-emerald-950">
            Recent Click History
          </h2>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead>
                <tr className="border-b border-pink-100 text-slate-500">
                  <th className="p-3">Date & Time</th>
                  <th className="p-3">Item Name</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {events.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-400">
                      No click history found.
                    </td>
                  </tr>
                ) : (
                  events.slice(0, 100).map((event) => (
                    <tr key={event.id} className="border-b border-slate-100">
                      <td className="whitespace-nowrap p-3 text-slate-500">
                        {formatDate(event.created_at)}
                      </td>
                      <td className="p-3 font-semibold text-emerald-950">
                        {getItemName(event.entity_type, event.entity_id)}
                      </td>
                      <td className="p-3 text-slate-600">
                        {categories.find(
                          (category) => category.key === event.entity_type
                        )?.label ?? event.entity_type}
                      </td>
                      <td className="p-3 text-slate-600">
                        {event.action}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <footer className="mt-10 border-t border-pink-200 py-6 text-center text-sm text-slate-400">
          © 2026 ADCreativePH Click Analytics
        </footer>
      </div>
    </main>
  );
}

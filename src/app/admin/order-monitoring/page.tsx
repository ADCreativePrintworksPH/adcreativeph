
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type Order = {
  id: string;
  orderType: string;
  customerName: string;
  customerEmail: string;
  releaseEmail?: string;
  itemName: string;
  packageName: string;
  amount: number;
  paymentMethod: string;
  paymentStatus: string;
  deliveryStatus: string;
  createdAt: string;
};

export default function OrderMonitoringPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [deliveryFilter, setDeliveryFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/order-monitoring", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        if (response.status === 401) {
          router.replace("/login");
          return;
        }

        throw new Error(result.error || "Unable to load order records.");
      }

      setOrders(result.orders ?? []);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to load order records."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      const supabase = createClient();

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!mounted) return;

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: isAdmin, error } = await supabase.rpc("is_admin");

      if (!mounted) return;

      if (error || isAdmin !== true) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      setChecking(false);
      await loadOrders();
    }

    initialize();

    return () => {
      mounted = false;
    };
  }, [router, loadOrders]);

  const filteredOrders = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesSearch =
        !normalizedSearch ||
        [
          order.id,
          order.customerName,
          order.customerEmail,
          order.releaseEmail,
          order.itemName,
          order.packageName,
        ].some((value) =>
          String(value ?? "").toLowerCase().includes(normalizedSearch)
        );

      const matchesType =
        typeFilter === "all" || order.orderType === typeFilter;

      const matchesPayment =
        paymentFilter === "all" ||
        order.paymentStatus.toLowerCase() === paymentFilter;

      const matchesDelivery =
        deliveryFilter === "all" ||
        order.deliveryStatus.toLowerCase() === deliveryFilter;

      const matchesMethod =
        methodFilter === "all" ||
        order.paymentMethod.toLowerCase() === methodFilter;

      const orderDate = order.createdAt
        ? new Date(order.createdAt).toISOString().slice(0, 10)
        : "";

      return (
        matchesSearch &&
        matchesType &&
        matchesPayment &&
        matchesDelivery &&
        matchesMethod &&
        (!dateFrom || orderDate >= dateFrom) &&
        (!dateTo || orderDate <= dateTo)
      );
    });
  }, [
    orders,
    search,
    typeFilter,
    paymentFilter,
    deliveryFilter,
    methodFilter,
    dateFrom,
    dateTo,
  ]);

  const totalAmount = filteredOrders
    .filter((order) => {
      const payment = order.paymentStatus.toLowerCase();
      const delivery = order.deliveryStatus.toLowerCase();

      return (
        payment === "paid" ||
        payment === "approved" ||
        payment === "completed" ||
        delivery === "completed" ||
        delivery === "final"
      );
    })
    .reduce((sum, order) => sum + order.amount, 0);

  const digitalCount = orders.filter(
    (order) => order.orderType === "Digital Product"
  ).length;

  const musicCount = orders.filter(
    (order) => order.orderType === "AI Music"
  ).length;

  const releaseCount = orders.filter(
    (order) => order.orderType === "Music Release Only"
  ).length;

  function formatDate(value: string) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleString("en-PH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function formatAmount(value: number) {
    return Number(value).toLocaleString("en-PH", {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 2,
    });
  }

  function exportCSV() {
    if (filteredOrders.length === 0) {
      setMessage("Walang records na ie-export.");
      return;
    }

    const headers = [
      "Order ID",
      "Order Date",
      "Order Type",
      "Customer Name",
      "Customer Email",
      "Release Email",
      "Product/Song Title",
      "Package/Plan",
      "Amount",
      "Payment Method",
      "Payment Status",
      "Delivery Status",
    ];

    const escapeCSV = (value: unknown) => {
      const text = String(value ?? "");
      return `"${text.replace(/"/g, '""')}"`;
    };

    const rows = filteredOrders.map((order) => [
      order.id,
      formatDate(order.createdAt),
      order.orderType,
      order.customerName,
      order.customerEmail,
      order.releaseEmail ?? "",
      order.itemName,
      order.packageName,
      order.amount,
      order.paymentMethod,
      order.paymentStatus,
      order.deliveryStatus,
    ]);

    const csv = [
      headers.map(escapeCSV).join(","),
      ...rows.map((row) => row.map(escapeCSV).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `ADCreativePH-Order-Records-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  }

  function resetFilters() {
    setSearch("");
    setTypeFilter("all");
    setPaymentFilter("all");
    setDeliveryFilter("all");
    setMethodFilter("all");
    setDateFrom("");
    setDateTo("");
  }

  const cardStyle =
    "rounded-2xl border border-pink-100 bg-white p-5 shadow-sm";

  const selectStyle =
    "w-full rounded-xl border border-pink-200 bg-white px-3 py-3 text-sm text-slate-700 outline-none focus:border-emerald-600";

  function statusStyle(value: string) {
    const status = value.toLowerCase();

    if (
      status === "paid" ||
      status === "sent" ||
      status === "shared" ||
      status === "delivered"
    ) {
      return "bg-emerald-100 text-emerald-800";
    }

    if (
      status === "rejected" ||
      status === "not_shared"
    ) {
      return "bg-red-100 text-red-700";
    }

    if (
      status === "pending" ||
      status === "pending_verification" ||
      status === "ready" ||
      status === "uploading"
    ) {
      return "bg-yellow-100 text-yellow-800";
    }

    return "bg-slate-100 text-slate-700";
  }

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-pink-50 text-emerald-900">
        Checking admin access...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 px-4 py-8 text-slate-800 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <button
          onClick={() => router.push("/admin")}
          className="mb-6 font-semibold text-emerald-800 hover:text-emerald-600"
        >
          ← Back to Dashboard
        </button>

        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black text-emerald-950">
              Order Monitoring
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              All Digital Product, AI Music, and Music Release Only orders in one place.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={loadOrders}
              disabled={loading}
              className="rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
            >
              ↻ Refresh
            </button>

            <button
              onClick={exportCSV}
              disabled={filteredOrders.length === 0}
              className="rounded-xl bg-emerald-900 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              ↓ Export CSV
            </button>
          </div>
        </header>

        {message && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-pink-200 bg-white p-4 text-sm text-slate-700">
            <span>{message}</span>
            <button
              onClick={() => setMessage("")}
              className="font-bold text-slate-400"
            >
              ✕
            </button>
          </div>
        )}

        <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className={cardStyle}>
            <p className="text-sm text-slate-500">Total Orders</p>
            <p className="mt-2 text-3xl font-black text-emerald-900">
              {orders.length}
            </p>
          </div>

          <div className={cardStyle}>
            <p className="text-sm text-slate-500">Digital Products</p>
            <p className="mt-2 text-3xl font-black text-pink-700">
              {digitalCount}
            </p>
          </div>

          <div className={cardStyle}>
            <p className="text-sm text-slate-500">AI Music Orders</p>
            <p className="mt-2 text-3xl font-black text-emerald-800">
              {musicCount}
            </p>
          </div>

          <div className={cardStyle}>
            <p className="text-sm text-slate-500">Music Release Only</p>
            <p className="mt-2 text-3xl font-black text-pink-700">
              {releaseCount}
            </p>
          </div>

          <div className={cardStyle}>
            <p className="text-sm text-slate-500">Filtered Order Amount</p>
            <p className="mt-2 text-2xl font-black text-emerald-900">
              {formatAmount(totalAmount)}
            </p>
          </div>
        </section>

        <section className="mb-6 rounded-2xl border border-pink-100 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-black text-emerald-950">
              Search and Filters
            </h2>

            <button
              onClick={resetFilters}
              className="text-sm font-bold text-pink-700 hover:underline"
            >
              Clear Filters
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-2 block text-xs font-bold text-slate-500">
                SEARCH ORDERS
              </label>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Order ID, customer, email, product or song..."
                className={selectStyle}
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold text-slate-500">
                ORDER TYPE
              </label>
              <select
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
                className={selectStyle}
              >
                <option value="all">All Orders</option>
                <option value="Digital Product">Digital Products</option>
                <option value="AI Music">AI Music</option>
                <option value="Music Release Only">Music Release Only</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold text-slate-500">
                PAYMENT STATUS
              </label>
              <select
                value={paymentFilter}
                onChange={(event) => setPaymentFilter(event.target.value)}
                className={selectStyle}
              >
                <option value="all">All Payment Statuses</option>
                <option value="pending">Pending</option>
                <option value="pending_verification">Pending Verification</option>
                <option value="paid">Paid</option>
                <option value="rejected">Rejected</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold text-slate-500">
                DELIVERY STATUS
              </label>
              <select
                value={deliveryFilter}
                onChange={(event) => setDeliveryFilter(event.target.value)}
                className={selectStyle}
              >
                <option value="all">All Delivery Statuses</option>
                <option value="pending">Pending</option>
                <option value="uploading">Uploading</option>
                <option value="ready">Ready</option>
                <option value="sent">Sent</option>
                <option value="delivered">Delivered</option>
                <option value="not_shared">Not Shared</option>
                <option value="shared">Shared</option>
                <option value="not_sent">Not Sent</option>
                <option value="not_delivered">Not Delivered</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold text-slate-500">
                PAYMENT METHOD
              </label>
              <select
                value={methodFilter}
                onChange={(event) => setMethodFilter(event.target.value)}
                className={selectStyle}
              >
                <option value="all">All Payment Methods</option>
                <option value="gcash">GCash</option>
                <option value="maya">Maya</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold text-slate-500">
                DATE FROM
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
                className={selectStyle}
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold text-slate-500">
                DATE TO
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
                className={selectStyle}
              />
            </div>
          </div>

          <p className="mt-4 text-sm text-slate-500">
            Showing{" "}
            <strong className="text-emerald-800">
              {filteredOrders.length}
            </strong>{" "}
            of {orders.length} order records.
          </p>
        </section>

        <section className="overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-sm">
          <div className="border-b border-pink-100 p-5">
            <h2 className="text-lg font-black text-emerald-950">
              All Order Records
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Digital Products, AI Music, and Music Release Only combined.
            </p>
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-500">
              Loading order records...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-3xl">📋</p>
              <p className="mt-3 font-bold text-slate-700">
                No order records found.
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try changing your search or filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1350px] text-left text-sm">
                <thead className="bg-emerald-950 text-white">
                  <tr>
                    <th className="px-4 py-4">Order ID</th>
                    <th className="px-4 py-4">Order Date</th>
                    <th className="px-4 py-4">Type</th>
                    <th className="px-4 py-4">Customer</th>
                    <th className="px-4 py-4">Release Email</th>
                    <th className="px-4 py-4">Product / Song</th>
                    <th className="px-4 py-4">Package / Plan</th>
                    <th className="px-4 py-4">Amount</th>
                    <th className="px-4 py-4">Payment</th>
                    <th className="px-4 py-4">Payment Status</th>
                    <th className="px-4 py-4">Delivery Status</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredOrders.map((order, index) => (
                    <tr
                      key={`${order.orderType}-${order.id}`}
                      className={`border-b border-pink-100 ${
                        index % 2 === 0 ? "bg-white" : "bg-pink-50/40"
                      }`}
                    >
                      <td className="max-w-36 break-all px-4 py-4 text-xs font-semibold text-slate-600">
                        {order.id}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-600">
                        {formatDate(order.createdAt)}
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            order.orderType === "AI Music"
                              ? "bg-pink-100 text-pink-800"
                              : order.orderType === "Music Release Only"
                                ? "bg-purple-100 text-purple-800"
                                : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {order.orderType}
                        </span>
                      </td>

                      <td className="max-w-48 px-4 py-4">
                        <p className="font-bold text-slate-800">
                          {order.customerName || "—"}
                        </p>
                        <p className="mt-1 break-all text-xs text-slate-500">
                          {order.customerEmail || "—"}
                        </p>
                      </td>

                      <td className="max-w-48 break-all px-4 py-4 text-xs text-emerald-800">
                        {order.releaseEmail || "—"}
                      </td>

                      <td className="max-w-48 px-4 py-4 font-semibold text-slate-800">
                        {order.itemName || "—"}
                      </td>

                      <td className="px-4 py-4 text-slate-600">
                        {order.packageName || "—"}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 font-bold text-emerald-800">
                        {formatAmount(order.amount)}
                      </td>

                      <td className="px-4 py-4 font-semibold uppercase text-slate-600">
                        {order.paymentMethod || "—"}
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${statusStyle(
                            order.paymentStatus
                          )}`}
                        >
                          {order.paymentStatus || "Unknown"}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${statusStyle(
                            order.deliveryStatus
                          )}`}
                        >
                          {order.deliveryStatus || "Unknown"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="mt-8 border-t border-pink-200 py-6 text-center text-xs text-slate-400">
          © 2026 ADCreativePH — Order Monitoring
        </footer>
      </div>
    </main>
  );
}

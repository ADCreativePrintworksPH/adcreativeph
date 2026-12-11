
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type Order = {
  id: string;
  customer_name: string;
  customer_email: string;
  product_id: string | null;
  product_name: string;
  selected_plan: string;
  amount: number;
  payment_method: string;
  payment_reference: string | null;
  proof_url: string | null;
  status: string;
  created_at: string;
  paid_at: string | null;
  access_shared: boolean | null;
  access_shared_at: string | null;
};

type Product = {
  id: string;
  delivery_method: string | null;
  google_drive_url: string | null;
  digital_file_name: string | null;
};

export default function OrdersPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [filter, setFilter] = useState("all");
  const [message, setMessage] = useState("");
  const [sendingEmail, setSendingEmail] = useState<string | null>(null);

  useEffect(() => {
    async function initialize() {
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
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      setChecking(false);
      await loadOrders();
    }

    initialize();
  }, [router]);

  async function loadOrders() {
    setLoading(true);

    const supabase = createClient();

    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("Unable to load orders: " + error.message);
      setLoading(false);
      return;
    }

    const loadedOrders = (data || []) as Order[];
    setOrders(loadedOrders);

    const productIds = [
      ...new Set(
        loadedOrders
          .map((order) => order.product_id)
          .filter((id): id is string => Boolean(id))
      ),
    ];

    if (productIds.length > 0) {
      const { data: productData, error: productError } =
        await supabase
          .from("apps")
          .select(
            "id, delivery_method, google_drive_url, digital_file_name"
          )
          .in("id", productIds);

      if (productError) {
        setMessage(
          "Orders loaded, but product delivery details could not be loaded: " +
            productError.message
        );
      } else {
        setProducts((productData || []) as Product[]);
      }
    } else {
      setProducts([]);
    }

    setLoading(false);
  }

  // APPROVE PAYMENT AND SEND EMAIL
  async function updateOrderStatus(
    orderId: string,
    status: "paid" | "rejected"
  ) {
    const confirmed = window.confirm(
      status === "paid"
        ? "Na-verify mo na ba ang aktuwal na payment sa GCash/Maya?"
        : "Sigurado ka bang ire-reject ang order na ito?"
    );

    if (!confirmed) return;

    if (status === "paid") {
      setMessage("Approving payment and sending email...");

      try {
        const response = await fetch("/api/approve-order", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            order_id: orderId,
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          setMessage(result.error || "Payment approval failed.");
          return;
        }

        await loadOrders();

        setMessage(
          result.email_sent
            ? "Payment approved! Confirmation email sent to customer."
            : result.message ||
                "Payment approved, but email was not sent."
        );
      } catch {
        setMessage("Unable to connect to approval server.");
      }

      return;
    }

    // REJECT ORDER THROUGH SECURE API
try {
  setMessage("Rejecting order...");

  const response = await fetch("/api/reject-order", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      order_id: orderId,
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    setMessage(result.error || "Unable to reject order.");
    return;
  }

  await loadOrders();
  setMessage("Order rejected successfully.");
} catch {
  setMessage("Unable to connect to rejection server.");
}
}
  // RESEND DELIVERY EMAIL FOR ALREADY PAID ORDERS
  async function resendDeliveryEmail(orderId: string) {
    const confirmed = window.confirm(
      "Ipadala ulit ang product delivery email sa customer?"
    );

    if (!confirmed) return;

    setSendingEmail(orderId);
    setMessage("Sending delivery email...");

    try {
      const response = await fetch("/api/resend-delivery-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          order_id: orderId,
        }),
      });

      const result = await response.json();

      setMessage(
        result.success
          ? result.message
          : result.error || "Unable to send delivery email."
      );
    } catch {
      setMessage("Unable to connect to email server.");
    } finally {
      setSendingEmail(null);
    }
  }

  async function markAccessShared(orderId: string) {
    const confirmed = window.confirm(
      "Naidagdag mo na ba ang customer email sa Google Drive sharing permissions? Siguraduhing may access na talaga ang customer bago magpatuloy."
    );

    if (!confirmed) return;

    const supabase = createClient();

    const { error } = await supabase
      .from("orders")
      .update({
        access_shared: true,
        access_shared_at: new Date().toISOString(),
      })
      .eq("id", orderId)
      .eq("status", "paid");

    if (error) {
      setMessage(
        "Unable to update access status: " + error.message
      );
      return;
    }

    await loadOrders();
    setMessage("Customer access marked as shared.");
  }

  async function copyText(
    value: string,
    successMessage: string
  ) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(successMessage);
    } catch {
      setMessage(
        "Unable to copy. Please copy the text manually."
      );
    }
  }

  async function viewPaymentProof(path: string) {
    const supabase = createClient();

    const { data, error } = await supabase.storage
      .from("payment-proofs")
      .createSignedUrl(path, 60);

    if (error || !data?.signedUrl) {
      setMessage("Unable to open payment screenshot.");
      return;
    }

    window.open(
      data.signedUrl,
      "_blank",
      "noopener,noreferrer"
    );
  }

  const filteredOrders =
    filter === "all"
      ? orders
      : orders.filter((order) => order.status === filter);

  const pendingCount = orders.filter(
    (order) => order.status === "pending"
  ).length;

  const paidCount = orders.filter(
    (order) => order.status === "paid"
  ).length;

  const rejectedCount = orders.filter(
    (order) => order.status === "rejected"
  ).length;

  const cardStyle =
    "rounded-2xl border border-pink-100 bg-white p-5 shadow-sm";

  const smallLabel =
    "text-xs font-medium text-slate-500";

  const buttonStyle =
    "rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700";

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-pink-50 text-emerald-900">
        Checking admin access...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-pink-50 px-4 py-8 text-slate-800 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">

        <button
          onClick={() => router.push("/admin")}
          className="mb-6 font-semibold text-emerald-800 hover:text-emerald-600"
        >
          ← Back to Dashboard
        </button>

        <div className="mb-8">
          <h1 className="text-3xl font-extrabold text-emerald-900">
            Orders Management
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Manage customer payments and digital product access.
          </p>
        </div>

        {message && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-emerald-100 bg-white p-4 text-sm text-emerald-900 shadow-sm">
            <span>{message}</span>
            <button
              onClick={() => setMessage("")}
              className="font-bold text-slate-400 hover:text-slate-700"
            >
              ✕
            </button>
          </div>
        )}

        {/* ORDER STATISTICS */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className={cardStyle}>
            <p className="text-sm text-slate-500">Total Orders</p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-900">
              {orders.length}
            </p>
          </div>

          <div className="rounded-2xl border border-yellow-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-yellow-700">Pending</p>
            <p className="mt-2 text-3xl font-extrabold text-yellow-700">
              {pendingCount}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-emerald-700">Paid</p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-800">
              {paidCount}
            </p>
          </div>

          <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-red-600">Rejected</p>
            <p className="mt-2 text-3xl font-extrabold text-red-700">
              {rejectedCount}
            </p>
          </div>
        </div>

        {/* FILTERS */}
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {["all", "pending", "paid", "rejected"].map((item) => (
            <button
              key={item}
              onClick={() => setFilter(item)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold capitalize transition ${
                filter === item
                  ? "bg-emerald-800 text-white"
                  : "border border-pink-100 bg-white text-slate-600 hover:bg-pink-100"
              }`}
            >
              {item}
            </button>
          ))}

          <button
            onClick={loadOrders}
            disabled={loading}
            className="ml-auto rounded-lg border border-emerald-200 bg-white px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
          >
            ↻ Refresh
          </button>
        </div>

        {/* ORDER LIST */}
        {loading ? (
          <div className="rounded-2xl bg-white p-10 text-center text-slate-500 shadow-sm">
            Loading orders...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-2xl border border-pink-100 bg-white p-10 text-center text-slate-500 shadow-sm">
            No orders found.
          </div>
        ) : (
          <div className="space-y-5">
            {filteredOrders.map((order) => {
              const product = products.find(
                (item) => item.id === order.product_id
              );

              const deliveryMethod = product?.delivery_method;

              const driveLink =
                deliveryMethod === "drive" ||
                deliveryMethod === "both"
                  ? product?.google_drive_url
                  : null;

              const hasUploadedFile =
                (deliveryMethod === "upload" ||
                  deliveryMethod === "both") &&
                Boolean(product?.digital_file_name);

              return (
                <div
                  key={order.id}
                  className="overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-sm"
                >
                  {/* ORDER HEADER */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-pink-100 bg-pink-50/70 p-5">
                    <div>
                      <p className={smallLabel}>Order ID</p>
                      <p className="mt-1 break-all text-xs font-medium text-slate-600">
                        {order.id}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                        order.status === "paid"
                          ? "bg-emerald-100 text-emerald-800"
                          : order.status === "rejected"
                          ? "bg-red-100 text-red-700"
                          : "bg-yellow-100 text-yellow-800"
                      }`}
                    >
                      {order.status}
                    </span>
                  </div>

                  <div className="grid gap-6 p-5 md:grid-cols-2">

                    {/* CUSTOMER AND PRODUCT */}
                    <div className="space-y-4">
                      <div>
                        <p className={smallLabel}>Customer</p>
                        <p className="mt-1 font-bold text-slate-800">
                          {order.customer_name}
                        </p>
                      </div>

                      <div>
                        <p className={smallLabel}>Customer Email</p>
                        <p className="mt-1 break-all text-sm text-emerald-800">
                          {order.customer_email}
                        </p>

                        <button
                          onClick={() =>
                            copyText(
                              order.customer_email,
                              "Customer email copied!"
                            )
                          }
                          className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          Copy Email
                        </button>
                      </div>

                      <div>
                        <p className={smallLabel}>Product</p>
                        <p className="mt-1 font-semibold text-slate-800">
                          {order.product_name}
                        </p>
                        <p className="text-sm text-slate-500">
                          {order.selected_plan}
                        </p>
                      </div>

                      <div>
                        <p className={smallLabel}>Order Date</p>
                        <p className="mt-1 text-sm text-slate-700">
                          {new Date(order.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {/* PAYMENT DETAILS */}
                    <div className="space-y-4">
                      <div>
                        <p className={smallLabel}>Amount</p>
                        <p className="mt-1 text-2xl font-extrabold text-emerald-800">
                          ₱
                          {Number(order.amount).toLocaleString("en-PH", {
                            minimumFractionDigits: 2,
                          })}
                        </p>
                      </div>

                      <div>
                        <p className={smallLabel}>Payment Method</p>
                        <p className="mt-1 font-semibold uppercase text-slate-800">
                          {order.payment_method}
                        </p>
                      </div>

                      <div>
                        <p className={smallLabel}>Payment Reference</p>
                        <p className="mt-1 break-all text-sm text-slate-700">
                          {order.payment_reference || "Not provided"}
                        </p>
                      </div>

                      {order.proof_url && (
                        <button
                          onClick={() => viewPaymentProof(order.proof_url!)}
                          className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600"
                        >
                          View Payment Screenshot
                        </button>
                      )}
                    </div>
                  </div>

                  {/* ORDER ACTIONS AND DELIVERY */}
                  <div className="space-y-4 border-t border-pink-100 p-5">

                    {order.status === "pending" && (
                      <div>
                        <p className="mb-3 text-sm font-semibold text-yellow-700">
                          Payment verification required
                        </p>

                        <div className="flex flex-wrap gap-3">
                          <button
                            onClick={() =>
                              updateOrderStatus(order.id, "paid")
                            }
                            className={buttonStyle}
                          >
                            ✓ Approve Payment
                          </button>

                          <button
                            onClick={() =>
                              updateOrderStatus(order.id, "rejected")
                            }
                            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                          >
                            ✕ Reject Order
                          </button>
                        </div>
                      </div>
                    )}

                    {order.status === "paid" && (
                      <div className="space-y-4">
                        <p className="font-bold text-emerald-800">
                          ✓ Payment confirmed
                        </p>

                        {/* RESEND EMAIL BUTTON */}
                        <button
                          onClick={() => resendDeliveryEmail(order.id)}
                          disabled={sendingEmail === order.id}
                          className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {sendingEmail === order.id
                            ? "Sending Email..."
                            : "✉ Resend Delivery Email"}
                        </button>

                        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
                          <h3 className="mb-3 font-bold text-emerald-900">
                            Digital Product Delivery
                          </h3>

                          {/* UPLOADED FILE */}
                          {hasUploadedFile && (
                            <div className="mb-4 rounded-lg border border-pink-100 bg-white p-3">
                              <p className="text-sm font-semibold text-slate-700">
                                <span className="mr-2">📁</span>
                                Uploaded Product File
                              </p>

                              <p className="mt-2 break-all text-sm text-slate-600">
                                {product?.digital_file_name}
                              </p>

                              <p className="mt-2 text-xs text-slate-500">
                                Secure customer download is available through the download page.
                              </p>
                            </div>
                          )}

                          {/* GOOGLE DRIVE */}
                          {driveLink && (
                            <div className="rounded-lg border border-emerald-100 bg-white p-3">
                              <p className="mb-2 text-sm font-semibold text-emerald-900">
                                <span className="mr-2">🔗</span>
                                Google Drive Delivery
                              </p>

                              <p className="mb-3 break-all text-sm text-slate-600">
                                {driveLink}
                              </p>

                              <div className="flex flex-wrap gap-2">
                                <button
                                  onClick={() =>
                                    copyText(
                                      driveLink,
                                      "Google Drive link copied!"
                                    )
                                  }
                                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
                                >
                                  Copy Drive Link
                                </button>

                                <button
                                  onClick={() =>
                                    window.open(
                                      driveLink,
                                      "_blank",
                                      "noopener,noreferrer"
                                    )
                                  }
                                  className={buttonStyle}
                                >
                                  Open Google Drive
                                </button>
                              </div>

                              <div className="mt-4 border-t border-emerald-100 pt-4">
                                {order.access_shared ? (
                                  <div className="text-sm font-semibold text-emerald-800">
                                    ✓ Access Shared

                                    {order.access_shared_at && (
                                      <span className="mt-1 block text-xs font-normal text-slate-500">
                                        Shared status marked:{" "}
                                        {new Date(
                                          order.access_shared_at
                                        ).toLocaleString()}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <>
                                    <p className="mb-3 text-sm text-slate-600">
                                      Add the customer's email to Google Drive sharing permissions first.
                                    </p>

                                    <button
                                      onClick={() =>
                                        markAccessShared(order.id)
                                      }
                                      className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600"
                                    >
                                      ✓ Mark as Access Shared
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          )}

                          {!hasUploadedFile && !driveLink && (
                            <p className="text-sm text-red-700">
                              No delivery file or Google Drive link found. Please check the product settings.
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {order.status === "rejected" && (
                      <p className="font-semibold text-red-600">
                        ✕ Order rejected
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}


"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type AdminNotification = {
  id: string;
  title: string;
  message: string;
  type: string;
  order_id: string | null;
  is_read: boolean;
  created_at: string;
};

export default function AdminPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  const unreadCount = notifications.filter(
    (notification) => !notification.is_read
  ).length;

  useEffect(() => {
    const supabase = createClient();

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let refreshInterval: ReturnType<typeof setInterval> | null = null;
    let isMounted = true;

    async function loadNotifications() {
      const { data, error } = await supabase
        .from("admin_notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (!isMounted) return;

      if (!error && data) {
        setNotifications(data as AdminNotification[]);
      }
    }

    async function checkAdmin() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!isMounted) return;

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: isAdmin, error } = await supabase.rpc("is_admin");

      if (!isMounted) return;

      if (error || !isAdmin) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      setEmail(user.email ?? "");

      await loadNotifications();

      if (!isMounted) return;

      channel = supabase
        .channel("admin-notifications")
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "admin_notifications",
          },
          () => {
            loadNotifications();
          }
        )
        .subscribe();

      refreshInterval = setInterval(() => {
        loadNotifications();
      }, 15000);

      setChecking(false);
    }

    checkAdmin();

    return () => {
      isMounted = false;

      if (refreshInterval) {
        clearInterval(refreshInterval);
      }

      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [router]);

  async function handleLogout() {
    const supabase = createClient();

    await supabase.auth.signOut();

    router.replace("/login");
    router.refresh();
  }

  async function markAsRead(notificationId: string) {
    const supabase = createClient();

    const { error } = await supabase
      .from("admin_notifications")
      .update({ is_read: true })
      .eq("id", notificationId);

    if (error) {
      alert("Hindi ma-update ang notification. Pakisubukan ulit.");
      return;
    }

    setNotifications((previous) =>
      previous.map((notification) =>
        notification.id === notificationId
          ? { ...notification, is_read: true }
          : notification
      )
    );
  }

  async function markAllAsRead() {
    const supabase = createClient();

    const unreadIds = notifications
      .filter((notification) => !notification.is_read)
      .map((notification) => notification.id);

    if (unreadIds.length === 0) return;

    const { error } = await supabase
      .from("admin_notifications")
      .update({ is_read: true })
      .in("id", unreadIds);

    if (error) {
      alert("Hindi ma-update ang notifications. Pakisubukan ulit.");
      return;
    }

    setNotifications((previous) =>
      previous.map((notification) => ({
        ...notification,
        is_read: true,
      }))
    );
  }

  async function openNotification(notification: AdminNotification) {
  setShowNotifications(false);

  const type = notification.type.toLowerCase();

  const match = notification.message.match(
    /Order ID:\s*([0-9a-f-]{36})/i
  );

  const orderId = notification.order_id || match?.[1];

  if (
    type.includes("release") ||
    type === "new_music_release_order"
  ) {
    router.push(
      orderId
        ? `/admin/music-release-orders?orderId=${encodeURIComponent(orderId)}`
        : "/admin/music-release-orders"
    );
  } else if (type === "new_music_order") {
    router.push(
      orderId
        ? `/admin/music-orders?orderId=${encodeURIComponent(orderId)}`
        : "/admin/music-orders"
    );
  } else if (orderId) {
    router.push(
      `/admin/orders?orderId=${encodeURIComponent(orderId)}`
    );
  }

  if (!notification.is_read) {
    void markAsRead(notification.id);
  }
}

  function formatNotificationDate(date: string) {
    return new Date(date).toLocaleString("en-PH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  const sections = [
    {
      title: "Own Digital Products",
      description:
        "Add and manage your templates, ebooks, apps and digital products.",
      icon: "📦",
      links: [
        { name: "Add Product", path: "/admin/apps" },
        { name: "Manage Products", path: "/admin/products" },
      ],
    },
    {
      title: "Affiliate Products",
      description:
        "Manage products from Shopee and other affiliate programs.",
      icon: "🛍️",
      links: [
        {
          name: "Manage Affiliate Products",
          path: "/admin/affiliates",
        },
      ],
    },
    {
      title: "My Shops & Social Links",
      description:
        "Manage your Shopee shop, Facebook, YouTube and other links.",
      icon: "🔗",
      links: [
        {
          name: "Manage Social Links",
          path: "/admin/social-links",
        },
      ],
    },
    {
      title: "Insurance Services",
      description:
        "Manage insurance advisors and their available products.",
      icon: "🛡️",
      links: [
        { name: "Manage Advisors", path: "/admin/advisors" },
        { name: "Manage Insurance Products", path: "/admin/insurance" },
      ],
    },
    {
      title: "Business Promotions",
      description:
        "Review advertising applications and manage approved promotions.",
      icon: "📢",
      links: [
        {
          name: "Promotion Requests",
          path: "/admin/promotion-requests",
        },
        {
          name: "Manage Promotions",
          path: "/admin/promotions",
        },
        {
          name: "Promotion Payments",
          path: "/admin/promotion-payments",
        },
      ],
    },
    {
      title: "Payment Management",
      description:
        "Manage GCash and Maya payment accounts and customer orders.",
      icon: "💳",
      links: [
        {
          name: "Payment Settings",
          path: "/admin/payment-settings",
        },
        {
          name: "Orders Management",
          path: "/admin/orders",
        },
      ],
    },
    {
      title: "AI Music Services",
      description:
        "Manage AI music orders, customer payments and payment verification.",
      icon: "🎵",
      links: [
        {
          name: "Manage AI Music Orders",
          path: "/admin/music-orders",
        },
      ],
    },

{
  title: "Music Release Only",
  description:
    "Manage music distribution orders, customer audio files, royalty arrangements and payments.",
  icon: "🎧",
  links: [
    {
      name: "Manage Music Release Orders",
      path: "/admin/music-release-orders",
    },
  ],
},
    {
      title: "Click Analytics",
      description:
        "Monitor customer clicks, top-performing products and services.",
      icon: "📈",
      links: [
        {
          name: "View Click Analytics",
          path: "/admin/analytics",
        },
      ],
    },
    {
      title: "Order Monitoring",
      description:
        "View and monitor all Digital Product and AI Music orders in one combined table.",
      icon: "📊",
      links: [
        {
          name: "View All Order Records",
          path: "/admin/order-monitoring",
        },
      ],
    },
  ];

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-emerald-950 text-white">
        Checking admin access...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 p-4 text-slate-800 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-pink-200 pb-6">
          <div>
            <h1 className="text-3xl font-black">
              AD<span className="text-emerald-900">Creative</span>PH
            </h1>
            <p className="mt-1 text-slate-500">Admin Dashboard</p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setShowNotifications((previous) => !previous)
                }
                className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-200 bg-white text-2xl shadow-sm transition hover:bg-emerald-50"
                aria-label="Notifications"
              >
                🔔

                {unreadCount > 0 && (
                  <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-black text-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 z-50 mt-3 w-[min(90vw,380px)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 p-4">
                    <div>
                      <h3 className="font-black text-emerald-950">
                        Notifications
                      </h3>
                      <p className="text-xs text-slate-500">
                        {unreadCount} unread notification(s)
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={markAllAsRead}
                      disabled={unreadCount === 0}
                      className="text-xs font-bold text-emerald-800 hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Mark all read
                    </button>
                  </div>

                  <div className="max-h-96 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-8 text-center">
                        <div className="text-4xl">🔔</div>
                        <p className="mt-3 font-bold text-slate-700">
                          No notifications yet
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                          New orders and approved orders will appear here.
                        </p>
                      </div>
                    ) : (
                      notifications.map((notification) => (
                        <button
                          key={notification.id}
                          type="button"
                          onClick={() => openNotification(notification)}
                          className={`w-full border-b border-slate-100 p-4 text-left transition hover:bg-emerald-50 ${
                            !notification.is_read
                              ? "bg-emerald-50/70"
                              : "bg-white"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <span className="text-2xl">
                              {notification.type === "new_order"
                                ? "🛒"
                                : notification.type === "new_music_order"
                                  ? "🎵"
                                  : notification.type === "order_approved"
                                    ? "✅"
                                    : "🔔"}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-sm font-black text-slate-800">
                                  {notification.title}
                                </p>

                                {!notification.is_read && (
                                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600" />
                                )}
                              </div>

                              <p className="mt-1 text-sm text-slate-600">
                                {notification.message}
                              </p>

                              <p className="mt-2 text-xs text-slate-400">
                                {formatNotificationDate(
                                  notification.created_at
                                )}
                              </p>
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>

                  <div className="border-t border-slate-100 p-3">
                    <button
                      type="button"
                      onClick={() => {
                        setShowNotifications(false);
                        router.push("/admin/orders");
                      }}
                      className="w-full rounded-lg bg-emerald-950 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-800"
                    >
                      Go to Orders Management
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700"
            >
              Logout
            </button>
          </div>
        </header>

        <section className="mt-8">
          <h2 className="text-2xl font-black">Welcome, Admin!</h2>
          <p className="mt-2 text-slate-500">{email}</p>
          <p className="mt-5 text-slate-600">
            Manage all your digital products, affiliate links, services,
            business promotions and payments here.
          </p>
        </section>

        <section className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {sections.map((section) => (
            <div
              key={section.title}
              className="rounded-2xl border border-pink-100 bg-white p-6 shadow-sm"
            >
              <div className="text-4xl">{section.icon}</div>

              <h3 className="mt-4 text-xl font-black text-emerald-950">
                {section.title}
              </h3>

              <p className="mt-2 min-h-12 text-sm leading-6 text-slate-500">
                {section.description}
              </p>

              <div className="mt-5 space-y-3">
                {section.links.map((link) => (
                  <button
                    key={link.path}
                    type="button"
                    onClick={() => router.push(link.path)}
                    className="w-full rounded-xl bg-emerald-950 px-4 py-3 text-left text-sm font-bold text-white transition hover:bg-emerald-800"
                  >
                    {link.name} →
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>

        <footer className="mt-12 border-t border-pink-200 py-6 text-center text-sm text-slate-400">
          © 2026 ADCreativePH Admin Dashboard
        </footer>
      </div>
    </main>
  );
}

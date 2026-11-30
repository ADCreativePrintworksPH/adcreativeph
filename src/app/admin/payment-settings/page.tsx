
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type PaymentSetting = {
  payment_method: "gcash" | "maya";
  account_name: string;
  account_number: string;
  instructions: string;
  is_active: boolean;
  qr_code_url: string;
};

const defaultSettings: PaymentSetting[] = [
  {
    payment_method: "gcash",
    account_name: "",
    account_number: "",
    instructions: "Send your payment through GCash.",
    is_active: true,
    qr_code_url: "",
  },
  {
    payment_method: "maya",
    account_name: "",
    account_number: "",
    instructions: "Send your payment through Maya.",
    is_active: true,
    qr_code_url: "",
  },
];

export default function PaymentSettingsPage() {
  const router = useRouter();
  const supabase = createClient();

  const [settings, setSettings] =
    useState<PaymentSetting[]>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<"gcash" | "maya" | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    checkAdmin();
  }, []);

  async function checkAdmin() {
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
      router.replace("/");
      return;
    }

    await loadSettings();
  }

  async function loadSettings() {
    const { data, error } = await supabase
      .from("payment_settings")
      .select("*");

    if (error) {
      setMessage("Hindi ma-load ang payment settings.");
      setLoading(false);
      return;
    }

    const updated = defaultSettings.map((item) => {
      const saved = data?.find(
        (row) => row.payment_method === item.payment_method
      );

      return saved ? { ...item, ...saved } : item;
    });

    setSettings(updated as PaymentSetting[]);
    setLoading(false);
  }

  function updateSetting(
    method: "gcash" | "maya",
    field: keyof PaymentSetting,
    value: string | boolean
  ) {
    setSettings((previous) =>
      previous.map((item) =>
        item.payment_method === method
          ? { ...item, [field]: value }
          : item
      )
    );
  }

  async function uploadQRCode(
    method: "gcash" | "maya",
    file: File
  ) {
    setMessage("");

    if (!file.type.startsWith("image/")) {
      setMessage("Image file lamang ang puwedeng i-upload.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage("Maximum QR Code file size ay 5MB.");
      return;
    }

    setUploading(method);

    try {
      const extension = file.name.split(".").pop()?.toLowerCase() || "png";
      const filePath = `payment-qr/${method}-${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("app-images")
        .upload(filePath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      const { data } = supabase.storage
        .from("app-images")
        .getPublicUrl(filePath);

      updateSetting(method, "qr_code_url", data.publicUrl);

      setMessage(
        `${method.toUpperCase()} QR Code uploaded! Pindutin ang Save Payment Settings para ma-save.`
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "QR upload failed: " + error.message
          : "May error sa pag-upload ng QR Code."
      );
    }

    setUploading(null);
  }

  async function saveSettings() {
    setSaving(true);
    setMessage("");

    const { error } = await supabase
      .from("payment_settings")
      .upsert(settings, {
        onConflict: "payment_method",
      });

    if (error) {
      setMessage("Hindi na-save: " + error.message);
    } else {
      setMessage("Payment settings successfully saved!");
    }

    setSaving(false);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-pink-50 flex items-center justify-center">
        <p className="text-emerald-800 font-semibold">
          Loading payment settings...
        </p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-pink-50 via-white to-emerald-50 p-5 md:p-10">
      <div className="max-w-5xl mx-auto">

        <button
          onClick={() => router.push("/admin")}
          className="mb-6 text-emerald-800 font-semibold hover:underline"
        >
          ← Back to Dashboard
        </button>

        <div className="mb-8">
          <p className="text-sm font-bold text-emerald-700">
            ADCREATIVEPH ADMIN
          </p>
          <h1 className="text-3xl md:text-4xl font-black text-emerald-950 mt-2">
            Payment Settings
          </h1>
          <p className="text-gray-600 mt-2">
            Manage your GCash and Maya accounts and QR Codes.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">

          {settings.map((item) => (
            <section
              key={item.payment_method}
              className="bg-white rounded-3xl border border-pink-100 shadow-sm p-6"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-black text-emerald-900">
                  {item.payment_method === "gcash" ? "GCash" : "Maya"}
                </h2>

                <span
                  className={`text-xs font-bold px-3 py-2 rounded-full ${
                    item.is_active
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {item.is_active ? "ACTIVE" : "INACTIVE"}
                </span>
              </div>

              <div className="space-y-4">

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Account Name
                  </label>
                  <input
                    type="text"
                    value={item.account_name || ""}
                    onChange={(e) =>
                      updateSetting(
                        item.payment_method,
                        "account_name",
                        e.target.value
                      )
                    }
                    placeholder="Enter account name"
                    className="w-full border border-gray-200 rounded-xl p-3 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Account Number
                  </label>
                  <input
                    type="text"
                    value={item.account_number || ""}
                    onChange={(e) =>
                      updateSetting(
                        item.payment_method,
                        "account_number",
                        e.target.value
                      )
                    }
                    placeholder="Enter account number"
                    className="w-full border border-gray-200 rounded-xl p-3 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Payment Instructions
                  </label>
                  <textarea
                    rows={4}
                    value={item.instructions || ""}
                    onChange={(e) =>
                      updateSetting(
                        item.payment_method,
                        "instructions",
                        e.target.value
                      )
                    }
                    placeholder="Enter payment instructions"
                    className="w-full border border-gray-200 rounded-xl p-3 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="border-t pt-5">
                  <h3 className="font-bold text-emerald-950 mb-3">
                    {item.payment_method.toUpperCase()} QR Code
                  </h3>

                  {item.qr_code_url ? (
                    <div className="mb-4 rounded-xl border bg-gray-50 p-4">
                      <img
                        src={item.qr_code_url}
                        alt={`${item.payment_method} QR Code`}
                        className="mx-auto w-full max-w-[220px] aspect-square object-contain"
                      />
                      <p className="text-center text-xs text-emerald-700 font-semibold mt-3">
                        QR Code Preview
                      </p>
                    </div>
                  ) : (
                    <div className="mb-4 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-8 text-center">
                      <div className="text-4xl">📷</div>
                      <p className="text-sm text-gray-500 mt-2">
                        No QR Code uploaded yet.
                      </p>
                    </div>
                  )}

                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Upload or Replace QR Code
                  </label>

                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploading !== null}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        uploadQRCode(item.payment_method, file);
                      }
                      e.currentTarget.value = "";
                    }}
                    className="w-full border border-gray-200 rounded-xl p-3 text-sm disabled:opacity-50"
                  />

                  {uploading === item.payment_method && (
                    <p className="text-sm text-emerald-700 mt-2 font-semibold">
                      Uploading QR Code...
                    </p>
                  )}

                  <p className="text-xs text-gray-500 mt-2">
                    PNG, JPG, or WEBP. Maximum 5MB.
                  </p>
                </div>

                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.is_active}
                    onChange={(e) =>
                      updateSetting(
                        item.payment_method,
                        "is_active",
                        e.target.checked
                      )
                    }
                    className="w-5 h-5 accent-emerald-700"
                  />
                  <span className="text-sm font-semibold text-gray-700">
                    Enable {item.payment_method === "gcash" ? "GCash" : "Maya"}
                  </span>
                </label>

              </div>
            </section>
          ))}

        </div>

        {message && (
          <div className="mt-6 p-4 rounded-xl bg-white border border-emerald-200 text-emerald-800 font-semibold">
            {message}
          </div>
        )}

        <button
          onClick={saveSettings}
          disabled={saving || uploading !== null}
          className="mt-8 w-full md:w-auto bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white font-bold px-10 py-4 rounded-xl shadow-lg"
        >
          {saving ? "Saving..." : "Save Payment Settings"}
        </button>

      </div>
    </main>
  );
}

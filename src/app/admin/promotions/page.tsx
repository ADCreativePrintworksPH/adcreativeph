
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/Lib/supabase/Client";

type Promotion = {
  id: string;
  business_name: string;
  title: string;
  description: string | null;
  image_url: string | null;
  destination_url: string | null;
  package_name: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  payment_plan: string | null;
  payment_status: string;
  expires_at: string | null;
};

const emptyForm = {
  business_name: "",
  title: "",
  description: "",
  destination_url: "",
  package_name: "",
  starts_at: "",
  ends_at: "",
  expires_at: "",
  is_active: true,
};

function toLocalInput(date: string | null) {
  if (!date) return "";

  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";

  const local = new Date(
    parsed.getTime() - parsed.getTimezoneOffset() * 60000
  );

  return local.toISOString().slice(0, 16);
}

export default function PromotionsPage() {
  const supabase = createClient();

  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [image, setImage] = useState<File | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingPaymentPlan, setEditingPaymentPlan] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    checkAdmin();
  }, []);

  async function checkAdmin() {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      window.location.href = "/login";
      return;
    }

    const { data, error } = await supabase.rpc("is_admin");

    if (error || !data) {
      window.location.href = "/";
      return;
    }

    loadPromotions();
  }

  async function loadPromotions() {
    setLoading(true);

    const { data, error } = await supabase
      .from("promoted_businesses")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(error.message);
    } else {
      setPromotions((data || []) as Promotion[]);
    }

    setLoading(false);
  }

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  function startEdit(promotion: Promotion) {
    setEditingId(promotion.id);
    setEditingPaymentPlan(promotion.payment_plan);

    setForm({
      business_name: promotion.business_name || "",
      title: promotion.title || "",
      description: promotion.description || "",
      destination_url: promotion.destination_url || "",
      package_name: promotion.package_name || "",
      starts_at: toLocalInput(promotion.starts_at),
      ends_at: toLocalInput(promotion.ends_at),
      expires_at: toLocalInput(promotion.expires_at),
      is_active: promotion.is_active,
    });

    setImage(null);
    setMessage("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setEditingPaymentPlan(null);
    setForm(emptyForm);
    setImage(null);
    setMessage("");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!form.business_name.trim() || !form.title.trim()) {
      setMessage("Business name at promotion title ay required.");
      return;
    }

    if (
      form.starts_at &&
      form.ends_at &&
      new Date(form.ends_at) <= new Date(form.starts_at)
    ) {
      setMessage("Ang end date ay dapat mas huli sa start date.");
      return;
    }

    if (
      form.expires_at &&
      new Date(form.expires_at) <= new Date()
    ) {
      setMessage("Ang billing expiration ay dapat future date.");
      return;
    }

    if (editingPaymentPlan === "lifetime" && form.expires_at) {
      setMessage("Lifetime promotion ay walang expiration date.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      let imageUrl: string | null = null;

      if (image) {
        const extension = image.name.split(".").pop() || "jpg";
        const filePath = `promotions/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("app-images")
          .upload(filePath, image);

        if (uploadError) throw uploadError;

        const { data } = supabase.storage
          .from("app-images")
          .getPublicUrl(filePath);

        imageUrl = data.publicUrl;
      }

      const promotionData = {
        business_name: form.business_name.trim(),
        title: form.title.trim(),
        description: form.description || null,
        destination_url: form.destination_url || null,
        package_name: form.package_name || null,
        starts_at: form.starts_at
          ? new Date(form.starts_at).toISOString()
          : null,
        ends_at: form.ends_at
          ? new Date(form.ends_at).toISOString()
          : null,
        expires_at:
          editingPaymentPlan === "lifetime"
            ? null
            : form.expires_at
              ? new Date(form.expires_at).toISOString()
              : null,
        is_active: form.is_active,
      };

      if (editingId) {
        const updateData = {
          ...promotionData,
          ...(imageUrl ? { image_url: imageUrl } : {}),
        };

        const { error } = await supabase
          .from("promoted_businesses")
          .update(updateData)
          .eq("id", editingId);

        if (error) throw error;

        setMessage("Matagumpay na na-update ang promotion!");
      } else {
        const { error } = await supabase
          .from("promoted_businesses")
          .insert({
            ...promotionData,
            image_url: imageUrl,
          });

        if (error) throw error;

        setMessage("Matagumpay na naidagdag ang promotion!");
      }

      setForm(emptyForm);
      setImage(null);
      setEditingId(null);
      setEditingPaymentPlan(null);

      await loadPromotions();
    } catch (error: unknown) {
      setMessage(
        error instanceof Error ? error.message : "May naganap na error."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deletePromotion(id: string) {
    if (!confirm("Sigurado ka bang gusto mong tanggalin ang promotion na ito?")) {
      return;
    }

    const { error } = await supabase
      .from("promoted_businesses")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Matagumpay na natanggal ang promotion.");
      await loadPromotions();
    }
  }

  async function toggleStatus(promotion: Promotion) {
    const { error } = await supabase
      .from("promoted_businesses")
      .update({ is_active: !promotion.is_active })
      .eq("id", promotion.id);

    if (error) {
      setMessage(error.message);
    } else {
      await loadPromotions();
    }
  }

  function formatDate(date: string | null) {
    if (!date) return "Not set";

    return new Date(date).toLocaleString("en-PH", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function getScheduleStatus(promotion: Promotion) {
    const now = new Date();

    if (promotion.starts_at && new Date(promotion.starts_at) > now) {
      return "Scheduled";
    }

    if (promotion.ends_at && new Date(promotion.ends_at) < now) {
      return "Expired";
    }

    return "Current";
  }

  function getBillingStatus(promotion: Promotion) {
    if (promotion.payment_plan === "lifetime") {
      return "Lifetime";
    }

    if (
      promotion.expires_at &&
      new Date(promotion.expires_at) <= new Date()
    ) {
      return "Expired";
    }

    return promotion.payment_status || "Not set";
  }

  const inputClass =
    "w-full rounded-xl border border-emerald-100 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

  const labelClass =
    "mb-2 block text-sm font-semibold text-slate-700";

  return (
    <main className="min-h-screen bg-[#fff7fa] p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-6xl">

        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-emerald-700">
              ADCreativePH Admin
            </p>

            <h1 className="mt-2 text-3xl font-bold text-emerald-950">
              Manage Promotions
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Manage approved businesses, billing validity and advertising promotions.
            </p>
          </div>

          <a
            href="/admin"
            className="rounded-xl border border-emerald-200 bg-white px-5 py-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
          >
            ← Back to Dashboard
          </a>
        </div>

        {message && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-white p-4 text-sm text-emerald-800">
            {message}
          </div>
        )}

        <section className="mb-10 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="mb-6 text-xl font-bold text-emerald-950">
            {editingId ? "Edit Promotion" : "Add New Promotion"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-5">

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Business Name *</label>
                <input
                  name="business_name"
                  value={form.business_name}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder="Business name"
                  required
                />
              </div>

              <div>
                <label className={labelClass}>Promotion Title *</label>
                <input
                  name="title"
                  value={form.title}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder="Promotion headline"
                  required
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Promotion Image</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setImage(e.target.files?.[0] || null)}
                className={inputClass}
              />
              <p className="mt-2 text-xs text-slate-500">
                Optional. Upload JPG, PNG, or WebP.
              </p>
            </div>

            <div>
              <label className={labelClass}>Description</label>
              <textarea
                name="description"
                value={form.description}
                onChange={handleChange}
                rows={4}
                className={inputClass}
                placeholder="Describe this business or promotion..."
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Destination / Website URL</label>
                <input
                  name="destination_url"
                  value={form.destination_url}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder="https://example.com"
                />
              </div>

              <div>
                <label className={labelClass}>Package Name</label>
                <input
                  name="package_name"
                  value={form.package_name}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder="e.g. Featured Listing"
                />
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Start Date & Time</label>
                <input
                  type="datetime-local"
                  name="starts_at"
                  value={form.starts_at}
                  onChange={handleChange}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>End Date & Time</label>
                <input
                  type="datetime-local"
                  name="ends_at"
                  value={form.ends_at}
                  onChange={handleChange}
                  className={inputClass}
                />
              </div>
            </div>

            {editingPaymentPlan !== "lifetime" && (
              <div className="rounded-xl border border-pink-200 bg-pink-50 p-4">
                <label className={labelClass}>
                  Billing Expiration Date & Time
                </label>
                <input
                  type="datetime-local"
                  name="expires_at"
                  value={form.expires_at}
                  onChange={handleChange}
                  className={inputClass}
                />
                <p className="mt-2 text-xs text-slate-600">
                  Monthly promotion validity. Puwedeng baguhin ng admin ang expiration date.
                </p>
              </div>
            )}

            {editingPaymentPlan === "lifetime" && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-sm font-semibold text-emerald-900">
                  Lifetime Promotion
                </p>
                <p className="mt-1 text-xs text-emerald-800">
                  Walang expiration date ang lifetime promotion.
                </p>
              </div>
            )}

            <label className="flex items-center gap-3 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    is_active: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-emerald-700"
              />
              Active Promotion
            </label>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-emerald-800 px-7 py-3 font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Promotion"
                    : "Save Promotion"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="rounded-xl border border-slate-300 px-6 py-3 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        <section>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold text-emerald-950">
              Promotion List
            </h2>

            <span className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-bold text-emerald-800">
              {promotions.length} Promotions
            </span>
          </div>

          {loading ? (
            <p className="py-10 text-center text-slate-500">
              Loading promotions...
            </p>
          ) : promotions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-emerald-200 bg-white p-10 text-center">
              <p className="font-semibold text-emerald-900">
                No promotions added yet.
              </p>
              <p className="mt-2 text-sm text-slate-500">
                Add your first promotion using the form above.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {promotions.map((promotion) => (
                <article
                  key={promotion.id}
                  className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm"
                >
                  {promotion.image_url && (
                    <img
                      src={promotion.image_url}
                      alt={promotion.business_name}
                      className="mb-4 h-48 w-full rounded-xl object-cover"
                    />
                  )}

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-emerald-950">
                        {promotion.business_name}
                      </h3>

                      <p className="mt-1 text-sm font-semibold text-emerald-700">
                        {promotion.title}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        promotion.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {promotion.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-slate-600">
                    {promotion.description || "No description provided."}
                  </p>

                  <div className="mt-4 space-y-2 text-xs text-slate-500">
                    <p>
                      Package: {promotion.package_name || "Not specified"}
                    </p>
                    <p>
                      Schedule: {getScheduleStatus(promotion)}
                    </p>
                    <p>Starts: {formatDate(promotion.starts_at)}</p>
                    <p>Ends: {formatDate(promotion.ends_at)}</p>
                    <p>
                      Billing Plan: {promotion.payment_plan || "Not set"}
                    </p>
                    <p>
                      Payment Status: {getBillingStatus(promotion)}
                    </p>
                    <p>
                      Billing Expires: {formatDate(promotion.expires_at)}
                    </p>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                    <button
                      onClick={() => startEdit(promotion)}
                      className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => toggleStatus(promotion)}
                      className="rounded-lg border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                    >
                      {promotion.is_active ? "Deactivate" : "Activate"}
                    </button>

                    <button
                      onClick={() => deletePromotion(promotion.id)}
                      className="rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

      </div>
    </main>
  );
}

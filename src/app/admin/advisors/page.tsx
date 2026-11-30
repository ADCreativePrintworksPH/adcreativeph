
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/Lib/supabase/Client";

type Advisor = {
  id: string;
  advisor_name: string;
  photo_url: string | null;
  company_name: string | null;
  position: string | null;
  license_number: string | null;
  phone: string | null;
  messenger_url: string | null;
  facebook_url: string | null;
  bio: string | null;
  is_active: boolean;
};

const emptyForm = {
  advisor_name: "",
  company_name: "",
  position: "",
  license_number: "",
  phone: "",
  messenger_url: "",
  facebook_url: "",
  bio: "",
  is_active: true,
};

export default function AdvisorsPage() {
  const supabase = createClient();

  const [advisors, setAdvisors] = useState<Advisor[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [photo, setPhoto] = useState<File | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    checkAdmin();
  }, []);

  async function checkAdmin() {
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      window.location.href = "/login";
      return;
    }

    const { data, error } = await supabase.rpc("is_admin");

    if (error || !data) {
      window.location.href = "/";
      return;
    }

    loadAdvisors();
  }

  async function loadAdvisors() {
    setLoading(true);

    const { data, error } = await supabase
      .from("insurance_advisors")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(error.message);
    } else {
      setAdvisors(data || []);
    }

    setLoading(false);
  }

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function startEdit(advisor: Advisor) {
    setEditingId(advisor.id);

    setForm({
      advisor_name: advisor.advisor_name || "",
      company_name: advisor.company_name || "",
      position: advisor.position || "",
      license_number: advisor.license_number || "",
      phone: advisor.phone || "",
      messenger_url: advisor.messenger_url || "",
      facebook_url: advisor.facebook_url || "",
      bio: advisor.bio || "",
      is_active: advisor.is_active,
    });

    setPhoto(null);
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setPhoto(null);
    setMessage("");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!form.advisor_name.trim()) {
      setMessage("Ilagay ang pangalan ng advisor.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      let photoUrl: string | null = null;

      if (photo) {
        const extension = photo.name.split(".").pop() || "jpg";
        const filePath = `advisors/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("app-images")
          .upload(filePath, photo);

        if (uploadError) throw uploadError;

        const { data } = supabase.storage
          .from("app-images")
          .getPublicUrl(filePath);

        photoUrl = data.publicUrl;
      }

      const advisorData = {
        advisor_name: form.advisor_name.trim(),
        company_name: form.company_name || null,
        position: form.position || null,
        license_number: form.license_number || null,
        phone: form.phone || null,
        messenger_url: form.messenger_url || null,
        facebook_url: form.facebook_url || null,
        bio: form.bio || null,
        is_active: form.is_active,
      };

      if (editingId) {
        const updateData = {
          ...advisorData,
          ...(photoUrl ? { photo_url: photoUrl } : {}),
        };

        const { error } = await supabase
          .from("insurance_advisors")
          .update(updateData)
          .eq("id", editingId);

        if (error) throw error;

        setMessage("Matagumpay na na-update ang advisor!");
      } else {
        const { error } = await supabase
          .from("insurance_advisors")
          .insert({
            ...advisorData,
            photo_url: photoUrl,
          });

        if (error) throw error;

        setMessage("Matagumpay na naidagdag ang advisor!");
      }

      setForm(emptyForm);
      setPhoto(null);
      setEditingId(null);
      await loadAdvisors();
    } catch (error: unknown) {
      setMessage(
        error instanceof Error ? error.message : "May naganap na error."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteAdvisor(id: string) {
    if (!confirm("Sigurado ka bang gusto mong tanggalin ang advisor na ito?")) {
      return;
    }

    const { error } = await supabase
      .from("insurance_advisors")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Matagumpay na natanggal ang advisor.");
      await loadAdvisors();
    }
  }

  async function toggleStatus(advisor: Advisor) {
    const { error } = await supabase
      .from("insurance_advisors")
      .update({ is_active: !advisor.is_active })
      .eq("id", advisor.id);

    if (error) {
      setMessage(error.message);
    } else {
      await loadAdvisors();
    }
  }

  const inputClass =
    "w-full rounded-xl border border-emerald-100 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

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
              Insurance Advisors
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Manage your insurance advisor profiles.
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
            {editingId ? "Edit Advisor" : "Add New Advisor"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-5">

            <div>
              <label className={labelClass}>Advisor Full Name *</label>
              <input
                name="advisor_name"
                value={form.advisor_name}
                onChange={handleChange}
                className={inputClass}
                placeholder="Enter advisor name"
                required
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Insurance Company</label>
                <input
                  name="company_name"
                  value={form.company_name}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder="Company name"
                />
              </div>

              <div>
                <label className={labelClass}>Position / Title</label>
                <input
                  name="position"
                  value={form.position}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder="e.g. Financial Advisor"
                />
              </div>

              <div>
                <label className={labelClass}>License Number</label>
                <input
                  name="license_number"
                  value={form.license_number}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder="License number"
                />
              </div>

              <div>
                <label className={labelClass}>Contact Number</label>
                <input
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder="09XXXXXXXXX"
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Messenger URL</label>
              <input
                name="messenger_url"
                value={form.messenger_url}
                onChange={handleChange}
                className={inputClass}
                placeholder="https://m.me/..."
              />
            </div>

            <div>
              <label className={labelClass}>Facebook Profile / Page URL</label>
              <input
                name="facebook_url"
                value={form.facebook_url}
                onChange={handleChange}
                className={inputClass}
                placeholder="https://facebook.com/..."
              />
            </div>

            <div>
              <label className={labelClass}>Advisor Profile Photo</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setPhoto(e.target.files?.[0] || null)}
                className={inputClass}
              />
              <p className="mt-2 text-xs text-slate-500">
                Optional. Upload a JPG, PNG, or WebP image.
              </p>
            </div>

            <div>
              <label className={labelClass}>Short Biography / Description</label>
              <textarea
                name="bio"
                value={form.bio}
                onChange={handleChange}
                rows={4}
                className={inputClass}
                placeholder="Write a short introduction about the advisor..."
              />
            </div>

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
              Active Advisor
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
                    ? "Update Advisor"
                    : "Save Advisor"}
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
              Advisor List
            </h2>
            <span className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-bold text-emerald-800">
              {advisors.length} Advisors
            </span>
          </div>

          {loading ? (
            <p className="py-10 text-center text-slate-500">
              Loading advisors...
            </p>
          ) : advisors.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-emerald-200 bg-white p-10 text-center">
              <p className="font-semibold text-emerald-900">
                No advisors added yet.
              </p>
              <p className="mt-2 text-sm text-slate-500">
                Add your first insurance advisor using the form above.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {advisors.map((advisor) => (
                <article
                  key={advisor.id}
                  className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm"
                >
                  <div className="flex gap-4">
                    {advisor.photo_url ? (
                      <img
                        src={advisor.photo_url}
                        alt={advisor.advisor_name}
                        className="h-20 w-20 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-emerald-100 text-2xl font-bold text-emerald-800">
                        {advisor.advisor_name.charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-emerald-950">
                        {advisor.advisor_name}
                      </h3>
                      <p className="mt-1 text-sm text-slate-600">
                        {advisor.position || "Insurance Advisor"}
                      </p>
                      <p className="text-sm text-slate-500">
                        {advisor.company_name}
                      </p>
                      <span
                        className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-bold ${
                          advisor.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {advisor.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 space-y-2 text-sm text-slate-600">
                    {advisor.license_number && (
                      <p>License: {advisor.license_number}</p>
                    )}
                    {advisor.phone && <p>Phone: {advisor.phone}</p>}
                    {advisor.bio && (
                      <p className="line-clamp-3">{advisor.bio}</p>
                    )}
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                    <button
                      onClick={() => startEdit(advisor)}
                      className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => toggleStatus(advisor)}
                      className="rounded-lg border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                    >
                      {advisor.is_active ? "Deactivate" : "Activate"}
                    </button>

                    <button
                      onClick={() => deleteAdvisor(advisor.id)}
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

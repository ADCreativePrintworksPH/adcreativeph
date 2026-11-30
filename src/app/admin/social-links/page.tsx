
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type SocialLink = {
  id: string;
  platform: string;
  title: string;
  url: string;
  icon: string | null;
  is_active: boolean;
  sort_order: number;
};

const emptyForm = {
  platform: "",
  title: "",
  url: "",
  icon: "",
  is_active: true,
  sort_order: "0",
};

export default function SocialLinksPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [links, setLinks] = useState<SocialLink[]>([]);
  const [editing, setEditing] = useState<SocialLink | null>(null);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState(emptyForm);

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

      const { data: isAdmin, error } = await supabase.rpc("is_admin");

      if (error || !isAdmin) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      await loadLinks();
      setChecking(false);
    }

    initialize();
  }, [router]);

  async function loadLinks() {
    const supabase = createClient();

    const { data, error } = await supabase
      .from("social_links")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("Unable to load links: " + error.message);
      return;
    }

    setLinks((data || []) as SocialLink[]);
  }

  function updateField(field: string, value: string | boolean) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function resetForm() {
    setEditing(null);
    setForm({ ...emptyForm });
  }

  function startEditing(link: SocialLink) {
    setEditing(link);
    setForm({
      platform: link.platform,
      title: link.title,
      url: link.url,
      icon: link.icon || "",
      is_active: link.is_active,
      sort_order: String(link.sort_order ?? 0),
    });
    setMessage("");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const supabase = createClient();

    const linkData = {
      platform: form.platform,
      title: form.title.trim(),
      url: form.url.trim(),
      icon: form.icon.trim(),
      is_active: form.is_active,
      sort_order: Number(form.sort_order),
    };

    const result = editing
      ? await supabase
          .from("social_links")
          .update(linkData)
          .eq("id", editing.id)
      : await supabase.from("social_links").insert(linkData);

    if (result.error) {
      setMessage("Save failed: " + result.error.message);
      setLoading(false);
      return;
    }

    setMessage(editing ? "Link updated successfully!" : "Link added successfully!");
    resetForm();
    await loadLinks();
    setLoading(false);
  }

  async function deleteLink(link: SocialLink) {
    if (!window.confirm(`Delete "${link.title}"?`)) return;

    const supabase = createClient();

    const { error } = await supabase
      .from("social_links")
      .delete()
      .eq("id", link.id);

    if (error) {
      setMessage("Delete failed: " + error.message);
      return;
    }

    setMessage("Link deleted successfully!");
    await loadLinks();
  }

  async function toggleStatus(link: SocialLink) {
    const supabase = createClient();

    const { error } = await supabase
      .from("social_links")
      .update({ is_active: !link.is_active })
      .eq("id", link.id);

    if (error) {
      setMessage("Status update failed: " + error.message);
      return;
    }

    setMessage("Link status updated!");
    await loadLinks();
  }

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-emerald-950 text-white">
        Checking admin access...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 px-4 py-10 text-slate-800">
      <div className="mx-auto max-w-5xl">
        <button
          onClick={() => router.push("/admin")}
          className="mb-6 font-semibold text-emerald-900 hover:text-emerald-700"
        >
          ← Back to Dashboard
        </button>

        <h1 className="text-3xl font-black text-emerald-950">
          My Shops & Social Links
        </h1>

        <p className="mb-8 mt-2 text-slate-500">
          Add your shop, website and social media links.
        </p>

        {message && (
          <p className="mb-5 rounded-xl border border-emerald-100 bg-white p-4 text-sm">
            {message}
          </p>
        )}

        <form
          onSubmit={handleSubmit}
          className="mb-10 space-y-5 rounded-2xl border border-pink-100 bg-white p-6 shadow-sm"
        >
          <h2 className="text-xl font-black text-emerald-950">
            {editing ? "Edit Link" : "Add New Link"}
          </h2>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold">
                Platform *
              </label>
              <select
                required
                value={form.platform}
                onChange={(e) => updateField("platform", e.target.value)}
                className="w-full rounded-xl border border-pink-200 bg-white p-3"
              >
                <option value="">Select Platform</option>
                <option value="Shopee">Shopee</option>
                <option value="Facebook">Facebook</option>
                <option value="YouTube">YouTube</option>
                <option value="TikTok">TikTok</option>
                <option value="Instagram">Instagram</option>
                <option value="Website">Website</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold">
                Display Title *
              </label>
              <input
                required
                value={form.title}
                onChange={(e) => updateField("title", e.target.value)}
                placeholder="Example: Visit Our Shopee Shop"
                className="w-full rounded-xl border border-pink-200 p-3"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              URL *
            </label>
            <input
              required
              type="url"
              value={form.url}
              onChange={(e) => updateField("url", e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-pink-200 p-3"
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold">
                Icon (Optional)
              </label>
              <input
                value={form.icon}
                onChange={(e) => updateField("icon", e.target.value)}
                placeholder="Example: 🛍️"
                className="w-full rounded-xl border border-pink-200 p-3"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold">
                Display Order
              </label>
              <input
                type="number"
                value={form.sort_order}
                onChange={(e) => updateField("sort_order", e.target.value)}
                className="w-full rounded-xl border border-pink-200 p-3"
              />
            </div>
          </div>

          <label className="flex items-center gap-3 text-sm font-semibold">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => updateField("is_active", e.target.checked)}
              className="h-5 w-5 accent-emerald-900"
            />
            Active (visible on website)
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-emerald-950 px-6 py-3 font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {loading ? "Saving..." : editing ? "Save Changes" : "Add Link"}
            </button>

            {editing && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl bg-slate-200 px-6 py-3 font-bold text-slate-700"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <h2 className="mb-5 text-2xl font-black text-emerald-950">
          Saved Links ({links.length})
        </h2>

        <div className="space-y-4">
          {links.map((link) => (
            <div
              key={link.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-pink-100 bg-white p-5 shadow-sm"
            >
              <div className="flex min-w-0 items-center gap-4">
                <div className="text-3xl">{link.icon || "🔗"}</div>
                <div className="min-w-0">
                  <h3 className="font-black text-emerald-950">
                    {link.title}
                  </h3>
                  <p className="text-sm text-slate-500">{link.platform}</p>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-sm text-emerald-700 underline"
                  >
                    {link.url}
                  </a>
                  <p className="mt-1 text-xs text-slate-400">
                    Display order: {link.sort_order}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => startEditing(link)}
                  className="rounded-lg bg-emerald-950 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  Edit
                </button>
                <button
                  onClick={() => toggleStatus(link)}
                  className="rounded-lg border border-emerald-200 px-4 py-2 text-sm font-semibold text-emerald-900"
                >
                  {link.is_active ? "Deactivate" : "Activate"}
                </button>
                <button
                  onClick={() => deleteLink(link)}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>

        {links.length === 0 && (
          <p className="rounded-xl border border-pink-100 bg-white p-8 text-center text-slate-500">
            No social links yet. Add your first link above.
          </p>
        )}
      </div>
    </main>
  );
}

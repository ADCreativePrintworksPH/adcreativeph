
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/Lib/supabase/Client";

type Advisor = {
  id: string;
  advisor_name: string;
  company_name: string | null;
};

type InsuranceProduct = {
  id: string;
  advisor_id: string | null;
  name: string;
  description: string | null;
  category: string | null;
  image_url: string | null;
  inquiry_url: string | null;
  is_active: boolean;
};

const emptyForm = {
  advisor_id: "",
  name: "",
  description: "",
  category: "",
  inquiry_url: "",
  is_active: true,
};

export default function InsurancePage() {
  const supabase = createClient();

  const [products, setProducts] = useState<InsuranceProduct[]>([]);
  const [advisors, setAdvisors] = useState<Advisor[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [image, setImage] = useState<File | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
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

    await Promise.all([loadAdvisors(), loadProducts()]);
  }

  async function loadAdvisors() {
    const { data, error } = await supabase
      .from("insurance_advisors")
      .select("id, advisor_name, company_name")
      .eq("is_active", true)
      .order("advisor_name");

    if (error) {
      setMessage(error.message);
    } else {
      setAdvisors(data || []);
    }
  }

  async function loadProducts() {
    setLoading(true);

    const { data, error } = await supabase
      .from("insurance_products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(error.message);
    } else {
      setProducts(data || []);
    }

    setLoading(false);
  }

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  function startEdit(product: InsuranceProduct) {
    setEditingId(product.id);

    setForm({
      advisor_id: product.advisor_id || "",
      name: product.name || "",
      description: product.description || "",
      category: product.category || "",
      inquiry_url: product.inquiry_url || "",
      is_active: product.is_active,
    });

    setImage(null);
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setImage(null);
    setMessage("");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!form.name.trim()) {
      setMessage("Ilagay ang pangalan ng insurance product.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      let imageUrl: string | null = null;

      if (image) {
        const extension = image.name.split(".").pop() || "jpg";
        const filePath = `insurance/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("app-images")
          .upload(filePath, image);

        if (uploadError) throw uploadError;

        const { data } = supabase.storage
          .from("app-images")
          .getPublicUrl(filePath);

        imageUrl = data.publicUrl;
      }

      const productData = {
        advisor_id: form.advisor_id || null,
        name: form.name.trim(),
        description: form.description || null,
        category: form.category || null,
        inquiry_url: form.inquiry_url || null,
        is_active: form.is_active,
      };

      if (editingId) {
        const updateData = {
          ...productData,
          ...(imageUrl ? { image_url: imageUrl } : {}),
        };

        const { error } = await supabase
          .from("insurance_products")
          .update(updateData)
          .eq("id", editingId);

        if (error) throw error;

        setMessage("Matagumpay na na-update ang insurance product!");
      } else {
        const { error } = await supabase
          .from("insurance_products")
          .insert({
            ...productData,
            image_url: imageUrl,
          });

        if (error) throw error;

        setMessage("Matagumpay na naidagdag ang insurance product!");
      }

      setForm(emptyForm);
      setImage(null);
      setEditingId(null);

      await loadProducts();
    } catch (error: unknown) {
      setMessage(
        error instanceof Error ? error.message : "May naganap na error."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteProduct(id: string) {
    if (!confirm("Sigurado ka bang gusto mong tanggalin ang product na ito?")) {
      return;
    }

    const { error } = await supabase
      .from("insurance_products")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Matagumpay na natanggal ang insurance product.");
      await loadProducts();
    }
  }

  async function toggleStatus(product: InsuranceProduct) {
    const { error } = await supabase
      .from("insurance_products")
      .update({ is_active: !product.is_active })
      .eq("id", product.id);

    if (error) {
      setMessage(error.message);
    } else {
      await loadProducts();
    }
  }

  function getAdvisorName(advisorId: string | null) {
    if (!advisorId) return "No advisor assigned";

    const advisor = advisors.find((item) => item.id === advisorId);

    return advisor?.advisor_name || "Advisor unavailable";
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
              Insurance Products
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Manage insurance products and assign advisors.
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
            {editingId ? "Edit Insurance Product" : "Add New Insurance Product"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-5">

            <div>
              <label className={labelClass}>Product Name *</label>
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                className={inputClass}
                placeholder="e.g. Life Insurance Plan"
                required
              />
            </div>

            <div>
              <label className={labelClass}>Assign Insurance Advisor</label>
              <select
                name="advisor_id"
                value={form.advisor_id}
                onChange={handleChange}
                className={inputClass}
              >
                <option value="">Select an advisor (optional)</option>

                {advisors.map((advisor) => (
                  <option key={advisor.id} value={advisor.id}>
                    {advisor.advisor_name}
                    {advisor.company_name
                      ? ` - ${advisor.company_name}`
                      : ""}
                  </option>
                ))}
              </select>

              {advisors.length === 0 && (
                <p className="mt-2 text-xs text-amber-700">
                  Wala pang active advisor. Magdagdag muna sa Insurance Advisors.
                </p>
              )}
            </div>

            <div>
              <label className={labelClass}>Category</label>
              <select
                name="category"
                value={form.category}
                onChange={handleChange}
                className={inputClass}
              >
                <option value="">Select category</option>
                <option value="Life Insurance">Life Insurance</option>
                <option value="Health Insurance">Health Insurance</option>
                <option value="Critical Illness">Critical Illness</option>
                <option value="Accident Insurance">Accident Insurance</option>
                <option value="Investment Linked">Investment Linked</option>
                <option value="Education Plan">Education Plan</option>
                <option value="Retirement Plan">Retirement Plan</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className={labelClass}>Product Image</label>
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
                placeholder="Describe the insurance product..."
              />
            </div>

            <div>
              <label className={labelClass}>Inquiry / Contact URL</label>
              <input
                name="inquiry_url"
                value={form.inquiry_url}
                onChange={handleChange}
                className={inputClass}
                placeholder="https://m.me/..."
              />
              <p className="mt-2 text-xs text-slate-500">
                Optional. Puwedeng Messenger link ng assigned advisor.
              </p>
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
              Active Insurance Product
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
                    ? "Update Product"
                    : "Save Product"}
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
              Insurance Product List
            </h2>

            <span className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-bold text-emerald-800">
              {products.length} Products
            </span>
          </div>

          {loading ? (
            <p className="py-10 text-center text-slate-500">
              Loading products...
            </p>
          ) : products.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-emerald-200 bg-white p-10 text-center">
              <p className="font-semibold text-emerald-900">
                No insurance products added yet.
              </p>
              <p className="mt-2 text-sm text-slate-500">
                Add your first insurance product using the form above.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {products.map((product) => (
                <article
                  key={product.id}
                  className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm"
                >
                  {product.image_url && (
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="mb-4 h-44 w-full rounded-xl object-cover"
                    />
                  )}

                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-emerald-950">
                        {product.name}
                      </h3>

                      <p className="mt-1 text-sm text-emerald-700">
                        {product.category || "Insurance"}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                        product.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {product.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-slate-600">
                    {product.description || "No description provided."}
                  </p>

                  <p className="mt-3 text-sm font-semibold text-slate-700">
                    Advisor: {getAdvisorName(product.advisor_id)}
                  </p>

                  <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                    <button
                      onClick={() => startEdit(product)}
                      className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => toggleStatus(product)}
                      className="rounded-lg border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                    >
                      {product.is_active ? "Deactivate" : "Activate"}
                    </button>

                    <button
                      onClick={() => deleteProduct(product.id)}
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

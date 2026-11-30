
"use client";

import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type AffiliateProduct = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  image_url: string | null;
  price: number | null;
  affiliate_url: string;
  tag: string | null;
  is_active: boolean;
};

export default function AffiliatesPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<AffiliateProduct[]>([]);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<AffiliateProduct | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");

  const [form, setForm] = useState({
    name: "",
    description: "",
    category: "",
    price: "0",
    affiliate_url: "",
    tag: "",
    is_active: true,
  });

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

      await loadProducts();
      setChecking(false);
    }

    initialize();
  }, [router]);

  async function loadProducts() {
    const supabase = createClient();

    const { data, error } = await supabase
      .from("affiliate_products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("Unable to load products: " + error.message);
      return;
    }

    setProducts((data || []) as AffiliateProduct[]);
  }

  function updateField(field: string, value: string | boolean) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function resetForm() {
    setEditing(null);
    setImageFile(null);
    setImagePreview("");
    setForm({
      name: "",
      description: "",
      category: "",
      price: "0",
      affiliate_url: "",
      tag: "",
      is_active: true,
    });
  }

  function startEditing(product: AffiliateProduct) {
    setEditing(product);
    setImageFile(null);
    setImagePreview(product.image_url || "");

    setForm({
      name: product.name || "",
      description: product.description || "",
      category: product.category || "",
      price: String(product.price ?? 0),
      affiliate_url: product.affiliate_url || "",
      tag: product.tag || "",
      is_active: product.is_active ?? true,
    });

    setMessage("");
  }

  function handleImageChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setMessage("Please select an image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage("Image must not exceed 5MB.");
      return;
    }

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setMessage("");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoading(true);
    setMessage("");

    const supabase = createClient();

    let imageUrl = editing?.image_url || null;

    if (imageFile) {
      const extension =
        imageFile.name.split(".").pop()?.toLowerCase() || "jpg";

      const filePath = `affiliates/${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("app-images")
        .upload(filePath, imageFile, {
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) {
        setMessage("Image upload failed: " + uploadError.message);
        setLoading(false);
        return;
      }

      const { data } = supabase.storage
        .from("app-images")
        .getPublicUrl(filePath);

      imageUrl = data.publicUrl;
    }

    const productData = {
      name: form.name.trim(),
      description: form.description,
      category: form.category,
      price: Number(form.price),
      affiliate_url: form.affiliate_url.trim(),
      image_url: imageUrl,
      tag: form.tag,
      is_active: form.is_active,
    };

    const result = editing
      ? await supabase
          .from("affiliate_products")
          .update(productData)
          .eq("id", editing.id)
      : await supabase.from("affiliate_products").insert(productData);

    if (result.error) {
      setMessage("Save failed: " + result.error.message);
      setLoading(false);
      return;
    }

    setMessage(
      editing
        ? "Affiliate product successfully updated!"
        : "Affiliate product successfully added!"
    );

    resetForm();
    await loadProducts();
    setLoading(false);
  }

  async function deleteProduct(product: AffiliateProduct) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${product.name}"?`
    );

    if (!confirmed) return;

    const supabase = createClient();

    const { error } = await supabase
      .from("affiliate_products")
      .delete()
      .eq("id", product.id);

    if (error) {
      setMessage("Delete failed: " + error.message);
      return;
    }

    setMessage("Affiliate product successfully deleted!");
    await loadProducts();
  }

  async function toggleStatus(product: AffiliateProduct) {
    const supabase = createClient();

    const { error } = await supabase
      .from("affiliate_products")
      .update({ is_active: !product.is_active })
      .eq("id", product.id);

    if (error) {
      setMessage("Status update failed: " + error.message);
      return;
    }

    setMessage("Product status updated!");
    await loadProducts();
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
      <div className="mx-auto max-w-6xl">

        <button
          onClick={() => router.push("/admin")}
          className="mb-6 font-semibold text-emerald-900 hover:text-emerald-700"
        >
          ← Back to Dashboard
        </button>

        <h1 className="text-3xl font-black text-emerald-950">
          Affiliate Products
        </h1>

        <p className="mb-8 mt-2 text-slate-500">
          Add and manage products from Shopee and other affiliate programs.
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
            {editing ? "Edit Affiliate Product" : "Add New Affiliate Product"}
          </h2>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Product Name *
            </label>
            <input
              required
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
              className="w-full rounded-xl border border-pink-200 p-3 outline-none focus:border-emerald-800"
              placeholder="Enter product name"
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold">
                Category
              </label>
              <select
                value={form.category}
                onChange={(e) => updateField("category", e.target.value)}
                className="w-full rounded-xl border border-pink-200 bg-white p-3"
              >
                <option value="">Select Category</option>
                <option value="Electronics">Electronics</option>
                <option value="Home & Living">Home & Living</option>
                <option value="Beauty & Personal Care">Beauty & Personal Care</option>
                <option value="Fashion">Fashion</option>
                <option value="Health & Wellness">Health & Wellness</option>
                <option value="Kitchen">Kitchen</option>
                <option value="Accessories">Accessories</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold">
                Price (₱)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(e) => updateField("price", e.target.value)}
                className="w-full rounded-xl border border-pink-200 p-3"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Product Image
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="w-full rounded-xl border border-pink-200 p-3"
            />

            {imagePreview && (
              <img
                src={imagePreview}
                alt="Product preview"
                className="mt-4 h-40 w-40 rounded-xl object-cover"
              />
            )}
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Description
            </label>
            <textarea
              rows={4}
              value={form.description}
              onChange={(e) => updateField("description", e.target.value)}
              className="w-full rounded-xl border border-pink-200 p-3"
              placeholder="Write product description..."
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Affiliate URL *
            </label>
            <input
              required
              type="url"
              value={form.affiliate_url}
              onChange={(e) => updateField("affiliate_url", e.target.value)}
              className="w-full rounded-xl border border-pink-200 p-3"
              placeholder="https://..."
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold">
                Product Tag
              </label>
              <input
                value={form.tag}
                onChange={(e) => updateField("tag", e.target.value)}
                className="w-full rounded-xl border border-pink-200 p-3"
                placeholder="Example: Best Seller"
              />
            </div>

            <div className="flex items-center gap-3 pt-8">
              <input
                id="active"
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => updateField("is_active", e.target.checked)}
                className="h-5 w-5 accent-emerald-900"
              />
              <label htmlFor="active" className="text-sm font-semibold">
                Active (visible on website)
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-emerald-950 px-6 py-3 font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {loading
                ? "Saving..."
                : editing
                  ? "Save Changes"
                  : "Add Affiliate Product"}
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
          Saved Affiliate Products ({products.length})
        </h2>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <div
              key={product.id}
              className="overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-sm"
            >
              {product.image_url ? (
                <img
                  src={product.image_url}
                  alt={product.name}
                  className="h-48 w-full object-cover"
                />
              ) : (
                <div className="flex h-48 items-center justify-center bg-pink-50 text-6xl">
                  🛍️
                </div>
              )}

              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-black text-emerald-950">
                    {product.name}
                  </h3>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      product.is_active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {product.is_active ? "Active" : "Inactive"}
                  </span>
                </div>

                <p className="mt-2 text-sm text-slate-500">
                  {product.category || "No category"}
                </p>

                <p className="mt-3 font-bold text-emerald-900">
                  ₱{Number(product.price || 0).toLocaleString("en-PH")}
                </p>

                {product.tag && (
                  <p className="mt-2 text-xs font-bold text-pink-600">
                    {product.tag}
                  </p>
                )}

                <div className="mt-5 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => startEditing(product)}
                    className="rounded-lg bg-emerald-950 py-2 font-semibold text-white hover:bg-emerald-800"
                  >
                    Edit
                  </button>

                  <button
                    onClick={() => deleteProduct(product)}
                    className="rounded-lg bg-red-600 py-2 font-semibold text-white hover:bg-red-700"
                  >
                    Delete
                  </button>
                </div>

                <button
                  onClick={() => toggleStatus(product)}
                  className="mt-2 w-full rounded-lg border border-emerald-200 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50"
                >
                  {product.is_active ? "Deactivate" : "Activate"}
                </button>
              </div>
            </div>
          ))}
        </div>

        {products.length === 0 && (
          <p className="rounded-xl border border-pink-100 bg-white p-8 text-center text-slate-500">
            No affiliate products yet. Add your first product above.
          </p>
        )}
      </div>
    </main>
  );
}


"use client";

import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type Product = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  product_type: string | null;
  lifetime: number | null;
  monthly: number | null;
  image_url: string | null;
  icon: string | null;
  color: string | null;
  tag: string | null;
};

export default function ManageProductsPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<Product | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");

  const [form, setForm] = useState({
    name: "",
    category: "",
    product_type: "",
    description: "",
    lifetime: "0",
    monthly: "0",
    icon: "",
    color: "",
    tag: "",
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

      const { data: isAdmin, error } =
        await supabase.rpc("is_admin");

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
      .from("apps")
      .select(
        "id, name, description, category, product_type, lifetime, monthly, image_url, icon, color, tag"
      )
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("Unable to load products: " + error.message);
      return;
    }

    setProducts((data || []) as Product[]);
  }

  function startEditing(product: Product) {
    setEditing(product);
    setImageFile(null);
    setImagePreview(product.image_url || "");

    setForm({
      name: product.name || "",
      category: product.category || "",
      product_type: product.product_type || "",
      description: product.description || "",
      lifetime: String(product.lifetime ?? 0),
      monthly: String(product.monthly ?? 0),
      icon: product.icon || "",
      color: product.color || "",
      tag: product.tag || "",
    });

    setMessage("");
  }

  function updateField(field: string, value: string) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function handleImageChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Please select a JPG, PNG, or WEBP image.");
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

  async function handleUpdate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!editing) return;

    setLoading(true);
    setMessage("");

    const supabase = createClient();

    let imageUrl = editing.image_url;

    if (imageFile) {
      const extension =
        imageFile.name.split(".").pop()?.toLowerCase() || "jpg";

      const filePath = `${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("app-images")
        .upload(filePath, imageFile, {
          cacheControl: "3600",
          upsert: false,
          contentType: imageFile.type,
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

    const { error } = await supabase
      .from("apps")
      .update({
        name: form.name,
        category: form.category,
        product_type: form.product_type,
        description: form.description,
        lifetime: Number(form.lifetime),
        monthly: Number(form.monthly),
        icon: form.icon,
        color: form.color,
        tag: form.tag,
        image_url: imageUrl,
      })
      .eq("id", editing.id);

    if (error) {
      setMessage("Update failed: " + error.message);
      setLoading(false);
      return;
    }

    setMessage("Product successfully updated!");
    setEditing(null);
    setImageFile(null);
    await loadProducts();
    setLoading(false);
  }

  async function deleteProduct(product: Product) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${product.name}"?`
    );

    if (!confirmed) return;

    const supabase = createClient();

    const { error } = await supabase
      .from("apps")
      .delete()
      .eq("id", product.id);

    if (error) {
      setMessage("Delete failed: " + error.message);
      return;
    }

    setMessage("Product successfully deleted!");
    await loadProducts();
  }

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-pink-50 text-emerald-800">
        <div className="rounded-2xl border border-pink-200 bg-white px-8 py-6 text-center shadow-lg">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-pink-200 border-t-emerald-600" />
          Checking admin access...
        </div>
      </main>
    );
  }

  const inputStyle =
    "w-full rounded-xl border border-pink-200 bg-white p-3 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

  const labelStyle = "mb-2 block text-sm font-semibold text-emerald-900";

  return (
    <main className="min-h-screen bg-pink-50 px-4 py-10 text-slate-800">
      <div className="mx-auto max-w-5xl">

        <button
          onClick={() => router.push("/admin")}
          className="mb-6 font-semibold text-emerald-700 transition hover:text-emerald-900"
        >
          ← Back to Dashboard
        </button>

        <div className="mb-8 rounded-3xl border border-pink-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-2 inline-flex rounded-full bg-pink-100 px-4 py-1 text-sm font-semibold text-emerald-800">
            ADCreativePH Admin
          </div>

          <h1 className="text-3xl font-extrabold text-emerald-800">
            Manage Products
          </h1>

          <p className="mt-2 text-slate-500">
            View, edit prices, update product details, or delete products.
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <span className="rounded-full bg-pink-100 px-4 py-2 text-sm font-semibold text-emerald-800">
              {products.length} Products
            </span>
            <span className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-800">
              Product Management
            </span>
          </div>
        </div>

        {message && (
          <div className="mb-5 rounded-xl border border-pink-200 bg-white p-4 text-sm font-medium text-emerald-800 shadow-sm">
            {message}
          </div>
        )}

        {editing && (
          <form
            onSubmit={handleUpdate}
            className="mb-10 space-y-5 rounded-3xl border border-pink-200 bg-white p-6 shadow-md sm:p-8"
          >
            <div className="border-b border-pink-100 pb-4">
              <span className="text-sm font-semibold text-pink-500">
                PRODUCT SETTINGS
              </span>
              <h2 className="mt-1 text-2xl font-bold text-emerald-800">
                Edit Product
              </h2>
            </div>

            <div>
              <label className={labelStyle}>Product Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
                className={inputStyle}
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelStyle}>Category *</label>
                <select
                  required
                  value={form.category}
                  onChange={(e) => updateField("category", e.target.value)}
                  className={inputStyle}
                >
                  <option value="">Select Category</option>
                  <option value="Templates">Templates</option>
                  <option value="Ebooks">Ebooks</option>
                  <option value="Apps & Software">Apps & Software</option>
                  <option value="Business">Business</option>
                  <option value="Education">Education</option>
                  <option value="Graphics & Design">Graphics & Design</option>
                  <option value="Productivity">Productivity</option>
                  <option value="Digital Bundles">Digital Bundles</option>
                </select>
              </div>

              <div>
                <label className={labelStyle}>Product Type *</label>
                <select
                  required
                  value={form.product_type}
                  onChange={(e) => updateField("product_type", e.target.value)}
                  className={inputStyle}
                >
                  <option value="">Select Product Type</option>
                  <option value="Canva Template">Canva Template</option>
                  <option value="PDF Ebook">PDF Ebook</option>
                  <option value="Web Application">Web Application</option>
                  <option value="Software">Software</option>
                  <option value="Digital Planner">Digital Planner</option>
                  <option value="Printable">Printable</option>
                  <option value="Excel Template">Excel Template</option>
                  <option value="Google Sheets">Google Sheets</option>
                  <option value="Digital Bundle">Digital Bundle</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className={labelStyle}>Product Image / Cover</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
                className={inputStyle}
              />

              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="Product preview"
                  className="mt-4 h-40 w-40 rounded-2xl border border-pink-200 object-cover"
                />
              )}
            </div>

            <div>
              <label className={labelStyle}>Description</label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
                className={inputStyle}
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelStyle}>Lifetime Price (₱)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.lifetime}
                  onChange={(e) => updateField("lifetime", e.target.value)}
                  className={inputStyle}
                />
              </div>

              <div>
                <label className={labelStyle}>Monthly Price (₱)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.monthly}
                  onChange={(e) => updateField("monthly", e.target.value)}
                  className={inputStyle}
                />
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelStyle}>Product Icon</label>
                <input
                  value={form.icon}
                  onChange={(e) => updateField("icon", e.target.value)}
                  className={inputStyle}
                />
              </div>

              <div>
                <label className={labelStyle}>Product Tag</label>
                <input
                  value={form.tag}
                  onChange={(e) => updateField("tag", e.target.value)}
                  className={inputStyle}
                  placeholder="Example: Popular"
                />
              </div>
            </div>

            <div>
              <label className={labelStyle}>Color Gradient</label>
              <input
                value={form.color}
                onChange={(e) => updateField("color", e.target.value)}
                className={inputStyle}
              />
            </div>

            <div className="flex flex-wrap gap-3 border-t border-pink-100 pt-5">
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-emerald-600 px-6 py-3 font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
              >
                {loading ? "Saving Changes..." : "Save Changes"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setImageFile(null);
                  setImagePreview("");
                  setMessage("");
                }}
                className="rounded-xl border border-pink-200 bg-pink-100 px-6 py-3 font-bold text-emerald-800 transition hover:bg-pink-200"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          {products.map((product) => (
            <div
              key={product.id}
              className="rounded-3xl border border-pink-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
            >
              <div className="mb-4 flex items-start gap-4">
                {product.image_url ? (
                  <img
                    src={product.image_url}
                    alt={product.name}
                    className="h-20 w-20 rounded-2xl border border-pink-100 object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-pink-100 text-3xl">
                    {product.icon || "📦"}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-lg font-bold text-emerald-800">
                    {product.name}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {product.category || "No category"}
                  </p>
                  <p className="text-xs text-slate-400">
                    {product.product_type || "No product type"}
                  </p>

                  {product.tag && (
                    <span className="mt-2 inline-block rounded-full bg-pink-100 px-3 py-1 text-xs font-semibold text-pink-700">
                      {product.tag}
                    </span>
                  )}
                </div>
              </div>

              <div className="mb-4 rounded-2xl bg-pink-50 p-4">
                <p className="mb-2 text-sm text-slate-600">
                  Lifetime:{" "}
                  <span className="font-bold text-emerald-700">
                    ₱{Number(product.lifetime || 0).toLocaleString("en-PH")}
                  </span>
                </p>

                <p className="text-sm text-slate-600">
                  Monthly:{" "}
                  <span className="font-bold text-emerald-700">
                    ₱{Number(product.monthly || 0).toLocaleString("en-PH")}
                  </span>
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => startEditing(product)}
                  className="flex-1 rounded-xl bg-emerald-600 py-2.5 font-bold text-white transition hover:bg-emerald-700"
                >
                  Edit
                </button>

                <button
                  onClick={() => deleteProduct(product)}
                  className="flex-1 rounded-xl bg-pink-100 py-2.5 font-bold text-pink-700 transition hover:bg-pink-200"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>

        {products.length === 0 && (
          <p className="rounded-2xl border border-pink-200 bg-white p-8 text-center text-slate-500 shadow-sm">
            No products found. Add your first product.
          </p>
        )}

      </div>
    </main>
  );
}

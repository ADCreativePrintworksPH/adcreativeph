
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
  image_urls: string[] | null;
  icon: string | null;
  color: string | null;
  tag: string | null;
};

type GalleryItem = {
  url: string;
  file?: File;
};

export default function ManageProductsPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<Product | null>(null);

  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [galleryPreviews, setGalleryPreviews] = useState<string[]>([]);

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

      const { data: isAdmin, error } =
        await supabase.rpc("is_admin");

      if (!mounted) return;

      if (error || !isAdmin) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      await loadProducts();

      if (mounted) {
        setChecking(false);
      }
    }

    initialize();

    return () => {
      mounted = false;
    };
  }, [router]);

  // Generate temporary previews for newly selected files.
  useEffect(() => {
    const previews = galleryItems.map((item) =>
      item.file ? URL.createObjectURL(item.file) : item.url
    );

    setGalleryPreviews(previews);

    return () => {
      galleryItems.forEach((item, index) => {
        if (item.file && previews[index]) {
          URL.revokeObjectURL(previews[index]);
        }
      });
    };
  }, [galleryItems]);

  async function loadProducts() {
    const supabase = createClient();

    const { data, error } = await supabase
      .from("apps")
      .select(
        "id, name, description, category, product_type, lifetime, monthly, image_url, image_urls, icon, color, tag"
      )
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("Unable to load products: " + error.message);
      return;
    }

    setProducts((data || []) as Product[]);
  }

  function getProductImages(product: Product): string[] {
    const gallery = Array.isArray(product.image_urls)
      ? product.image_urls.filter(Boolean).slice(0, 3)
      : [];

    if (gallery.length > 0) {
      return gallery;
    }

    return product.image_url ? [product.image_url] : [];
  }

  function startEditing(product: Product) {
    setEditing(product);

    const existingImages = getProductImages(product);

    setGalleryItems(
      existingImages.map((url) => ({ url }))
    );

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
    const selectedFiles = Array.from(e.target.files || []);

    if (!selectedFiles.length) return;

    if (galleryItems.length + selectedFiles.length > 3) {
      setMessage("A maximum of 3 product photos is allowed.");
      e.target.value = "";
      return;
    }

    for (const file of selectedFiles) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        setMessage("Please select JPG, PNG, or WEBP images only.");
        e.target.value = "";
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        setMessage(`Image "${file.name}" exceeds the 5MB limit.`);
        e.target.value = "";
        return;
      }
    }

    setGalleryItems((previous) => [
      ...previous,
      ...selectedFiles.map((file) => ({
        url: "",
        file,
      })),
    ]);

    setMessage("");
    e.target.value = "";
  }

  function removeImage(index: number) {
    setGalleryItems((previous) =>
      previous.filter((_, i) => i !== index)
    );

    setMessage("");
  }

  function cancelEditing() {
    setEditing(null);
    setGalleryItems([]);
    setGalleryPreviews([]);
    setMessage("");
  }

  async function handleUpdate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!editing || loading) return;

    if (!form.name.trim()) {
      setMessage("Please enter a product name.");
      return;
    }

    setLoading(true);
    setMessage("");

    const supabase = createClient();
    const uploadedPaths: string[] = [];
    const finalImageUrls: string[] = [];

    // Keep existing photos and upload only newly selected files.
    for (const item of galleryItems) {
      if (item.file) {
        const extension =
          item.file.name.split(".").pop()?.toLowerCase() || "jpg";

        const safeExtension =
          extension.replace(/[^a-z0-9]/g, "") || "jpg";

        const filePath =
          `${crypto.randomUUID()}.${safeExtension}`;

        const { error: uploadError } = await supabase.storage
          .from("app-images")
          .upload(filePath, item.file, {
            cacheControl: "3600",
            upsert: false,
            contentType: item.file.type,
          });

        if (uploadError) {
          if (uploadedPaths.length) {
            await supabase.storage
              .from("app-images")
              .remove(uploadedPaths);
          }

          setMessage("Image upload failed: " + uploadError.message);
          setLoading(false);
          return;
        }

        uploadedPaths.push(filePath);

        const { data } = supabase.storage
          .from("app-images")
          .getPublicUrl(filePath);

        finalImageUrls.push(data.publicUrl);
      } else if (item.url) {
        finalImageUrls.push(item.url);
      }
    }

    const { error } = await supabase
      .from("apps")
      .update({
        name: form.name.trim(),
        category: form.category,
        product_type: form.product_type,
        description: form.description,
        lifetime: Number(form.lifetime),
        monthly: Number(form.monthly),
        icon: form.icon,
        color: form.color,
        tag: form.tag,

        // Preserve compatibility with the existing homepage.
        image_url: finalImageUrls[0] || null,
        image_urls: finalImageUrls,
      })
      .eq("id", editing.id);

    if (error) {
      if (uploadedPaths.length) {
        await supabase.storage
          .from("app-images")
          .remove(uploadedPaths);
      }

      setMessage("Update failed: " + error.message);
      setLoading(false);
      return;
    }

    setMessage("Product successfully updated!");

    setEditing(null);
    setGalleryItems([]);
    setGalleryPreviews([]);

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

    if (editing?.id === product.id) {
      cancelEditing();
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

  const labelStyle =
    "mb-2 block text-sm font-semibold text-emerald-900";

  return (
    <main className="min-h-screen bg-pink-50 px-4 py-10 text-slate-800">
      <div className="mx-auto max-w-5xl">

        <button
          type="button"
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
            View, edit prices, update product details and manage up to 3 photos per product.
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <span className="rounded-full bg-pink-100 px-4 py-2 text-sm font-semibold text-emerald-800">
              {products.length} Products
            </span>

            <span className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-800">
              Product Management
            </span>
          </div>

          <button
            type="button"
            onClick={() => router.push("/admin/apps")}
            className="mt-5 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-700"
          >
            + Add New Product
          </button>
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

              <p className="mt-1 text-sm text-slate-500">
                {editing.name}
              </p>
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

            {/* PRODUCT GALLERY */}
            <div className="rounded-2xl border border-pink-200 bg-pink-50/50 p-5">
              <label className={labelStyle}>
                Product Photos / Gallery
              </label>

              <p className="mb-3 text-sm text-slate-600">
                Upload up to 3 photos. The first photo is the main cover.
              </p>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={galleryItems.length >= 3}
                onChange={handleImageChange}
                className={inputStyle}
              />

              <p className="mt-2 text-xs text-slate-500">
                {galleryItems.length}/3 photos selected. JPG, PNG, or WEBP, maximum 5MB each.
              </p>

              {galleryPreviews.length > 0 && (
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {galleryPreviews.map((preview, index) => (
                    <div
                      key={`${editing.id}-gallery-${index}`}
                      className="overflow-hidden rounded-xl border border-pink-200 bg-white"
                    >
                      <img
                        src={preview}
                        alt={`Product photo ${index + 1}`}
                        className="h-36 w-full object-cover"
                      />

                      <div className="p-2">
                        <p className="text-xs font-semibold text-emerald-900">
                          {index === 0 ? "Main Photo" : `Photo ${index + 1}`}
                        </p>

                        <button
                          type="button"
                          onClick={() => removeImage(index)}
                          className="mt-1 text-xs font-semibold text-red-600 hover:text-red-700"
                        >
                          Remove Photo
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {galleryItems.length === 0 && (
                <p className="mt-3 text-sm text-slate-500">
                  No photos selected. This product will display its icon instead.
                </p>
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
                onClick={cancelEditing}
                disabled={loading}
                className="rounded-xl border border-pink-200 bg-pink-100 px-6 py-3 font-bold text-emerald-800 transition hover:bg-pink-200"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          {products.map((product) => {
            const images = getProductImages(product);

            return (
              <div
                key={product.id}
                className="rounded-3xl border border-pink-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <div className="mb-4 flex items-start gap-4">
                  {images.length > 0 ? (
                    <img
                      src={images[0]}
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

                {images.length > 1 && (
                  <div className="mb-4 flex gap-2">
                    {images.slice(0, 3).map((image, index) => (
                      <img
                        key={`${product.id}-${index}`}
                        src={image}
                        alt={`${product.name} photo ${index + 1}`}
                        className="h-14 w-14 rounded-lg border border-pink-100 object-cover"
                      />
                    ))}

                    <span className="self-center text-xs text-slate-500">
                      {images.length}/3 photos
                    </span>
                  </div>
                )}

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
                    type="button"
                    onClick={() => startEditing(product)}
                    className="flex-1 rounded-xl bg-emerald-600 py-2.5 font-bold text-white transition hover:bg-emerald-700"
                  >
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteProduct(product)}
                    className="flex-1 rounded-xl bg-pink-100 py-2.5 font-bold text-pink-700 transition hover:bg-pink-200"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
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

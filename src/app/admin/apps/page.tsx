"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/Lib/supabase/Client";

type DeliveryMode = "upload" | "drive" | "both";

export default function AddAppPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [digitalFile, setDigitalFile] = useState<File | null>(null);

  const [deliveryMethod, setDeliveryMethod] =
    useState<DeliveryMode>("upload");

  const [googleDriveUrl, setGoogleDriveUrl] = useState("");

  const [form, setForm] = useState({
    name: "",
    category: "",
    product_type: "",
    icon: "",
    description: "",
    lifetime: "0",
    monthly: "0",
    color: "from-blue-500 to-cyan-500",
    tag: "",
  });

  useEffect(() => {
    async function checkAdmin() {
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

      setChecking(false);
    }

    checkAdmin();
  }, [router]);

  // Generate previews for all selected product photos.
  useEffect(() => {
    const previews = imageFiles.map((file) =>
      URL.createObjectURL(file)
    );

    setImagePreviews(previews);

    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [imageFiles]);

  function updateField(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleImageChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const selectedFiles = Array.from(e.target.files || []);

    if (!selectedFiles.length) return;

    if (selectedFiles.length > 3) {
      setMessage("You can select a maximum of 3 product photos.");
      e.target.value = "";
      return;
    }

    for (const file of selectedFiles) {
      if (!file.type.startsWith("image/")) {
        setMessage("Please select image files only.");
        e.target.value = "";
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        setMessage(
          `Image "${file.name}" exceeds the 5MB limit.`
        );
        e.target.value = "";
        return;
      }
    }

    setMessage("");
    setImageFiles(selectedFiles);
    e.target.value = "";
  }

  function removeImage(index: number) {
    setImageFiles((prev) =>
      prev.filter((_, i) => i !== index)
    );
    setMessage("");
  }

  function handleDigitalFileChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];

    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      setMessage("Digital file must not exceed 50MB.");
      e.target.value = "";
      return;
    }

    setMessage("");
    setDigitalFile(file);
  }

  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (loading) return;

    setLoading(true);
    setMessage("");

    const supabase = createClient();

    const driveUrl = googleDriveUrl.trim();

    const hasFile =
      (deliveryMethod === "upload" ||
        deliveryMethod === "both") &&
      !!digitalFile;

    const hasDrive =
      (deliveryMethod === "drive" ||
        deliveryMethod === "both") &&
      !!driveUrl;

    if (!hasFile && !hasDrive) {
      setMessage(
        "Please upload a digital file or enter a Google Drive link."
      );
      setLoading(false);
      return;
    }

    if (
      driveUrl &&
      !/^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(
        driveUrl
      )
    ) {
      setMessage("Please enter a valid Google Drive URL.");
      setLoading(false);
      return;
    }

    const uploadedImagePaths: string[] = [];
    const uploadedImageUrls: string[] = [];

    let digitalFilePath: string | null = null;
    let digitalFileName: string | null = null;

    // Upload product photos.
    for (const imageFile of imageFiles) {
      const extension =
        imageFile.name.split(".").pop()?.toLowerCase() || "jpg";

      const safeExtension =
        extension.replace(/[^a-z0-9]/g, "") || "jpg";

      const imagePath =
        `${crypto.randomUUID()}.${safeExtension}`;

      const { error: imageError } = await supabase.storage
        .from("app-images")
        .upload(imagePath, imageFile, {
          cacheControl: "3600",
          upsert: false,
          contentType: imageFile.type,
        });

      if (imageError) {
        if (uploadedImagePaths.length) {
          await supabase.storage
            .from("app-images")
            .remove(uploadedImagePaths);
        }

        setMessage(
          "Image upload failed: " + imageError.message
        );
        setLoading(false);
        return;
      }

      uploadedImagePaths.push(imagePath);

      const { data } = supabase.storage
        .from("app-images")
        .getPublicUrl(imagePath);

      uploadedImageUrls.push(data.publicUrl);
    }

    // Upload digital product file.
    if (hasFile && digitalFile) {
      const extension =
        digitalFile.name.split(".").pop()?.toLowerCase() || "file";

      const safeExtension =
        extension.replace(/[^a-z0-9]/g, "") || "file";

      const filePath =
        `${crypto.randomUUID()}.${safeExtension}`;

      const { error: uploadError } = await supabase.storage
        .from("digital-products")
        .upload(filePath, digitalFile, {
          cacheControl: "3600",
          upsert: false,
          contentType:
            digitalFile.type || "application/octet-stream",
        });

      if (uploadError) {
        if (uploadedImagePaths.length) {
          await supabase.storage
            .from("app-images")
            .remove(uploadedImagePaths);
        }

        setMessage(
          "Digital file upload failed: " + uploadError.message
        );
        setLoading(false);
        return;
      }

      digitalFilePath = filePath;
      digitalFileName = digitalFile.name;
    }

    let actualDeliveryMethod: DeliveryMode;

    if (digitalFilePath && driveUrl) {
      actualDeliveryMethod = "both";
    } else if (digitalFilePath) {
      actualDeliveryMethod = "upload";
    } else {
      actualDeliveryMethod = "drive";
    }

    // Keep image_url for compatibility with existing products.
    // Save all selected photos in image_urls.
    const { error } = await supabase.from("apps").insert({
      name: form.name,
      category: form.category,
      product_type: form.product_type,
      icon: form.icon,
      description: form.description,
      lifetime: Number(form.lifetime),
      monthly: Number(form.monthly),
      color: form.color,
      tag: form.tag,

      image_url: uploadedImageUrls[0] || null,
      image_urls: uploadedImageUrls,

      delivery_method: actualDeliveryMethod,
      google_drive_url: driveUrl || null,
      digital_file_path: digitalFilePath,
      digital_file_name: digitalFileName,
    });

    if (error) {
      if (digitalFilePath) {
        await supabase.storage
          .from("digital-products")
          .remove([digitalFilePath]);
      }

      if (uploadedImagePaths.length) {
        await supabase.storage
          .from("app-images")
          .remove(uploadedImagePaths);
      }

      setMessage("Error: " + error.message);
      setLoading(false);
      return;
    }

    setMessage("Successfully added your product!");

    setLoading(false);

    setTimeout(() => {
      router.push("/admin");
      router.refresh();
    }, 1200);
  }

  const inputClass =
    "w-full rounded-xl border border-pink-200 bg-white p-3 text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

  const labelClass =
    "mb-2 block text-sm font-semibold text-emerald-950";

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-pink-50 text-emerald-900">
        Checking admin access...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-pink-50 px-4 py-10 text-slate-800">
      <div className="mx-auto max-w-2xl">

        <button
          type="button"
          onClick={() => router.push("/admin")}
          className="mb-6 font-semibold text-emerald-800 transition hover:text-emerald-600"
        >
          ← Back to Dashboard
        </button>

        <div className="mb-8">
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-emerald-700">
            ADCreativePH Admin
          </p>

          <h1 className="text-3xl font-bold text-emerald-950">
            Add New Product
          </h1>

          <p className="mt-2 text-slate-500">
            Add a digital product to ADCreativePH.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-pink-100 bg-white p-6 shadow-lg shadow-pink-100/50"
        >

          {/* PRODUCT NAME */}
          <div>
            <label className={labelClass}>
              Product Name *
            </label>

            <input
              required
              value={form.name}
              onChange={(e) =>
                updateField("name", e.target.value)
              }
              className={inputClass}
              placeholder="Example: Canva Business Template Bundle"
            />
          </div>

          {/* CATEGORY */}
          <div>
            <label className={labelClass}>
              Category *
            </label>

            <select
              required
              value={form.category}
              onChange={(e) =>
                updateField("category", e.target.value)
              }
              className={inputClass}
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

          {/* PRODUCT TYPE */}
          <div>
            <label className={labelClass}>
              Product Type *
            </label>

            <select
              required
              value={form.product_type}
              onChange={(e) =>
                updateField("product_type", e.target.value)
              }
              className={inputClass}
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

          {/* PRODUCT PHOTOS */}
          <div className="rounded-2xl border border-pink-200 bg-pink-50/50 p-5">
            <label className={labelClass}>
              Product Photos / Gallery
            </label>

            <p className="mb-3 text-sm text-slate-600">
              Upload up to 3 photos. The first photo will be
              the main product cover.
            </p>

            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageChange}
              className={`${inputClass} file:mr-4 file:rounded-lg file:border-0 file:bg-emerald-800 file:px-4 file:py-2 file:font-semibold file:text-white`}
            />

            <p className="mt-2 text-xs text-slate-500">
              Maximum 3 photos, 5MB per photo.
            </p>

            {imagePreviews.length > 0 && (
              <div className="mt-5">
                <p className="mb-3 text-sm font-semibold text-emerald-900">
                  Photo Preview ({imagePreviews.length}/3)
                </p>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {imagePreviews.map((preview, index) => (
                    <div
                      key={preview}
                      className="overflow-hidden rounded-xl border border-pink-200 bg-white"
                    >
                      <img
                        src={preview}
                        alt={`Product photo ${index + 1}`}
                        className="h-36 w-full object-cover"
                      />

                      <div className="p-2">
                        <p className="text-xs font-semibold text-emerald-900">
                          {index === 0
                            ? "Main Photo"
                            : `Photo ${index + 1}`}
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
              </div>
            )}
          </div>

          {/* DELIVERY SETTINGS */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">

            <div className="mb-4">
              <h2 className="text-lg font-bold text-emerald-950">
                Digital Product Delivery
              </h2>

              <p className="mt-1 text-sm text-slate-600">
                Choose how you want to deliver this product.
              </p>
            </div>

            <label className={labelClass}>
              Delivery Method *
            </label>

            <select
              value={deliveryMethod}
              onChange={(e) => {
                setDeliveryMethod(
                  e.target.value as DeliveryMode
                );
                setDigitalFile(null);
                setGoogleDriveUrl("");
                setMessage("");
              }}
              className={inputClass}
            >
              <option value="upload">Direct File Upload</option>
              <option value="drive">
                Google Drive Link (Manual Sharing)
              </option>
              <option value="both">
                Both (Upload + Google Drive)
              </option>
            </select>

            <p className="mt-3 text-xs leading-5 text-slate-600">
              You can provide an uploaded file, a Google Drive link,
              or both. At least one delivery option is required.
            </p>

            {(deliveryMethod === "upload" ||
              deliveryMethod === "both") && (
              <div className="mt-5 rounded-xl border border-pink-200 bg-white p-4">

                <label className={labelClass}>
                  Upload Digital Product File
                  {deliveryMethod === "upload"
                    ? " *"
                    : " (Optional)"}
                </label>

                <input
                  type="file"
                  required={deliveryMethod === "upload"}
                  onChange={handleDigitalFileChange}
                  className={`${inputClass} file:mr-4 file:rounded-lg file:border-0 file:bg-emerald-800 file:px-4 file:py-2 file:font-semibold file:text-white`}
                />

                <p className="mt-2 text-xs text-slate-500">
                  PDF, ZIP, DOCX, XLSX, PPTX, PNG, JPG, CSV, TXT
                  and other files. Maximum 50MB.
                </p>

                {digitalFile && (
                  <div className="mt-3 rounded-xl bg-emerald-50 p-3">
                    <p className="break-all text-sm font-semibold text-emerald-800">
                      {digitalFile.name}
                    </p>

                    <p className="text-xs text-slate-500">
                      {(digitalFile.size / (1024 * 1024)).toFixed(2)} MB
                    </p>

                    <button
                      type="button"
                      onClick={() => setDigitalFile(null)}
                      className="mt-2 text-xs font-semibold text-red-600 hover:text-red-700"
                    >
                      Remove File
                    </button>
                  </div>
                )}
              </div>
            )}

            {(deliveryMethod === "drive" ||
              deliveryMethod === "both") && (
              <div className="mt-5 rounded-xl border border-pink-200 bg-white p-4">

                <label className={labelClass}>
                  Google Drive URL
                  {deliveryMethod === "drive"
                    ? " *"
                    : " (Optional)"}
                </label>

                <input
                  type="url"
                  required={deliveryMethod === "drive"}
                  value={googleDriveUrl}
                  onChange={(e) =>
                    setGoogleDriveUrl(e.target.value)
                  }
                  placeholder="https://drive.google.com/..."
                  className={inputClass}
                />

                <p className="mt-2 text-xs leading-5 text-slate-500">
                  After payment approval, you can manually share the
                  Google Drive file with the customer's checkout email.
                  Keep the Drive file restricted.
                </p>
              </div>
            )}
          </div>

          {/* PRODUCT ICON */}
          <div>
            <label className={labelClass}>
              Product Icon (Emoji)
            </label>

            <input
              value={form.icon}
              onChange={(e) =>
                updateField("icon", e.target.value)
              }
              className={inputClass}
              placeholder="Example: 📚"
            />
          </div>

          {/* DESCRIPTION */}
          <div>
            <label className={labelClass}>
              Product Description
            </label>

            <textarea
              value={form.description}
              onChange={(e) =>
                updateField("description", e.target.value)
              }
              className={inputClass}
              rows={4}
              placeholder="Describe your digital product..."
            />
          </div>

          {/* PRICES */}
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className={labelClass}>
                Lifetime Price (₱)
              </label>

              <input
                type="number"
                min="0"
                step="0.01"
                value={form.lifetime}
                onChange={(e) =>
                  updateField("lifetime", e.target.value)
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>
                Monthly Price (₱)
              </label>

              <input
                type="number"
                min="0"
                step="0.01"
                value={form.monthly}
                onChange={(e) =>
                  updateField("monthly", e.target.value)
                }
                className={inputClass}
              />
            </div>
          </div>

          {/* COLOR */}
          <div>
            <label className={labelClass}>
              Color Gradient
            </label>

            <input
              value={form.color}
              onChange={(e) =>
                updateField("color", e.target.value)
              }
              className={inputClass}
              placeholder="from-blue-500 to-cyan-500"
            />
          </div>

          {/* TAG */}
          <div>
            <label className={labelClass}>
              Product Tag
            </label>

            <input
              value={form.tag}
              onChange={(e) =>
                updateField("tag", e.target.value)
              }
              className={inputClass}
              placeholder="Example: Popular"
            />
          </div>

          {/* MESSAGE */}
          {message && (
            <div className="rounded-xl border border-pink-200 bg-pink-50 p-4 text-sm text-slate-700">
              {message}
            </div>
          )}

          {/* SAVE */}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-800 py-3.5 font-bold text-white shadow-md transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? "Uploading and Saving..."
              : "Save Product"}
          </button>

        </form>
      </div>
    </main>
  );
}
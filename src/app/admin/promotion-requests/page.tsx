
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/Lib/supabase/Client";

type PromotionRequest = {
  id: string;
  business_name: string;
  contact_name: string;
  email: string | null;
  phone: string | null;
  description: string | null;
  image_url: string | null;
  website_url: string | null;
  social_media_url: string | null;
  package_name: string | null;
  budget: number | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

export default function PromotionRequestsPage() {
  const supabase = createClient();

  const [requests, setRequests] = useState<PromotionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [selectedRequest, setSelectedRequest] =
    useState<PromotionRequest | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");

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

    loadRequests();
  }

  async function loadRequests() {
    setLoading(true);

    const { data, error } = await supabase
      .from("promotion_requests")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(error.message);
    } else {
      setRequests(data || []);
    }

    setLoading(false);
  }

  async function updateStatus(
    request: PromotionRequest,
    status: "approved" | "rejected"
  ) {
    const action = status === "approved" ? "i-approve" : "i-reject";

    if (
      !confirm(
        `Sigurado ka bang gusto mong ${action} ang request ni ${request.business_name}?`
      )
    ) {
      return;
    }

    setUpdatingId(request.id);
    setMessage("");

    if (status === "approved") {
      const { error } = await supabase.rpc(
        "approve_promotion_request",
        {
          p_request_id: request.id,
        }
      );

      if (error) {
        setMessage("Hindi na-approve ang request: " + error.message);
        setUpdatingId(null);
        return;
      }

      // Send approval email after successful approval.
      try {
        const emailResponse = await fetch(
          "/api/send-promotion-approval",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              request_id: request.id,
            }),
          }
        );

        const emailResult = await emailResponse.json();

        if (!emailResponse.ok) {
          setMessage(
            "Na-approve ang application, pero hindi naipadala ang email: " +
              (emailResult.error || "Unknown email error.")
          );
        } else {
          setMessage(
            "Matagumpay na na-approve ang application! Naipadala na ang Promotion ID at payment link sa email ng applicant."
          );
        }
      } catch (emailError) {
        console.error("Approval email error:", emailError);

        setMessage(
          "Na-approve ang application, pero nagkaroon ng problema sa pagpapadala ng email."
        );
      }
    } else {
      const { error } = await supabase
        .from("promotion_requests")
        .update({ status: "rejected" })
        .eq("id", request.id)
        .eq("status", "pending");

      if (error) {
        setMessage("Hindi na-reject ang request: " + error.message);
        setUpdatingId(null);
        return;
      }

      setMessage("Na-reject na ang promotion request.");
    }

    if (selectedRequest?.id === request.id) {
      setSelectedRequest({ ...request, status });
    }

    await loadRequests();
    setUpdatingId(null);
  }

  async function resendApprovalEmail(request: PromotionRequest) {
    if (!request.email) {
      setMessage("Walang email address ang applicant.");
      return;
    }

    if (
      !confirm(
        `I-resend ang approval email sa ${request.email}?`
      )
    ) {
      return;
    }

    setUpdatingId(request.id);
    setMessage("");

    try {
      const response = await fetch("/api/send-promotion-approval", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          request_id: request.id,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setMessage(
          "Hindi naipadala ang email: " +
            (result.error || "Unknown error.")
        );
      } else {
        setMessage(
          `Matagumpay na naipadala ang approval email sa ${request.email}.`
        );
      }
    } catch (error) {
      console.error("Resend approval email error:", error);
      setMessage("Nagkaroon ng problema sa pagpapadala ng email.");
    } finally {
      setUpdatingId(null);
    }
  }

  const filteredRequests =
    filter === "all"
      ? requests
      : requests.filter((request) => request.status === filter);

  const pendingCount = requests.filter(
    (request) => request.status === "pending"
  ).length;

  const approvedCount = requests.filter(
    (request) => request.status === "approved"
  ).length;

  const rejectedCount = requests.filter(
    (request) => request.status === "rejected"
  ).length;

  function formatDate(date: string) {
    return new Date(date).toLocaleDateString("en-PH", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function formatBudget(budget: number | null) {
    return `₱${Number(budget || 0).toLocaleString("en-PH")}`;
  }

  function statusStyle(status: string) {
    if (status === "approved") {
      return "bg-emerald-100 text-emerald-800";
    }

    if (status === "rejected") {
      return "bg-red-100 text-red-700";
    }

    return "bg-amber-100 text-amber-800";
  }

  return (
    <main className="min-h-screen bg-[#fff7fa] p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-emerald-700">
              ADCreativePH Admin
            </p>

            <h1 className="mt-2 text-3xl font-bold text-emerald-950">
              Promotion Requests
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Review and manage business promotion applications.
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

        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Pending</p>
            <h2 className="mt-2 text-3xl font-bold text-amber-600">
              {pendingCount}
            </h2>
          </div>

          <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Approved</p>
            <h2 className="mt-2 text-3xl font-bold text-emerald-700">
              {approvedCount}
            </h2>
          </div>

          <div className="rounded-2xl border border-red-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Rejected</p>
            <h2 className="mt-2 text-3xl font-bold text-red-600">
              {rejectedCount}
            </h2>
          </div>
        </div>

        <section className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-emerald-950">
              Submitted Applications
            </h2>

            <button
              onClick={loadRequests}
              className="rounded-lg border border-emerald-200 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
            >
              ↻ Refresh
            </button>
          </div>

          <div className="mb-6 flex flex-wrap gap-2">
            {[
              { value: "all", label: "All Requests" },
              { value: "pending", label: "Pending" },
              { value: "approved", label: "Approved" },
              { value: "rejected", label: "Rejected" },
            ].map((item) => (
              <button
                key={item.value}
                onClick={() => setFilter(item.value)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold ${
                  filter === item.value
                    ? "bg-emerald-800 text-white"
                    : "border border-emerald-100 text-emerald-800 hover:bg-emerald-50"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="py-10 text-center text-slate-500">
              Loading applications...
            </p>
          ) : filteredRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-emerald-200 p-10 text-center">
              <p className="font-semibold text-emerald-900">
                No promotion requests found.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRequests.map((request) => (
                <article
                  key={request.id}
                  className="rounded-xl border border-slate-100 p-4 transition hover:border-emerald-200 sm:p-5"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 gap-4">
                      {request.image_url ? (
                        <img
                          src={request.image_url}
                          alt={request.business_name}
                          className="h-20 w-20 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-2xl font-bold text-emerald-800">
                          {request.business_name.charAt(0).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0">
                        <h3 className="font-bold text-emerald-950">
                          {request.business_name}
                        </h3>

                        <p className="mt-1 text-sm text-slate-600">
                          {request.contact_name}
                        </p>

                        <p className="text-sm text-slate-500">
                          {request.package_name || "No package selected"}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          Submitted: {formatDate(request.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${statusStyle(
                          request.status
                        )}`}
                      >
                        {request.status}
                      </span>

                      <button
                        onClick={() => setSelectedRequest(request)}
                        className="rounded-lg border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                      >
                        View Details
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <p className="text-sm font-bold text-emerald-800">
                      Budget: {formatBudget(request.budget)}
                    </p>


{request.status === "pending" ? (
  <div className="flex gap-2">
    <button
      onClick={() => updateStatus(request, "approved")}
      disabled={updatingId === request.id}
      className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
    >
      {updatingId === request.id ? "Updating..." : "Approve"}
    </button>

    <button
      onClick={() => updateStatus(request, "rejected")}
      disabled={updatingId === request.id}
      className="rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
    >
      Reject
    </button>
  </div>
) : request.status === "approved" ? (
  <button
    onClick={() => resendApprovalEmail(request)}
    disabled={updatingId === request.id}
    className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
  >
    {updatingId === request.id ? "Sending..." : "↻ Resend Approval Email"}
  </button>
) : null}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {selectedRequest && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
            <div className="my-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
              <div className="mb-5 flex items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-emerald-950">
                  Application Details
                </h2>

                <button
                  onClick={() => setSelectedRequest(null)}
                  className="rounded-lg px-3 py-2 text-xl text-slate-500 hover:bg-slate-100"
                >
                  ×
                </button>
              </div>

              {selectedRequest.image_url && (
                <img
                  src={selectedRequest.image_url}
                  alt={selectedRequest.business_name}
                  className="mb-5 h-52 w-full rounded-xl object-cover"
                />
              )}

              <h3 className="mb-4 text-2xl font-bold text-emerald-900">
                {selectedRequest.business_name}
              </h3>

              <div className="space-y-4 text-sm">
                <div>
                  <p className="font-semibold text-slate-500">Contact Person</p>
                  <p>{selectedRequest.contact_name}</p>
                </div>

                <div>
                  <p className="font-semibold text-slate-500">Email</p>
                  <p>{selectedRequest.email || "Not provided"}</p>
                </div>

                <div>
                  <p className="font-semibold text-slate-500">Phone</p>
                  <p>{selectedRequest.phone || "Not provided"}</p>
                </div>

                <div>
                  <p className="font-semibold text-slate-500">Package</p>
                  <p>{selectedRequest.package_name || "Not selected"}</p>
                </div>

                <div>
                  <p className="font-semibold text-slate-500">Budget</p>
                  <p className="font-bold text-emerald-800">
                    {formatBudget(selectedRequest.budget)}
                  </p>
                </div>

                <div>
                  <p className="font-semibold text-slate-500">Description</p>
                  <p className="whitespace-pre-wrap">
                    {selectedRequest.description || "No description provided."}
                  </p>
                </div>

                {selectedRequest.website_url && (
                  <div>
                    <p className="font-semibold text-slate-500">Website</p>
                    <a
                      href={selectedRequest.website_url}
                      target="_blank"
                      rel="noreferrer"
                      className="break-all text-emerald-700 underline"
                    >
                      {selectedRequest.website_url}
                    </a>
                  </div>
                )}

                {selectedRequest.social_media_url && (
                  <div>
                    <p className="font-semibold text-slate-500">
                      Social Media
                    </p>
                    <a
                      href={selectedRequest.social_media_url}
                      target="_blank"
                      rel="noreferrer"
                      className="break-all text-emerald-700 underline"
                    >
                      {selectedRequest.social_media_url}
                    </a>
                  </div>
                )}

                <div>
                  <p className="font-semibold text-slate-500">Status</p>
                  <span
                    className={`mt-1 inline-block rounded-full px-3 py-1 text-xs font-bold capitalize ${statusStyle(
                      selectedRequest.status
                    )}`}
                  >
                    {selectedRequest.status}
                  </span>
                </div>
              </div>

              {selectedRequest.status === "pending" && (
                <div className="mt-7 flex flex-wrap gap-3 border-t border-slate-100 pt-5">
                  <button
                    onClick={() =>
                      updateStatus(selectedRequest, "approved")
                    }
                    disabled={updatingId === selectedRequest.id}
                    className="rounded-xl bg-emerald-800 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                  >
                    Approve Request
                  </button>

                  <button
                    onClick={() =>
                      updateStatus(selectedRequest, "rejected")
                    }
                    disabled={updatingId === selectedRequest.id}
                    className="rounded-xl border border-red-200 px-6 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    Reject Request
                  </button>
                </div>
              )}

              <button
                onClick={() => setSelectedRequest(null)}
                className="mt-5 w-full rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

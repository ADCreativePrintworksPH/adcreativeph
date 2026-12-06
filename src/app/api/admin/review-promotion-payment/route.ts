
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

async function getAdminClient() {
  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Ignore read-only cookie contexts.
          }
        },
      },
    }
  );

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      supabase: null,
      adminSupabase: null,
      error: "Unauthorized. Please log in.",
      status: 401,
    };
  }

  const { data: isAdmin, error: adminError } =
    await supabase.rpc("is_admin");

  if (adminError || !isAdmin) {
    return {
      supabase: null,
      adminSupabase: null,
      error: "Admin access required.",
      status: 403,
    };
  }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing.");
  }

  const adminSupabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );

  return {
    supabase,
    adminSupabase,
    error: null,
    status: 200,
  };
}

// GET: Load payments and create temporary URLs for private proofs.
export async function GET() {
  try {
    const auth = await getAdminClient();

    if (!auth.supabase || !auth.adminSupabase) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const { data: payments, error } = await auth.adminSupabase
      .from("promotion_payments")
      .select(`
        id,
        promotion_id,
        payment_plan,
        amount,
        payment_method,
        payment_reference,
        payment_proof_url,
        status,
        submitted_at,
        reviewed_at,
        period_start,
        period_end,
        promotion:promoted_businesses (
          business_name,
          title
        )
      `)
      .order("submitted_at", { ascending: false });

    if (error) {
      console.error("Load promotion payments error:", error);
      return NextResponse.json(
        { error: "Could not load promotion payments." },
        { status: 400 }
      );
    }

    const paymentsWithProof = await Promise.all(
      (payments || []).map(async (payment) => {
        let proofUrl: string | null = null;

        if (payment.payment_proof_url) {
          const { data: signed, error: signedError } =
            await auth.adminSupabase!.storage
              .from("payment-proofs")
              .createSignedUrl(payment.payment_proof_url, 600);

          if (!signedError) {
            proofUrl = signed.signedUrl;
          } else {
            console.error("Create proof URL error:", signedError);
          }
        }

        return {
          ...payment,
          proof_url: proofUrl,
          payment_proof_url: undefined,
        };
      })
    );

    return NextResponse.json({
      success: true,
      payments: paymentsWithProof,
    });
  } catch (error) {
    console.error("Load promotion payments error:", error);

    return NextResponse.json(
      { error: "Unexpected server error." },
      { status: 500 }
    );
  }
}

// POST: Approve or reject a payment.
export async function POST(request: NextRequest) {
  try {
    const auth = await getAdminClient();

    if (!auth.supabase) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();
    const paymentId = body.payment_id;
    const decision = body.decision;

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      typeof paymentId !== "string" ||
      !uuidPattern.test(paymentId)
    ) {
      return NextResponse.json(
        { error: "Invalid payment ID." },
        { status: 400 }
      );
    }

    if (!["approved", "rejected"].includes(decision)) {
      return NextResponse.json(
        { error: "Invalid review decision." },
        { status: 400 }
      );
    }

    const { data, error } = await auth.supabase.rpc(
      "review_promotion_payment",
      {
        p_payment_id: paymentId,
        p_decision: decision,
      }
    );

    if (error) {
      console.error("Review promotion payment error:", error);

      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      promotion_id: data,
      decision,
      message:
        decision === "approved"
          ? "Payment approved successfully."
          : "Payment rejected successfully.",
    });
  } catch (error) {
    console.error("Review promotion payment error:", error);

    return NextResponse.json(
      { error: "Unexpected server error." },
      { status: 500 }
    );
  }
}


import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export async function POST() {
  try {
    const cookieStore = await cookies();

    const authClient = createServerClient(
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
            } catch {}
          },
        },
      }
    );

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user || !user.email) {
      return NextResponse.json(
        { success: false, error: "Please log in first." },
        { status: 401 }
      );
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json(
        {
          success: false,
          error: "Please confirm your email before linking orders.",
        },
        { status: 403 }
      );
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { data, error } = await supabase
      .from("orders")
      .update({ user_id: user.id })
      .ilike("customer_email", user.email)
      .is("user_id", null)
      .select("id");

    if (error) {
      console.error("LINK CUSTOMER ORDERS ERROR:", error);

      return NextResponse.json(
        { success: false, error: "Unable to link existing orders." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      linked_count: data?.length || 0,
      message: `${data?.length || 0} existing order(s) linked to your account.`,
    });
  } catch (error) {
    console.error("LINK CUSTOMER ORDERS ERROR:", error);

    return NextResponse.json(
      { success: false, error: "Server error while linking orders." },
      { status: 500 }
    );
  }
}

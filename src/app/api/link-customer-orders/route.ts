
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/Lib/supabase/server";
import { createClient } from "@supabase/supabase-js";

export async function POST() {
  try {
    const authSupabase = await createServerClient();

    const {
      data: { user },
      error: authError,
    } = await authSupabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        {
          success: false,
          error: "Authentication required.",
        },
        { status: 401 }
      );
    }

    if (!user.email || !user.email_confirmed_at) {
      return NextResponse.json(
        {
          success: false,
          error: "Please verify your email first.",
        },
        { status: 403 }
      );
    }

    const serviceRoleKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY;

    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL;

    if (!serviceRoleKey || !supabaseUrl) {
      console.error("Missing Supabase server configuration.");

      return NextResponse.json(
        {
          success: false,
          error: "Server configuration error.",
        },
        { status: 500 }
      );
    }

    const supabase = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { data, error } = await supabase.rpc(
      "link_verified_guest_orders",
      {
        p_user_id: user.id,
        p_email: user.email,
      }
    );

    if (error) {
      console.error("Guest order linking failed:", error);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to link guest orders.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      result: data,
    });
  } catch (error) {
    console.error("Link customer orders error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Internal server error.",
      },
      { status: 500 }
    );
  }
}

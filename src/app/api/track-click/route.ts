
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/Lib/supabase/server";

const allowedTypes = [
  "digital_product",
  "affiliate",
  "insurance_advisor",
  "insurance_product",
  "business_promotion",
  "ai_music_service",
];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const { type, id } = body;

    if (
      typeof type !== "string" ||
      !allowedTypes.includes(type) ||
      typeof id !== "string" ||
      !id.trim() ||
      id.length > 100
    ) {
      return NextResponse.json(
        { error: "Invalid tracking request." },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    const { error } = await supabase.from("click_events").insert({
      entity_type: type,
      entity_id: id,
      action: "click",
    });

    if (error) {
      console.error("Click tracking error:", error.message);

      return NextResponse.json(
        { error: "Unable to record click." },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Click tracking failed:", error);

    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400 }
    );
  }
}

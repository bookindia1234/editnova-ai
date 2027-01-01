import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/utils/serverAuth";

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = getAdminSupabase();
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData?.user) {
      return NextResponse.json({ error: "Invalid session" }, { status: 401 });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, tier } = await req.json();
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";

    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return NextResponse.json({ error: "Payment signature verification failed." }, { status: 400 });
    }

    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const { error: dbErr } = await admin.from("user_plans").upsert(
      {
        user_id: userData.user.id,
        email: userData.user.email || "",
        tier,
        credits_used: 0,
        videos_used: 0,
        expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (dbErr) {
      return NextResponse.json({ error: dbErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, tier, expiresAt });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Verification error." }, { status: 500 });
  }
}

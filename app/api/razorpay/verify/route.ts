import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/utils/serverAuth";

const PLAN_AMOUNTS_PAISE: Record<string, number> = {
  starter: 49900, // ₹499
  pro: 149900,    // ₹1,499
  ultra: 299900,  // ₹2,999
};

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

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json({ error: "Missing payment verification fields." }, { status: 400 });
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    if (!keyId || !keySecret) {
      return NextResponse.json({ error: "Razorpay keys missing on server." }, { status: 500 });
    }

    // 1. Verify HMAC-SHA256 cryptographic signature
    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return NextResponse.json({ error: "Payment signature verification failed." }, { status: 400 });
    }

    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    // 2. Fetch authoritative Order directly from Razorpay API
    const orderRes = await fetch(`https://razorpay.com{encodeURIComponent(razorpay_order_id)}`, {
      headers: { Authorization: `Basic ${basicAuth}` },
    });
    const order = await orderRes.json();
    if (!orderRes.ok || !order?.id) {
      return NextResponse.json({ error: "Could not verify Razorpay order." }, { status: 400 });
    }

    // 3. Verify order belongs to authenticated user & read server-bound tier
    if (order.notes?.userId !== userData.user.id) {
      return NextResponse.json({ error: "Order does not belong to this user." }, { status: 403 });
    }
    const verifiedTier = String(order.notes?.tier || "");
    const expectedAmount = PLAN_AMOUNTS_PAISE[verifiedTier];
    if (!expectedAmount || order.amount !== expectedAmount || order.currency !== "INR") {
      return NextResponse.json({ error: "Order amount or tier mismatch." }, { status: 400 });
    }

    // 4. Fetch authoritative Payment directly from Razorpay API
    const payRes = await fetch(`https://razorpay.com{encodeURIComponent(razorpay_payment_id)}`, {
      headers: { Authorization: `Basic ${basicAuth}` },
    });
    const payment = await payRes.json();
    if (!payRes.ok || !payment?.id) {
      return NextResponse.json({ error: "Could not verify Razorpay payment." }, { status: 400 });
    }

    // 5. Verify payment was captured, belongs to this order, and matches exact INR amount
    if (
      payment.order_id !== razorpay_order_id ||
      payment.status !== "captured" ||
      payment.amount !== expectedAmount ||
      payment.currency !== "INR"
    ) {
      return NextResponse.json(
        { error: `Payment not captured or amount invalid (status: ${payment.status || "unknown"}).` },
        { status: 400 }
      );
    }

    // 6. Prevent replay of an already-processed payment_id
    const { data: existingPlan } = await admin
      .from("user_plans")
      .select("last_payment_id")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (existingPlan?.last_payment_id === razorpay_payment_id) {
      return NextResponse.json({ ok: true, tier: verifiedTier, alreadyProcessed: true });
    }

    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const { error: dbErr } = await admin.from("user_plans").upsert(
      {
        user_id: userData.user.id,
        email: userData.user.email || "",
        tier: verifiedTier,
        credits_used: 0,
        videos_used: 0,
        last_payment_id: razorpay_payment_id,
        expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (dbErr) {
      return NextResponse.json({ error: dbErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, tier: verifiedTier, expiresAt });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Verification error." }, { status: 500 });
  }
}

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
      return NextResponse.json({ error: "Please sign in before upgrading." }, { status: 401 });
    }

    const admin = getAdminSupabase();
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData?.user) {
      return NextResponse.json({ error: "Session expired. Please sign in again." }, { status: 401 });
    }

    const { tier } = await req.json();
    const amount = PLAN_AMOUNTS_PAISE[String(tier)];
    if (!amount) {
      return NextResponse.json({ error: "Invalid plan selected." }, { status: 400 });
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return NextResponse.json({ error: "Razorpay keys not configured on server." }, { status: 500 });
    }

    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const rzRes = await fetch("https://razorpay.com", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount,
        currency: "INR",
        receipt: `en_${tier}_${Date.now()}`,
        notes: { userId: userData.user.id, email: userData.user.email || "", tier },
      }),
    });

    const order = await rzRes.json();
    if (!rzRes.ok) {
      return NextResponse.json({ error: order?.error?.description || "Failed to create Razorpay order." }, { status: 500 });
    }

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      email: userData.user.email || "",
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Payment order error." }, { status: 500 });
  }
}

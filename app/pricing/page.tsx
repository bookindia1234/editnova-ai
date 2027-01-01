"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Sparkles, ArrowLeft, ShieldCheck } from "lucide-react";
import { activatePlan, PlanTier } from "@/utils/projectStore";
import { getAuthHeaders, syncPlanFromCloud } from "@/utils/supabase";

const PLANS: Array<{
  tier: PlanTier;
  name: string;
  price: string;
  tagline: string;
  popular?: boolean;
  features: Array<string>;
}> = [
  {
    tier: "starter",
    name: "Starter Creator",
    price: "₹499",
    tagline: "For daily Reels & YouTube Shorts",
    features: [
      "30 Video Exports / month (No Watermark)",
      "80 AI Magic Director Credits / month",
      "Auto Subtitles, Beat Sync & Scene Cuts",
      "Full 1080p HD Export",
    ],
  },
  {
    tier: "pro",
    name: "Pro Creator",
    price: "₹1,499",
    tagline: "Best for full-time creators & editors",
    popular: true,
    features: [
      "Unlimited Video Exports (No Watermark)",
      "400 AI Magic Director Credits / month",
      "Long-to-Shorts Viral Clipper Unlocked",
      "Photo-to-Brand-Reel Ad Maker Unlocked",
    ],
  },
  {
    tier: "ultra",
    name: "Ultra Studio",
    price: "₹2,999",
    tagline: "For agencies & high-volume brands",
    features: [
      "Unlimited Everything + Priority AI",
      "1,200 AI Magic Director Credits / month",
      "Full Commercial & Client Rights",
      "Dedicated Priority Rendering",
    ],
  },
];

export default function EditNovaPricingPage() {
  const paymentsLive = Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [busyTier, setBusyTier] = useState<string | null>(null);

  const loadRazorpayScript = () =>
    new Promise<boolean>((resolve) => {
      if (typeof window !== "undefined" && (window as any).Razorpay) return resolve(true);
      const s = document.createElement("script");
      s.src = "https://razorpay.com";
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.body.appendChild(s);
    });

  const handleCheckout = async (tier: PlanTier, name: string) => {
    setBusyTier(tier);
    setStatus("Creating secure payment order…");
    try {
      const headers = await getAuthHeaders();
      if (!headers.Authorization) {
        router.push("/login");
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded) throw new Error("Could not load Razorpay checkout.");

      const res = await fetch("/api/razorpay/order", {
        method: "POST",
        headers,
        body: JSON.stringify({ tier }),
      });
      const orderData = await res.json();
      if (!res.ok) throw new Error(orderData.error || "Order failed");

      const rzp = new (window as any).Razorpay({
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "EditNova AI",
        description: `${name} (30 Days)`,
        order_id: orderData.orderId,
        prefill: { email: orderData.email },
        theme: { color: "#6e7bff" },
        handler: async (response: any) => {
          setStatus("Verifying payment…");
          const vRes = await fetch("/api/razorpay/verify", {
            method: "POST",
            headers,
            body: JSON.stringify({ ...response, tier }),
          });
          const vData = await vRes.json();
          if (!vRes.ok) {
            setStatus(vData.error || "Verification failed");
            return;
          }
          activatePlan(tier);
          await syncPlanFromCloud();
          setStatus(`${name} activated! Redirecting…`);
          router.push("/dashboard");
        },
      });
      rzp.open();
      setStatus("");
    } catch (err: any) {
      setStatus(err.message || "Payment error");
    } finally {
      setBusyTier(null);
    }
  };

  return (
    <div style={{ maxWidth: 460, minHeight: "100dvh", margin: "0 auto", padding: "16px 14px 32px", color: "#ececee", fontFamily: "'Inter', system-ui, sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <Link href="/dashboard" className="en-btn" style={{ minHeight: 34, padding: "4px 12px" }}>
          <ArrowLeft size={14} /> Dashboard
        </Link>
        <span style={{ fontSize: 12, color: "#8b93ff", fontWeight: 600 }}>30-Day Plans</span>
      </div>

      <div style={{ marginBottom: 18 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>Upgrade EditNova AI</h1>
        <p style={{ fontSize: 12, color: "#83858f" }}>Remove watermarks, unlock AI Clipper & Brand Reel, and get monthly AI credits.</p>
      </div>

      {status && (
        <div className="en-card" style={{ padding: 12, marginBottom: 14, borderColor: "#8b93ff", fontSize: 12, color: "#aab0ff" }}>
          {status}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {PLANS.map((plan) => (
          <div
            key={plan.tier}
            className="en-card"
            style={{
              padding: 18,
              borderColor: plan.popular ? "#8b93ff" : "rgba(255,255,255,0.08)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontSize: 16, fontWeight: 700 }}>{plan.name}</span>
                  {plan.popular && (
                    <span style={{ fontSize: 10, fontWeight: 700, background: "linear-gradient(160deg, #8b93ff, #4b55e8)", color: "#fff", padding: "2px 8px", borderRadius: 6 }}>
                      POPULAR
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: "#83858f", marginTop: 2 }}>{plan.tagline}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <span style={{ fontSize: 20, fontWeight: 700 }}>{plan.price}</span>
                <span style={{ fontSize: 11, color: "#83858f" }}>/30d</span>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
              {plan.features.map((feat) => (
                <div key={feat} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#c9ccdc" }}>
                  <Check size={14} color="#8b93ff" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>

            <button
              onClick={() => handleCheckout(plan.tier, plan.name)}
              disabled={busyTier === plan.tier}
              className={`en-btn ${plan.popular ? "en-btn-primary" : ""}`}
              style={{ width: "100%", minHeight: 38 }}
            >
              <Sparkles size={14} /> {busyTier === plan.tier ? "Opening Checkout…" : `Pay ${plan.price} with UPI / Card`}
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 18, fontSize: 11, color: "#83858f" }}>
        <ShieldCheck size={14} color="#8b93ff" /> Secured by Razorpay • Instant UPI & Card activation
      </div>
    </div>
  );
}

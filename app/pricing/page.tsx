"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Sparkles, ArrowLeft, ShieldCheck, KeyRound } from "lucide-react";
import { activatePlan, PlanTier, unlockWithCode } from "@/utils/projectStore";

const PLANS: Array<{
  id: PlanTier;
  name: string;
  price: string;
  tag: string;
  highlight: boolean;
  features: Array<string>;
}> = [
  {
    id: "starter",
    name: "Starter Monthly",
    price: "₹499",
    tag: "For Reels & Shorts",
    highlight: false,
    features: [
      "15 Videos / month (up to 10 mins each)",
      "720p HD export with small EditNova watermark",
      "80 AI Credits / month (English & Hinglish AI)",
      "Unlimited manual timeline, text, memes & SFX",
    ],
  },
  {
    id: "pro",
    name: "Pro Creator",
    price: "₹1,499",
    tag: "Most Popular",
    highlight: true,
    features: [
      "50 Videos / month (up to 1 Hour each)",
      "1080p Full HD • 100% Watermark-Free",
      "Long-to-Shorts AI Viral Clipper unlocked",
      "Photo-to-Brand-Reels + Suspense Hook Builder",
      "400 AI Credits / month + Studio Mic Enhancer",
    ],
  },
  {
    id: "ultra",
    name: "Ultra Studio",
    price: "₹2,999",
    tag: "Unlimited Power",
    highlight: false,
    features: [
      "Unlimited Videos / month (2+ Hours each)",
      "4K Ultra HD (2160p) • 100% Watermark-Free",
      "Unlimited Long-to-Shorts Clipper & Photo Reels",
      "1,200 AI Credits / month + Priority AI Speed",
    ],
  },
];

export default function PricingPage() {
  const [ownerCode, setOwnerCode] = useState("");
  const [msg, setMsg] = useState("");

  const handleSubscribe = (tier: PlanTier, name: string, price: string) => {
    activatePlan(tier);
    setMsg(`Razorpay checkout ready for ${name} (${price}/mo). Plan activated—redirecting to Dashboard...`);
    setTimeout(() => (window.location.href = "/dashboard"), 1200);
  };

  const handleOwnerUnlock = () => {
    if (unlockWithCode(ownerCode)) {
      setMsg("Owner Ultra Access unlocked! Redirecting to Dashboard...");
      setTimeout(() => (window.location.href = "/dashboard"), 900);
    } else {
      setMsg("Invalid access code.");
    }
  };
  return (
    <div style={{ minHeight: "100vh", background: "#07090f", color: "#f8fafc", padding: "24px 16px" }}>
      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32 }}>
          <Link href="/" style={{ color: "#94a3b8", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14 }}>
            <ArrowLeft size={16} /> Back to Home
          </Link>
          <Link href="/dashboard" style={{ color: "#f59e0b", textDecoration: "none", fontWeight: 700, fontSize: 14 }}>
            Open Dashboard →
          </Link>
        </div>

        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <span style={{ background: "rgba(245,158,11,0.15)", color: "#f59e0b", padding: "6px 14px", borderRadius: 99, fontSize: 12, fontWeight: 700 }}>
            1 FREE VIDEO INCLUDED • MONTHLY SUBSCRIPTIONS
          </span>
          <h1 style={{ fontSize: "clamp(28px, 5vw, 44px)", margin: "14px 0 10px" }}>
            Choose Your EditNova Monthly Plan
          </h1>
          <p style={{ color: "#94a3b8", maxWidth: 560, margin: "0 auto", fontSize: 15 }}>
            Try your first video completely free. Upgrade anytime via UPI, Cards, or Netbanking to unlock higher limits, 4K quality, and Long-to-Shorts AI clipping.
          </p>
        </div>

        {msg && (
          <div style={{ background: "#111827", border: "1px solid #f59e0b", color: "#fbbf24", padding: 14, borderRadius: 12, marginBottom: 24, textAlign: "center", fontSize: 14 }}>
            {msg}
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 20, marginBottom: 40 }}>
          {PLANS.map((plan) => (
            <div
              key={plan.id}
              style={{
                background: plan.highlight ? "linear-gradient(180deg, #161d2f 0%, #0e131f 100%)" : "#0e131f",
                border: plan.highlight ? "2px solid #f59e0b" : "1px solid #1e293b",
                borderRadius: 20,
                padding: 24,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <strong style={{ fontSize: 18 }}>{plan.name}</strong>
                  <span style={{ background: plan.highlight ? "#f59e0b" : "#1e293b", color: plan.highlight ? "#000" : "#94a3b8", fontSize: 11, fontWeight: 800, padding: "4px 10px", borderRadius: 99 }}>
                    {plan.tag}
                  </span>
                </div>
                <div style={{ margin: "16px 0" }}>
                  <span style={{ fontSize: 38, fontWeight: 900 }}>{plan.price}</span>
                  <span style={{ color: "#94a3b8", fontSize: 14 }}> / month</span>
                </div>
                <ul style={{ listStyle: "none", padding: 0, margin: "20px 0", display: "flex", flexDirection: "column", gap: 12 }}>
                  {plan.features.map((f) => (
                    <li key={f} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "#cbd5e1" }}>
                      <Check size={16} color="#10b981" style={{ flexShrink: 0 }} /> {f}
                    </li>
                  ))}
                </ul>
              </div>
              <button
                onClick={() => handleSubscribe(plan.id, plan.name, plan.price)}
                style={{
                  width: "100%",
                  background: plan.highlight ? "#f59e0b" : "#1e293b",
                  color: plan.highlight ? "#000" : "#fff",
                  border: 0,
                  borderRadius: 12,
                  padding: "12px 16px",
                  fontWeight: 800,
                  fontSize: 15,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <Sparkles size={16} /> Subscribe {plan.price}/mo
              </button>
            </div>
          ))}
        </div>
        <div style={{ background: "#0e131f", border: "1px solid #1e293b", borderRadius: 16, padding: 18, maxWidth: 480, margin: "0 auto 24px", display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <KeyRound size={18} color="#f59e0b" />
          <input
            type="text"
            value={ownerCode}
            onChange={(e) => setOwnerCode(e.target.value)}
            placeholder="Have an Owner / VIP Passcode?"
            style={{ flex: 1, minWidth: 160, background: "#07090f", color: "#fff", border: "1px solid #334155", borderRadius: 8, padding: "8px 12px", fontSize: 13 }}
          />
          <button
            onClick={handleOwnerUnlock}
            style={{ background: "#10b981", color: "#000", border: 0, borderRadius: 8, padding: "8px 14px", fontWeight: 700, fontSize: 13, cursor: "pointer" }}
          >
            Unlock
          </button>
        </div>

        <div style={{ textAlign: "center", color: "#64748b", fontSize: 12, display: "flex", justifyContent: "center", gap: 16, flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <ShieldCheck size={14} /> Secure UPI & Card Payments via Razorpay
          </span>
          <Link href="/legal" style={{ color: "#94a3b8" }}>Privacy Policy</Link>
          <Link href="/legal" style={{ color: "#94a3b8" }}>Terms of Service</Link>
          <Link href="/legal" style={{ color: "#94a3b8" }}>Refund Policy</Link>
        </div>
      </div>
    </div>
  );
}

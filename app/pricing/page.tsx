"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Sparkles, ArrowLeft, ShieldCheck } from "lucide-react";
import { activatePlan, PlanTier } from "@/utils/projectStore";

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
  const [status, setStatus] = useState("");

  const handleSelectPlan = (tier: PlanTier, name: string) => {
    activatePlan(tier);
    setStatus(`${name} preview activated! Connect Razorpay UPI keys in Vercel for live billing.`);
  };

  return (
    <div style={{ maxWidth: 460, minHeight: "100dvh", margin: "0 auto", padding: "16px 14px 32px", color: "#ececee", fontFamily: "'Inter', system-ui, sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <Link href="/dashboard" className="en-btn" style={{ minHeight: 34, padding: "4px 12px" }}>
          <ArrowLeft size={14} /> Dashboard
        </Link>
        <span style={{ fontSize: 12, color: "#8b93ff", fontWeight: 600 }}>Monthly Plans</span>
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
                <span style={{ fontSize: 11, color: "#83858f" }}>/mo</span>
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
              onClick={() => handleSelectPlan(plan.tier, plan.name)}
              className={`en-btn ${plan.popular ? "en-btn-primary" : ""}`}
              style={{ width: "100%", minHeight: 38 }}
            >
              <Sparkles size={14} /> Choose {plan.name}
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 18, fontSize: 11, color: "#83858f" }}>
        <ShieldCheck size={14} color="#8b93ff" /> Cancel anytime • Instant UPI & Card activation
      </div>
    </div>
  );
}

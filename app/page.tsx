"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles, Scissors, ShoppingBag, Film, ArrowRight, CheckCircle2, Play
} from "lucide-react";

export default function LandingPage() {
  const [sliderPos, setSliderPos] = useState(52);

  return (
    <div style={{ minHeight: "100vh", background: "#07090f", color: "#f8fafc", overflowX: "hidden" }}>
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(18px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulseGlow {
          0%, 100% { box-shadow: 0 0 24px rgba(245, 158, 11, 0.28); }
          50% { box-shadow: 0 0 42px rgba(245, 158, 11, 0.55); }
        }
        .anim-hero { animation: fadeUp 0.7s ease-out both; }
        .anim-delay { animation: fadeUp 0.9s ease-out 0.15s both; }
        .cta-glow { animation: pulseGlow 3s infinite; }
      `}</style>

      {/* Clean Navigation Bar */}
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", maxWidth: 1140, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ background: "linear-gradient(135deg, #f59e0b, #ef4444)", padding: "6px 10px", borderRadius: 10, fontWeight: 900, color: "#000" }}>
            EN
          </span>
          <strong style={{ fontSize: 19, letterSpacing: "-0.3px" }}>EditNova AI</strong>
        </div>

        <nav style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Link href="/pricing" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: 14, fontWeight: 600 }}>
            Pricing
          </Link>
          <Link
            href="/dashboard"
            style={{ background: "#f59e0b", color: "#000", textDecoration: "none", padding: "9px 18px", borderRadius: 99, fontWeight: 800, fontSize: 13 }}
          >
            Open Studio →
          </Link>
        </nav>
      </header>
      {/* Animated Hero Section */}
      <section className="anim-hero" style={{ textAlign: "center", padding: "48px 16px 36px", maxWidth: 880, margin: "0 auto" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(245,158,11,0.14)", color: "#f59e0b", padding: "6px 14px", borderRadius: 99, fontSize: 12, fontWeight: 800, marginBottom: 18 }}>
          <Sparkles size={14} /> 1 FREE WATERMARK-FREE VIDEO INCLUDED
        </span>

        <h1 style={{ fontSize: "clamp(32px, 6vw, 58px)", fontWeight: 900, lineHeight: 1.1, margin: "0 0 16px", letterSpacing: "-1px" }}>
          Edit Long Videos, Viral Shorts & Brand Reels in{" "}
          <span style={{ background: "linear-gradient(90deg, #f59e0b, #fb7185)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Simple English or Hinglish.
          </span>
        </h1>

        <p style={{ color: "#94a3b8", fontSize: "clamp(15px, 2.5vw, 18px)", maxWidth: 640, margin: "0 auto 28px", lineHeight: 1.6 }}>
          No complicated editing skills needed. Just tell EditNova AI what you want—cut awkward pauses, extract 30s–60s viral Shorts from 2-hour YouTube videos, add suspense hooks, or turn product photos into ads.
        </p>

        <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
          <Link
            href="/dashboard"
            className="cta-glow"
            style={{ background: "#f59e0b", color: "#000", textDecoration: "none", padding: "14px 28px", borderRadius: 14, fontWeight: 900, fontSize: 16, display: "inline-flex", alignItems: "center", gap: 8 }}
          >
            Start Editing Free <ArrowRight size={18} />
          </Link>
          <Link
            href="/pricing"
            style={{ background: "#111827", color: "#fff", border: "1px solid #1e293b", textDecoration: "none", padding: "14px 24px", borderRadius: 14, fontWeight: 700, fontSize: 15 }}
          >
            View Plans (From ₹499/mo)
          </Link>
        </div>
      </section>

            {/* Animated Live AI Studio Showcase */}
      <section className="anim-delay" style={{ maxWidth: 820, margin: "0 auto 56px", padding: "0 16px" }}>
        <div style={{ background: "#0e131f", border: "1px solid #1e293b", borderRadius: 22, padding: 18, boxShadow: "0 20px 50px rgba(0,0,0,0.5)" }}>
          {/* Top Mockup Header */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <div style={{ display: "flex", gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#ef4444" }} />
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#f59e0b" }} />
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#10b981" }} />
            </div>
            <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 700 }}>LIVE AI WORKFLOW PREVIEW</span>
          </div>

          {/* Animated Video Preview Box */}
          <div style={{ background: "linear-gradient(135deg, #1e1b4b, #31102f)", borderRadius: 16, padding: "28px 16px", textAlign: "center", border: "1px solid rgba(245,158,11,0.3)", marginBottom: 14 }}>
            <span style={{ background: "#f59e0b", color: "#000", fontSize: 11, fontWeight: 900, padding: "4px 12px", borderRadius: 99 }}>
              🔥 SUSPENSE HOOK + 9:16 REEL
            </span>
            <div style={{ fontSize: "clamp(22px, 4.5vw, 32px)", fontWeight: 900, color: "#facc15", margin: "14px 0 8px", textShadow: "0 4px 14px rgba(0,0,0,0.8)" }}>
              “WAIT FOR THE ENDING 🔥”
            </div>
            <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", fontSize: 11, color: "#e2e8f0" }}>
              <span style={{ background: "rgba(0,0,0,0.45)", padding: "4px 10px", borderRadius: 8 }}>✂️ Pauses Removed</span>
              <span style={{ background: "rgba(0,0,0,0.45)", padding: "4px 10px", borderRadius: 8 }}>🎙️ Studio Mic ON</span>
              <span style={{ background: "rgba(0,0,0,0.45)", padding: "4px 10px", borderRadius: 8 }}>🎵 Beat Synced</span>
            </div>
          </div>

          {/* Animated Multi-Track Visual Bars */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
            <div style={{ height: 18, borderRadius: 6, background: "linear-gradient(90deg, #3b82f6 65%, #f59e0b 65%)", opacity: 0.9 }} />
            <div style={{ height: 12, width: "78%", marginLeft: "10%", borderRadius: 6, background: "#0284c7" }} />
            <div style={{ height: 12, width: "55%", marginLeft: "25%", borderRadius: 6, background: "#9333ea" }} />
          </div>

          {/* Prompt Bar */}
          <div style={{ background: "#07090f", border: "1px solid #334155", borderRadius: 12, padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 12, color: "#cbd5e1" }}>
              💬 <em style={{ color: "#fbbf24" }}>“Add suspense hook at start, remove pauses, and make 9:16 reel”</em>
            </span>
            <span style={{ background: "#10b981", color: "#000", fontSize: 11, fontWeight: 900, padding: "4px 10px", borderRadius: 8, flexShrink: 0 }}>
              Done in 4s
            </span>
          </div>
        </div>
      </section>

            {/* 4 Core Superpowers Grid */}
      <section style={{ maxWidth: 1100, margin: "0 auto 56px", padding: "0 16px" }}>
        <h2 style={{ textAlign: "center", fontSize: "clamp(24px, 4vw, 34px)", marginBottom: 28 }}>
          Turn Hours of Manual Editing Into One Simple Prompt
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
          {[
            { icon: <Scissors size={22} color="#38bdf8" />, title: "Long-to-Shorts AI Clipper", desc: "Upload a 2-hour YouTube video and extract viral 30s–60s Shorts with auto-music and zoom captions." },
            { icon: <Film size={22} color="#f59e0b" />, title: "Suspense Teaser Hooks", desc: "Automatically pull the best climax from your gaming video or vlog to 0:00 so viewers watch till the end." },
            { icon: <ShoppingBag size={22} color="#a855f7" />, title: "Photo-to-Brand-Reels", desc: "Turn 1–5 product photos into animated 9:16 commercial Reels with AI ad copy and transitions." },
            { icon: <Play size={22} color="#10b981" />, title: "Pro Multi-Track Studio", desc: "Unlimited stacked rows for Text, Memes & Music with direct on-screen touch drag, fonts & green screen." },
          ].map((f) => (
            <div key={f.title} style={{ background: "#0e131f", border: "1px solid #1e293b", borderRadius: 18, padding: 20 }}>
              <div style={{ background: "#161d2f", width: 42, height: 42, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
                {f.icon}
              </div>
              <strong style={{ fontSize: 16, display: "block", marginBottom: 6 }}>{f.title}</strong>
              <p style={{ margin: 0, fontSize: 13, color: "#94a3b8", lineHeight: 1.5 }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section style={{ maxWidth: 900, margin: "0 auto 48px", padding: "0 16px" }}>
        <div style={{ background: "linear-gradient(135deg, #161d2f, #0e131f)", border: "1px solid #f59e0b", borderRadius: 24, padding: "32px 20px", textAlign: "center" }}>
          <h2 style={{ margin: "0 0 10px", fontSize: "clamp(22px, 4vw, 32px)" }}>
            Try Your First Video 100% Free
          </h2>
          <p style={{ color: "#cbd5e1", fontSize: 14, maxWidth: 520, margin: "0 auto 20px" }}>
            No credit card required to start. Upgrade to <strong>Starter (₹499/mo)</strong>, <strong>Pro Creator (₹1,499/mo)</strong>, or <strong>Ultra Studio (₹2,999/mo)</strong> anytime.
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: 16, flexWrap: "wrap", fontSize: 13, color: "#10b981", marginBottom: 22 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><CheckCircle2 size={15} /> UPI & Card Checkout</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><CheckCircle2 size={15} /> Private In-Browser Rendering</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><CheckCircle2 size={15} /> Cancel Anytime</span>
          </div>
          <Link
            href="/dashboard"
            style={{ background: "#f59e0b", color: "#000", textDecoration: "none", padding: "12px 26px", borderRadius: 12, fontWeight: 900, fontSize: 15, display: "inline-block" }}
          >
            Launch Creator Dashboard →
          </Link>
        </div>
      </section>

      {/* Clean Footer */}
      <footer style={{ borderTop: "1px solid #1e293b", padding: "24px 16px", textAlign: "center", fontSize: 12, color: "#64748b" }}>
        <div style={{ display: "flex", justifyContent: "center", gap: 18, flexWrap: "wrap", marginBottom: 10 }}>
          <Link href="/dashboard" style={{ color: "#94a3b8", textDecoration: "none" }}>Dashboard</Link>
          <Link href="/studio" style={{ color: "#94a3b8", textDecoration: "none" }}>Studio</Link>
          <Link href="/clipper" style={{ color: "#94a3b8", textDecoration: "none" }}>AI Clipper</Link>
          <Link href="/pricing" style={{ color: "#94a3b8", textDecoration: "none" }}>Pricing</Link>
          <Link href="/legal" style={{ color: "#94a3b8", textDecoration: "none" }}>Privacy, Terms & Refunds</Link>
        </div>
        <div>© {new Date().getFullYear()} EditNova AI. All rights reserved.</div>
      </footer>
    </div>
  );
}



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

      {/* Interactive Before vs. After AI Demo Slider */}
      <section className="anim-delay" style={{ maxWidth: 820, margin: "0 auto 56px", padding: "0 16px" }}>
        <div style={{ background: "#0e131f", border: "1px solid #1e293b", borderRadius: 22, padding: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#94a3b8", marginBottom: 10 }}>
            <span>Drag slider to compare Raw Footage vs. EditNova AI</span>
            <strong style={{ color: "#f59e0b" }}>{100 - sliderPos}% AI Enhanced</strong>
          </div>

          <div style={{ position: "relative", height: 240, borderRadius: 14, overflow: "hidden", background: "#05070c", userSelect: "none" }}>
            {/* Right Layer: EditNova AI Output */}
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(135deg, #1e1b4b, #31102f)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 20, textAlign: "center" }}>
              <span style={{ background: "#f59e0b", color: "#000", fontSize: 11, fontWeight: 900, padding: "4px 10px", borderRadius: 99, marginBottom: 10 }}>
                ✨ EDITNOVA AI OUTPUT (9:16 VIRAL REEL)
              </span>
              <div style={{ fontSize: "clamp(20px, 4vw, 30px)", fontWeight: 900, color: "#facc15", textShadow: "0 3px 12px rgba(0,0,0,0.8)" }}>
                “WAIT FOR THE ENDING 🔥”
              </div>
              <p style={{ fontSize: 12, color: "#e2e8f0", marginTop: 8 }}>
                Dead air removed • Studio Mic Enhancer ON • Auto Beat Music • Zoom Captions
              </p>
            </div>

            {/* Left Layer: Raw Boring Footage (Clipped by Slider) */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                width: `${sliderPos}%`,
                overflow: "hidden",
                background: "#111827",
                borderRight: "3px solid #f59e0b",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "min(85vw, 760px)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 16, textAlign: "center" }}>
                <span style={{ background: "#334155", color: "#cbd5e1", fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 99 }}>
                  RAW GALLERY VIDEO
                </span>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#64748b", marginTop: 12 }}>
                  “Umm... uhh... let me check...”
                </div>
                <p style={{ fontSize: 12, color: "#475569", marginTop: 6 }}>
                  Long awkward pauses • No captions • Echoey room audio
                </p>
              </div>
            </div>
          </div>

          <input
            type="range"
            min={5}
            max={95}
            value={sliderPos}
            onChange={(e) => setSliderPos(Number(e.target.value))}
            aria-label="Compare Before and After"
            style={{ width: "100%", marginTop: 12, accentColor: "#f59e0b", cursor: "ew-resize" }}
          />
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



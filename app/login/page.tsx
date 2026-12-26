"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail, ShieldCheck, KeyRound } from "lucide-react";
import { sendEmailOtp, verifyEmailOtp } from "@/utils/supabase";

export default function EmailOtpLoginPage() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes("@")) return setMsg("Please enter a valid email address.");
    setLoading(true);
    setMsg("");
    try {
      await sendEmailOtp(email);
      setStep("otp");
      setMsg(`Verification link sent to ${email}! Open your email and tap the link to sign in instantly.`);
    } catch (err: any) {
      setMsg(err?.message || "Could not send OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.trim().length < 6) return setMsg("Enter the 6-digit code from your email.");
    setLoading(true);
    setMsg("");
    try {
      await verifyEmailOtp(email, otp);
      setMsg("Verified! Syncing your plan & credits...");
      setTimeout(() => (window.location.href = "/dashboard"), 800);
    } catch (err: any) {
      setMsg(err?.message || "Invalid or expired OTP code.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "radial-gradient(circle at top, #111827 0%, #05070c 65%)", color: "#f8fafc", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ width: "100%", maxWidth: 420, background: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 24, padding: 28 }}>
        <Link href="/" style={{ color: "#94a3b8", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, marginBottom: 20 }}>
          <ArrowLeft size={15} /> Back to Home
        </Link>

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <span style={{ background: "linear-gradient(135deg, #f59e0b, #ea580c)", padding: "6px 10px", borderRadius: 10, fontWeight: 900, color: "#000" }}>
            EN
          </span>
          <strong style={{ fontSize: 20 }}>Sign In to EditNova AI</strong>
        </div>

        <p style={{ color: "#94a3b8", fontSize: 13, margin: "0 0 22px", lineHeight: 1.5 }}>
          Enter your email to get a instant 6-digit verification code—no password needed. Your free trial, subscription, and AI credits sync automatically.
        </p>

        {msg && (
          <div style={{ background: "rgba(245,158,11,0.14)", border: "1px solid #f59e0b", color: "#fbbf24", padding: 12, borderRadius: 12, fontSize: 13, marginBottom: 16 }}>
            {msg}
          </div>
        )}

        {step === "email" ? (
          <form onSubmit={handleSendOtp} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ position: "relative" }}>
              <Mail size={16} color="#94a3b8" style={{ position: "absolute", left: 12, top: 14 }} />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                style={{ width: "100%", boxSizing: "border-box", background: "rgba(0,0,0,0.45)", color: "#fff", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 12, padding: "12px 12px 12px 38px", fontSize: 14 }}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              style={{ background: "linear-gradient(135deg, #f59e0b, #ea580c)", color: "#000", border: 0, borderRadius: 12, padding: "13px", fontWeight: 900, fontSize: 14, cursor: "pointer" }}
            >
              {loading ? "Sending OTP..." : "Send 6-Digit OTP →"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ position: "relative" }}>
              <KeyRound size={16} color="#10b981" style={{ position: "absolute", left: 12, top: 14 }} />
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="Enter 6-digit OTP"
                style={{ width: "100%", boxSizing: "border-box", background: "rgba(0,0,0,0.45)", color: "#fff", border: "1px solid #10b981", borderRadius: 12, padding: "12px 12px 12px 38px", fontSize: 18, letterSpacing: 6, fontWeight: 800 }}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              style={{ background: "#10b981", color: "#000", border: 0, borderRadius: 12, padding: "13px", fontWeight: 900, fontSize: 14, cursor: "pointer" }}
            >
              {loading ? "Verifying..." : "Verify & Open Studio"}
            </button>
            <button
              type="button"
              onClick={() => { setStep("email"); setOtp(""); setMsg(""); }}
              style={{ background: "transparent", color: "#94a3b8", border: 0, fontSize: 12, cursor: "pointer" }}
            >
              Change email address
            </button>
          </form>
        )}

        <div style={{ marginTop: 20, textAlign: "center", fontSize: 12, color: "#64748b", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
          <ShieldCheck size={14} color="#10b981" /> Protected by Supabase Cloud Auth
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function LegalPage() {
  const [tab, setTab] = useState<"privacy" | "terms" | "refund">("privacy");

  return (
    <div style={{ minHeight: "100vh", background: "#07090f", color: "#e2e8f0", padding: "24px 16px" }}>
      <div style={{ maxWidth: 800, margin: "0 auto" }}>
        <Link href="/" style={{ color: "#f59e0b", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 20, fontSize: 14 }}>
          <ArrowLeft size={16} /> Back to EditNova AI
        </Link>

        <h1 style={{ margin: "0 0 16px" }}>Legal & Policies</h1>

        <div style={{ display: "flex", gap: 8, marginBottom: 24, flexWrap: "wrap" }}>
          {[
            { id: "privacy", label: "Privacy Policy" },
            { id: "terms", label: "Terms of Service" },
            { id: "refund", label: "Refund & Cancellation Policy" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as "privacy" | "terms" | "refund")}
              style={{
                background: tab === t.id ? "#f59e0b" : "#111827",
                color: tab === t.id ? "#000" : "#cbd5e1",
                border: "1px solid #1e293b",
                borderRadius: 10,
                padding: "8px 16px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ background: "#0e131f", border: "1px solid #1e293b", borderRadius: 16, padding: 24, lineHeight: 1.7, fontSize: 14, color: "#cbd5e1" }}>
          {tab === "privacy" && (
            <>
              <h2 style={{ color: "#fff", marginTop: 0 }}>Privacy Policy</h2>
              <p>EditNova AI processes your video, photo, and audio files directly inside your browser so your raw media stays private on your device.</p>
              <p>We only send lightweight editing prompts and audio transcripts to AI models to execute your requested edits. We never sell your personal data or media files.</p>
              <p>Payment transactions are securely processed by Razorpay. We do not store your UPI PIN, card numbers, or banking credentials.</p>
            </>
          )}
          {tab === "terms" && (
            <>
              <h2 style={{ color: "#fff", marginTop: 0 }}>Terms of Service</h2>
              <p>By using EditNova AI, you confirm that you own or have permission to edit the videos, images, and audio you upload.</p>
              <p>Every new user receives 1 free trial video export. Continued usage requires an active monthly subscription (Starter ₹499/mo, Pro Creator ₹1,499/mo, or Ultra Studio ₹2,999/mo).</p>
              <p>Automated scraping, account sharing, or abusing AI endpoints is prohibited.</p>
            </>
          )}

          {tab === "refund" && (
            <>
              <h2 style={{ color: "#fff", marginTop: 0 }}>Refund & Cancellation Policy</h2>
              <p>You may cancel your monthly subscription at any time from your account settings; your active plan continues until the end of the current 30-day billing cycle.</p>
              <p>Because we offer a complete free trial video before purchase, monthly subscription payments are non-refundable once the billing period begins, except in cases of duplicate charges or verified technical failure.</p>
              <p>For billing support, contact: <strong>support@editnova.in</strong></p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}



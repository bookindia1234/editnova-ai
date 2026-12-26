"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Film, Scissors, ShoppingBag, Crown, FolderOpen, ArrowRight, Sparkles
} from "lucide-react";
import { getUserUsage, listProjectsLocal, SavedProject } from "@/utils/projectStore";
import { syncPlanFromCloud, signOutUser } from "@/utils/supabase";
export default function DashboardPage() {
  const [usage, setUsage] = useState(getUserUsage());
  const [projects, setProjects] = useState<Array<SavedProject>>([]);

    const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    setUsage(getUserUsage());
    if (typeof window !== "undefined") {
      setUserEmail(localStorage.getItem("editnova_user_email") || "");
    }
    syncPlanFromCloud().then((row) => {
      if (row?.email) setUserEmail(row.email);
      setUsage(getUserUsage());
    });
    listProjectsLocal().then(setProjects);
  }, []);

  const cards = [
    {
      title: "AI Magic Director",
      desc: "Pro cinema camera moves (Crash Zoom, Dolly Push), studio film looks & simple English/Hinglish AI edits.",
      href: "/ai-editor",
      icon: <Sparkles size={22} color="#f59e0b" />,
      badge: "All Plans",
      locked: false,
    },
    {
      title: "Photo-to-Brand-Reel",
      desc: "Turn 1–5 product photos into an animated 9:16 commercial Reel with 3D motion & AI ad copy.",
      href: usage.limits.canPhotoReel ? "/brand-reel" : "/pricing",
      icon: <ShoppingBag size={22} color="#a855f7" />,
      badge: usage.limits.canPhotoReel ? "Unlocked" : "Pro & Ultra",
      locked: !usage.limits.canPhotoReel,
    },
    {
      title: "Long-to-Shorts AI Clipper",
      desc: "Extract viral 30s–60s Shorts from 1–2 hour YouTube videos & podcasts with auto-music & zoom captions.",
      href: usage.limits.canClipper ? "/clipper" : "/pricing",
      icon: <Scissors size={22} color="#38bdf8" />,
      badge: usage.limits.canClipper ? "Unlocked" : "Pro & Ultra",
      locked: !usage.limits.canClipper,
    },
    {
      title: "Multi-Track Timeline Studio",
      desc: "Precision manual timeline with unlimited stacked Text, Meme & Music tracks + Canva transitions.",
      href: "/studio",
      icon: <Film size={22} color="#10b981" />,
      badge: "0 AI Credits",
      locked: false,
    },
  ];
  return (
    <div style={{ minHeight: "100vh", background: "radial-gradient(circle at top, #111827 0%, #05070c 65%)", color: "#f8fafc", padding: "18px 16px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, background: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 18, padding: "12px 16px", marginBottom: 28 }}>
          <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "#fff" }}>
            <span style={{ background: "linear-gradient(135deg, #f59e0b, #ea580c)", padding: "6px 10px", borderRadius: 10, fontWeight: 900, color: "#000" }}>
              EN
            </span>
            <strong style={{ fontSize: 18 }}>EditNova AI</strong>
          </Link>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ background: "rgba(0,0,0,0.4)", border: "1px solid rgba(255,255,255,0.08)", padding: "6px 12px", borderRadius: 99, fontSize: 12, color: "#cbd5e1" }}>
              <strong style={{ color: "#f59e0b" }}>{usage.limits.name}</strong> • Videos:{" "}
              <strong>{usage.videosUsed}/{usage.limits.maxVideos > 9000 ? "∞" : usage.limits.maxVideos}</strong> • Credits:{" "}
              <strong>{usage.limits.maxCredits - usage.creditsUsed}</strong>
            </span>
                        {userEmail ? (
              <button
                onClick={signOutUser}
                title="Sign out or switch email"
                style={{ background: "rgba(255,255,255,0.08)", color: "#cbd5e1", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 99, padding: "7px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
              >
                {userEmail} • Switch
              </button>
            ) : (
              <Link
                href="/login"
                style={{ background: "rgba(255,255,255,0.1)", color: "#fff", textDecoration: "none", borderRadius: 99, padding: "8px 14px", fontSize: 12, fontWeight: 700 }}
              >
                Sign In
              </Link>
            )}
            <Link
              href="/pricing"
              style={{ background: "linear-gradient(135deg, #f59e0b, #ea580c)", color: "#000", textDecoration: "none", padding: "8px 16px", borderRadius: 99, fontWeight: 800, fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <Crown size={15} /> Upgrade
            </Link>
          </div>
        </header>

        <h1 style={{ fontSize: "clamp(24px, 4vw, 34px)", margin: "0 0 6px" }}>Creator Workspace</h1>
        <p style={{ color: "#94a3b8", margin: "0 0 24px", fontSize: 14 }}>
          Pick a dedicated studio below—each tool runs fast and distraction-free on your device.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(245px, 1fr))", gap: 16, marginBottom: 32 }}>
          {cards.map((c) => (
            <Link
              key={c.title}
              href={c.href}
              style={{
                background: "rgba(15, 23, 42, 0.55)",
                backdropFilter: "blur(16px)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 20,
                padding: 20,
                textDecoration: "none",
                color: "#f8fafc",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 14,
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <div style={{ background: "rgba(255,255,255,0.06)", padding: 10, borderRadius: 12 }}>{c.icon}</div>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 99, background: c.locked ? "rgba(245,158,11,0.15)" : "rgba(255,255,255,0.06)", color: c.locked ? "#f59e0b" : "#94a3b8" }}>
                    {c.badge}
                  </span>
                </div>
                <strong style={{ fontSize: 17, display: "block", marginBottom: 6 }}>{c.title}</strong>
                <p style={{ margin: 0, fontSize: 13, color: "#94a3b8", lineHeight: 1.5 }}>{c.desc}</p>
              </div>
              <div style={{ color: "#f59e0b", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>
                {c.locked ? "Unlock with Pro" : "Launch Studio"} <ArrowRight size={14} />
              </div>
            </Link>
          ))}
        </div>
        <div style={{ background: "rgba(15, 23, 42, 0.55)", backdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 20, padding: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <FolderOpen size={18} color="#f59e0b" />
            <strong style={{ fontSize: 16 }}>Recent Saved Projects</strong>
          </div>
          {projects.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: 13, margin: 0 }}>
              No saved projects yet. Open any studio above to create your first video!
            </p>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              {projects.map((p) => (
                <Link
                  key={p.id}
                  href={`/studio?projectId=${p.id}`}
                  style={{ background: "rgba(0,0,0,0.4)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12, padding: 14, textDecoration: "none", color: "#fff" }}
                >
                  <strong style={{ display: "block", fontSize: 14, marginBottom: 4 }}>{p.name}</strong>
                  <span style={{ fontSize: 11, color: "#64748b" }}>
                    {new Date(p.updatedAt).toLocaleDateString()} • {p.project.segs.length} clip(s)
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Film, Scissors, ShoppingBag, Crown, FolderOpen, ArrowRight, Zap
} from "lucide-react";
import { getUserUsage, listProjectsLocal, SavedProject } from "@/utils/projectStore";

export default function DashboardPage() {
  const [usage, setUsage] = useState(getUserUsage());
  const [projects, setProjects] = useState<Array<SavedProject>>([]);

  useEffect(() => {
    setUsage(getUserUsage());
    listProjectsLocal().then(setProjects);
  }, []);

  const cards = [
    {
      title: "Full AI Video Studio",
      desc: "Multi-track timeline, drag & style text/memes, green screen, SFX, and Suspense Teaser Hooks.",
      href: "/studio?mode=video",
      icon: <Film size={22} color="#f59e0b" />,
      badge: "All Plans",
      locked: false,
    },
    {
      title: "Long-to-Shorts AI Clipper",
      desc: "Turn 1–2 hour YouTube videos & podcasts into viral 30s–60s Shorts with auto-music & zoom captions.",
      href: usage.limits.canClipper ? "/clipper" : "/pricing",
      icon: <Scissors size={22} color="#38bdf8" />,
      badge: usage.limits.canClipper ? "Unlocked" : "Pro & Ultra",
      locked: !usage.limits.canClipper,
    },
    {
      title: "Photo-to-Brand-Reel",
      desc: "Turn 1–5 product photos into an animated commercial Reel with AI ad hooks & transitions.",
      href: usage.limits.canPhotoReel ? "/studio?mode=photo-reel" : "/pricing",
      icon: <ShoppingBag size={22} color="#a855f7" />,
      badge: usage.limits.canPhotoReel ? "Unlocked" : "Pro & Ultra",
      locked: !usage.limits.canPhotoReel,
    },
    {
      title: "1-Tap Audio & Silence Cleaner",
      desc: "Remove awkward pauses and enhance cheap phone audio to studio podcast quality.",
      href: "/studio?mode=video&autoClean=1",
      icon: <Zap size={22} color="#10b981" />,
      badge: "0 AI Credits",
      locked: false,
    },
  ];
  return (
    <div style={{ minHeight: "100vh", background: "#07090f", color: "#f8fafc", padding: "20px 16px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, paddingBottom: 20, borderBottom: "1px solid #1e293b", marginBottom: 28 }}>
          <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "#fff" }}>
            <span style={{ background: "linear-gradient(135deg, #f59e0b, #ef4444)", padding: "6px 10px", borderRadius: 10, fontWeight: 900, color: "#000" }}>
              EN
            </span>
            <strong style={{ fontSize: 18 }}>EditNova AI</strong>
          </Link>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ background: "#111827", border: "1px solid #1e293b", padding: "6px 12px", borderRadius: 99, fontSize: 12, color: "#cbd5e1" }}>
              Plan: <strong style={{ color: "#f59e0b" }}>{usage.limits.name}</strong> • Videos:{" "}
              <strong>{usage.videosUsed}/{usage.limits.maxVideos > 9000 ? "∞" : usage.limits.maxVideos}</strong> • AI Credits:{" "}
              <strong>{usage.limits.maxCredits - usage.creditsUsed}</strong>
            </span>
            <Link
              href="/pricing"
              style={{ background: "#f59e0b", color: "#000", textDecoration: "none", padding: "8px 16px", borderRadius: 99, fontWeight: 800, fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <Crown size={15} /> Upgrade Plan
            </Link>
          </div>
        </header>

        <h1 style={{ fontSize: "clamp(24px, 4vw, 34px)", margin: "0 0 8px" }}>Creator Dashboard</h1>
        <p style={{ color: "#94a3b8", margin: "0 0 28px", fontSize: 14 }}>
          Choose a workspace below to start creating—your raw files stay fast and private on your device.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 16, marginBottom: 36 }}>
          {cards.map((c) => (
            <Link
              key={c.title}
              href={c.href}
              style={{
                background: "#0e131f",
                border: "1px solid #1e293b",
                borderRadius: 18,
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
                  <div style={{ background: "#161d2f", padding: 10, borderRadius: 12 }}>{c.icon}</div>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 99, background: c.locked ? "rgba(245,158,11,0.15)" : "#1e293b", color: c.locked ? "#f59e0b" : "#94a3b8" }}>
                    {c.badge}
                  </span>
                </div>
                <strong style={{ fontSize: 17, display: "block", marginBottom: 6 }}>{c.title}</strong>
                <p style={{ margin: 0, fontSize: 13, color: "#94a3b8", lineHeight: 1.5 }}>{c.desc}</p>
              </div>
              <div style={{ color: "#f59e0b", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>
                {c.locked ? "Unlock with Pro" : "Open Tool"} <ArrowRight size={14} />
              </div>
            </Link>
          ))}
        </div>
  return (
    <div style={{ minHeight: "100vh", background: "#07090f", color: "#f8fafc", padding: "20px 16px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, paddingBottom: 20, borderBottom: "1px solid #1e293b", marginBottom: 28 }}>
          <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "#fff" }}>
            <span style={{ background: "linear-gradient(135deg, #f59e0b, #ef4444)", padding: "6px 10px", borderRadius: 10, fontWeight: 900, color: "#000" }}>
              EN
            </span>
            <strong style={{ fontSize: 18 }}>EditNova AI</strong>
          </Link>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ background: "#111827", border: "1px solid #1e293b", padding: "6px 12px", borderRadius: 99, fontSize: 12, color: "#cbd5e1" }}>
              Plan: <strong style={{ color: "#f59e0b" }}>{usage.limits.name}</strong> • Videos:{" "}
              <strong>{usage.videosUsed}/{usage.limits.maxVideos > 9000 ? "∞" : usage.limits.maxVideos}</strong> • AI Credits:{" "}
              <strong>{usage.limits.maxCredits - usage.creditsUsed}</strong>
            </span>
            <Link
              href="/pricing"
              style={{ background: "#f59e0b", color: "#000", textDecoration: "none", padding: "8px 16px", borderRadius: 99, fontWeight: 800, fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <Crown size={15} /> Upgrade Plan
            </Link>
          </div>
        </header>

        <h1 style={{ fontSize: "clamp(24px, 4vw, 34px)", margin: "0 0 8px" }}>Creator Dashboard</h1>
        <p style={{ color: "#94a3b8", margin: "0 0 28px", fontSize: 14 }}>
          Choose a workspace below to start creating—your raw files stay fast and private on your device.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 16, marginBottom: 36 }}>
          {cards.map((c) => (
            <Link
              key={c.title}
              href={c.href}
              style={{
                background: "#0e131f",
                border: "1px solid #1e293b",
                borderRadius: 18,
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
                  <div style={{ background: "#161d2f", padding: 10, borderRadius: 12 }}>{c.icon}</div>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 99, background: c.locked ? "rgba(245,158,11,0.15)" : "#1e293b", color: c.locked ? "#f59e0b" : "#94a3b8" }}>
                    {c.badge}
                  </span>
                </div>
                <strong style={{ fontSize: 17, display: "block", marginBottom: 6 }}>{c.title}</strong>
                <p style={{ margin: 0, fontSize: 13, color: "#94a3b8", lineHeight: 1.5 }}>{c.desc}</p>
              </div>
              <div style={{ color: "#f59e0b", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>
                {c.locked ? "Unlock with Pro" : "Open Tool"} <ArrowRight size={14} />
                </div>
            </Link>
          ))}
        </div>
        <div style={{ background: "#0e131f", border: "1px solid #1e293b", borderRadius: 18, padding: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <FolderOpen size={18} color="#f59e0b" />
            <strong style={{ fontSize: 16 }}>Recent Saved Projects</strong>
          </div>
          {projects.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: 13, margin: 0 }}>
              No saved projects yet. Open the Studio or Clipper to create your first video!
            </p>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              {projects.map((p) => (
                <Link
                  key={p.id}
                  href={`/studio?projectId=${p.id}`}
                  style={{ background: "#07090f", border: "1px solid #1e293b", borderRadius: 12, padding: 14, textDecoration: "none", color: "#fff" }}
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
   </div>
  );
}
